// Almacén sobre PostgreSQL (Neon / Netlify DB en producción, contenedor en CI).
// Solo guarda y lee: las reglas están en servicio/ventas.mjs y dominio/.
import pg from 'pg';
import { ESQUEMA_SQL } from './esquema.mjs';
import { EVENTOS_INICIALES, OPERADOR_INICIAL } from '../dominio/catalogo.mjs';
import { hashClave } from '../seguridad/claves.mjs';

const SELECT_COMPRAS = `
  select c.id, c.cedula, cl.nombre, cl.apellido, c.zona, c.cantidad, c.metodo_pago, c.total, c.operador, c.canal, c.creada_en,
         e.id as evento_id, e.artista, e.titulo, e.lugar, e.fecha,
         coalesce(array_agg(b.codigo order by b.silla nulls last, b.codigo) filter (where b.codigo is not null), '{}') as boletas,
         coalesce(array_agg(b.silla order by b.silla) filter (where b.silla is not null), '{}') as sillas
  from compras c
  join clientes cl on cl.cedula = c.cedula
  join eventos e on e.id = c.evento_id
  left join boletas b on b.compra_id = c.id`;

const ACTIVA = `(r.estado = 'confirmada' or (r.estado = 'activa' and r.expira_en > now()))`;

export function crearAlmacenPostgres(urlBaseDatos) {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(urlBaseDatos);
  const pool = new pg.Pool({ connectionString: urlBaseDatos, max: 3, ssl: local ? false : { rejectUnauthorized: true } });
  let preparado;

  function preparar() {
    preparado ??= (async () => {
      await pool.query(ESQUEMA_SQL);
      await pool.query(
        'insert into operadores (usuario, clave_hash, nombre) values ($1, $2, $3) on conflict (usuario) do nothing',
        [OPERADOR_INICIAL.usuario, hashClave(OPERADOR_INICIAL.clave), OPERADOR_INICIAL.nombre],
      );
      for (const e of EVENTOS_INICIALES) {
        await pool.query(
          `insert into eventos (id, artista, titulo, lugar, ciudad, fecha, precio, aforo, paleta)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           on conflict (id) do update set artista = excluded.artista, titulo = excluded.titulo, lugar = excluded.lugar,
             ciudad = excluded.ciudad, fecha = excluded.fecha, precio = excluded.precio, aforo = excluded.aforo,
             paleta = excluded.paleta`,
          [e.id, e.artista, e.titulo, e.lugar, e.ciudad, e.fecha, e.precio, e.aforo, e.paleta],
        );
      }
    })().catch((error) => {
      preparado = undefined; // reintentar en la próxima solicitud
      throw error;
    });
    return preparado;
  }

  const comprasDonde = async (q, condicion, params) =>
    (await q(`${SELECT_COMPRAS} where ${condicion} group by c.id, cl.cedula, e.id order by c.creada_en desc, c.id desc`, params))
      .rows.map(aCompra);

  /** Operaciones dentro de una transacción (cx = conexión con begin). */
  function operaciones(cx) {
    const q = (texto, params) => cx.query(texto, params);
    return {
      bloquearCedula: (cedula) => q('select pg_advisory_xact_lock(hashtext($1))', [cedula]),
      async liberarVencidas() {
        await q(`update reservas set estado = 'vencida' where estado = 'activa' and expira_en <= now()`);
        await q(`delete from sillas s using reservas r where s.reserva_id = r.id and r.estado in ('vencida', 'cancelada')`);
      },
      async evento(id) {
        const { rows } = await q('select * from eventos where id = $1 for update', [id]);
        return rows[0] ? aEvento(rows[0]) : null;
      },
      async titular(cedula) {
        return (await q('select nombre, apellido from clientes where cedula = $1', [cedula])).rows[0] ?? null;
      },
      crearCliente: ({ cedula, nombre, apellido }) =>
        q('insert into clientes (cedula, nombre, apellido) values ($1, $2, $3)', [cedula, nombre, apellido]),
      async cuentaDeCedula(cedula) {
        return (await q('select usuario from cuentas where cedula = $1', [cedula])).rows[0]?.usuario ?? null;
      },
      async usuarioExiste(usuario) {
        return (await q('select 1 from cuentas where usuario = $1', [usuario])).rowCount > 0;
      },
      crearCuenta: ({ usuario, claveHash, cedula }) =>
        q('insert into cuentas (usuario, clave_hash, cedula) values ($1, $2, $3)', [usuario, claveHash, cedula]),
      async compradas(cedula, eventoId) {
        return (await q('select coalesce(sum(cantidad), 0)::int as n from compras where cedula = $1 and evento_id = $2', [cedula, eventoId])).rows[0].n;
      },
      async ocupacionZona(eventoId, zona, excluirCedula) {
        const { rows } = await q(
          `select (select coalesce(sum(cantidad), 0)::int from compras where evento_id = $1 and zona = $2) as vendidas,
                  (select coalesce(sum(cantidad), 0)::int from reservas
                    where evento_id = $1 and zona = $2 and estado = 'activa' and expira_en > now() and cedula <> $3) as reservadas`,
          [eventoId, zona, excluirCedula],
        );
        return rows[0];
      },
      async sillasTomadas(eventoId, sillas, excluirCedula) {
        const { rows } = await q(
          `select s.silla from sillas s join reservas r on r.id = s.reserva_id
           where s.evento_id = $1 and s.silla = any($2) and ${ACTIVA}
             and not (r.estado = 'activa' and r.cedula = $3)
           order by s.silla`,
          [eventoId, sillas, excluirCedula],
        );
        return rows.map((r) => r.silla);
      },
      async cancelarReservasActivas(cedula) {
        await q(`delete from sillas s using reservas r where s.reserva_id = r.id and r.cedula = $1 and r.estado = 'activa'`, [cedula]);
        await q(`update reservas set estado = 'cancelada' where cedula = $1 and estado = 'activa'`, [cedula]);
      },
      crearReserva: (r) => q(
        `insert into reservas (id, evento_id, zona, cantidad, cedula, actor, rol, expira_en)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [r.id, r.eventoId, r.zona, r.cantidad, r.cedula, r.actor, r.rol, r.expiraEn],
      ),
      async apartarSillas(eventoId, sillas, reservaId) {
        for (const silla of sillas) {
          await q('insert into sillas (evento_id, silla, reserva_id) values ($1, $2, $3)', [eventoId, silla, reservaId]);
        }
      },
      async reserva(id) {
        const { rows } = await q('select * from reservas where id = $1 for update', [id]);
        if (!rows[0]) return null;
        const sillas = (await q('select silla from sillas where reserva_id = $1 order by silla', [id])).rows.map((r) => r.silla);
        const r = rows[0];
        return {
          id: r.id, eventoId: r.evento_id, zona: r.zona, cantidad: r.cantidad, cedula: r.cedula,
          actor: r.actor, rol: r.rol, estado: r.estado, expiraEn: new Date(r.expira_en), sillas,
        };
      },
      async marcarReserva(id, estado) {
        await q('update reservas set estado = $2 where id = $1', [id, estado]);
        if (estado !== 'confirmada') await q('delete from sillas where reserva_id = $1', [id]);
      },
      async crearCompra(c) {
        const { rows } = await q(
          `insert into compras (cedula, evento_id, zona, cantidad, metodo_pago, total, operador, canal, reserva_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
          [c.cedula, c.eventoId, c.zona, c.cantidad, c.metodoPago, c.total, c.vendedor, c.canal, c.reservaId],
        );
        return rows[0].id;
      },
      async crearBoletas(compraId, boletas) {
        for (const b of boletas) {
          await q('insert into boletas (codigo, compra_id, silla) values ($1, $2, $3)', [b.codigo, compraId, b.silla]);
        }
      },
      compra: async (id) => (await comprasDonde(q, 'c.id = $1', [id]))[0],
    };
  }

  return {
    tipo: 'postgres',

    async buscarOperador(usuario) {
      await preparar();
      const { rows } = await pool.query('select usuario, clave_hash, nombre from operadores where usuario = $1', [usuario]);
      return rows[0] ? { usuario: rows[0].usuario, claveHash: rows[0].clave_hash, nombre: rows[0].nombre } : null;
    },

    async buscarCuenta(usuario) {
      await preparar();
      const { rows } = await pool.query(
        `select cu.usuario, cu.clave_hash, cu.cedula, cl.nombre, cl.apellido
         from cuentas cu join clientes cl on cl.cedula = cu.cedula where cu.usuario = $1`,
        [usuario],
      );
      const r = rows[0];
      return r ? { usuario: r.usuario, claveHash: r.clave_hash, cedula: r.cedula, nombre: r.nombre, apellido: r.apellido } : null;
    },

    async eventos() {
      await preparar();
      return (await pool.query('select * from eventos order by fecha')).rows.map(aEvento);
    },

    async ocupacionZonas() {
      await preparar();
      const { rows } = await pool.query(
        `select evento_id, zona, sum(vendidas)::int as vendidas, sum(reservadas)::int as reservadas from (
           select evento_id, zona, cantidad as vendidas, 0 as reservadas from compras
           union all
           select evento_id, zona, 0, cantidad from reservas where estado = 'activa' and expira_en > now()
         ) x group by evento_id, zona`,
      );
      return rows.map((r) => ({ eventoId: r.evento_id, zona: r.zona, vendidas: r.vendidas, reservadas: r.reservadas }));
    },

    async sillasOcupadas(eventoId) {
      await preparar();
      const { rows } = await pool.query(
        `select s.silla from sillas s join reservas r on r.id = s.reserva_id where s.evento_id = $1 and ${ACTIVA}`,
        [eventoId],
      );
      return rows.map((r) => r.silla);
    },

    async cupo(cedula, eventoId) {
      await preparar();
      const { rows } = await pool.query(
        `select cl.nombre, cl.apellido,
                (select coalesce(sum(cantidad), 0)::int from compras where cedula = cl.cedula and evento_id = $2) as compradas
         from clientes cl where cl.cedula = $1`,
        [cedula, eventoId],
      );
      return rows[0]
        ? { compradas: rows[0].compradas, titular: { nombre: rows[0].nombre, apellido: rows[0].apellido } }
        : { compradas: 0, titular: null };
    },

    async comprasDeCedula(cedula) {
      await preparar();
      return comprasDonde((t, p) => pool.query(t, p), 'c.cedula = $1', [cedula]);
    },

    async transaccion(fn) {
      await preparar();
      const cx = await pool.connect();
      try {
        await cx.query('begin');
        const resultado = await fn(operaciones(cx));
        await cx.query('commit');
        return resultado;
      } catch (error) {
        await cx.query('rollback').catch(() => {});
        if (error.code === '23505') {
          // Otra persona tomó la misma silla o usuario en el mismo instante.
          const { ErrorDeNegocio } = await import('../dominio/reglas.mjs');
          throw new ErrorDeNegocio('Alguien acaba de tomar ese mismo lugar o usuario. Intenta de nuevo.', 409, { motivo: 'CONFLICTO' });
        }
        throw error;
      } finally {
        cx.release();
      }
    },
  };
}

function aEvento(r) {
  return {
    id: r.id,
    artista: r.artista,
    titulo: r.titulo,
    lugar: r.lugar,
    ciudad: r.ciudad,
    fecha: new Date(r.fecha).toISOString(),
    precio: Number(r.precio),
    aforo: Number(r.aforo),
    paleta: String(r.paleta).split(','),
  };
}

function aCompra(r) {
  return {
    id: r.id,
    cedula: r.cedula,
    nombre: r.nombre,
    apellido: r.apellido,
    zona: r.zona,
    cantidad: r.cantidad,
    metodoPago: r.metodo_pago,
    total: Number(r.total),
    operador: r.operador,
    canal: r.canal,
    creadaEn: new Date(r.creada_en).toISOString(),
    evento: { id: r.evento_id, artista: r.artista, titulo: r.titulo, lugar: r.lugar, fecha: new Date(r.fecha).toISOString() },
    boletas: r.boletas,
    sillas: r.sillas,
  };
}
