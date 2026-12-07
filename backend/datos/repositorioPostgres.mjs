// Repositorio sobre PostgreSQL (Neon / Netlify DB en producción, contenedor en CI).
import pg from 'pg';
import { ESQUEMA_SQL } from './esquema.mjs';
import { EVENTOS_INICIALES, OPERADOR_INICIAL } from '../dominio/catalogo.mjs';
import { generarCodigos } from '../dominio/boletas.mjs';
import { verificarEvento, verificarTopeYTitular } from '../dominio/reglas.mjs';
import { hashClave } from '../seguridad/claves.mjs';

const SELECT_EVENTOS = `
  select e.id, e.artista, e.titulo, e.lugar, e.ciudad, e.fecha, e.precio, e.aforo, e.paleta,
         coalesce(sum(c.cantidad), 0)::int as vendidas
  from eventos e left join compras c on c.evento_id = e.id`;

const SELECT_COMPRAS = `
  select c.id, c.cedula, cl.nombre, cl.apellido, c.cantidad, c.metodo_pago, c.total, c.operador, c.creada_en,
         e.id as evento_id, e.artista, e.titulo, e.lugar, e.fecha,
         coalesce(array_agg(b.codigo order by b.codigo) filter (where b.codigo is not null), '{}') as boletas
  from compras c
  join clientes cl on cl.cedula = c.cedula
  join eventos e on e.id = c.evento_id
  left join boletas b on b.compra_id = c.id`;

export function crearRepositorioPostgres(urlBaseDatos) {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(urlBaseDatos);
  const pool = new pg.Pool({
    connectionString: urlBaseDatos,
    max: 3,
    ssl: local ? false : { rejectUnauthorized: true },
  });
  let preparado;

  async function preparar() {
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

  return {
    tipo: 'postgres',

    async buscarOperador(usuario) {
      await preparar();
      const { rows } = await pool.query('select usuario, clave_hash, nombre from operadores where usuario = $1', [usuario]);
      return rows[0] ? { usuario: rows[0].usuario, claveHash: rows[0].clave_hash, nombre: rows[0].nombre } : null;
    },

    async listarEventos() {
      await preparar();
      const { rows } = await pool.query(`${SELECT_EVENTOS} group by e.id order by e.fecha`);
      return rows.map(aEvento);
    },

    async cupoCedula(cedula) {
      await preparar();
      const { rows } = await pool.query(
        `select cl.nombre, cl.apellido, coalesce(sum(c.cantidad), 0)::int as compradas
         from clientes cl left join compras c on c.cedula = cl.cedula
         where cl.cedula = $1 group by cl.cedula`,
        [cedula],
      );
      return rows[0]
        ? { compradas: rows[0].compradas, titular: { nombre: rows[0].nombre, apellido: rows[0].apellido } }
        : { compradas: 0, titular: null };
    },

    async comprasDeCedula(cedula) {
      await preparar();
      const { rows } = await pool.query(
        `${SELECT_COMPRAS} where c.cedula = $1 group by c.id, cl.cedula, e.id order by c.creada_en desc, c.id desc`,
        [cedula],
      );
      const { titular } = await this.cupoCedula(cedula);
      return { titular, compras: rows.map(aCompra) };
    },

    async registrarCompra(solicitud, operador) {
      await preparar();
      const cx = await pool.connect();
      try {
        await cx.query('begin');
        // Serializa las compras de una misma cédula: dos taquillas no pueden pasar el tope a la vez.
        await cx.query('select pg_advisory_xact_lock(hashtext($1))', [solicitud.cedula]);

        const ev = await cx.query(`select * from eventos where id = $1 for update`, [solicitud.eventoId]);
        const vendidas = ev.rows[0]
          ? (await cx.query('select coalesce(sum(cantidad), 0)::int as n from compras where evento_id = $1', [solicitud.eventoId])).rows[0].n
          : 0;
        const evento = ev.rows[0] ? aEvento({ ...ev.rows[0], vendidas }) : null;
        verificarEvento(evento, solicitud.cantidad);

        const cl = await cx.query(
          `select cl.nombre, cl.apellido, coalesce(sum(c.cantidad), 0)::int as compradas
           from clientes cl left join compras c on c.cedula = cl.cedula
           where cl.cedula = $1 group by cl.cedula`,
          [solicitud.cedula],
        );
        const titular = cl.rows[0] ? { nombre: cl.rows[0].nombre, apellido: cl.rows[0].apellido } : null;
        verificarTopeYTitular({ titular, compradas: cl.rows[0]?.compradas ?? 0, solicitud });

        if (!titular) {
          await cx.query('insert into clientes (cedula, nombre, apellido) values ($1, $2, $3)',
            [solicitud.cedula, solicitud.nombre, solicitud.apellido]);
        }
        const total = evento.precio * solicitud.cantidad;
        const ins = await cx.query(
          `insert into compras (cedula, evento_id, cantidad, metodo_pago, total, operador)
           values ($1, $2, $3, $4, $5, $6) returning id`,
          [solicitud.cedula, solicitud.eventoId, solicitud.cantidad, solicitud.metodoPago, total, operador],
        );
        const compraId = ins.rows[0].id;
        for (const codigo of generarCodigos(solicitud.cantidad)) {
          await cx.query('insert into boletas (codigo, compra_id) values ($1, $2)', [codigo, compraId]);
        }
        const { rows } = await cx.query(`${SELECT_COMPRAS} where c.id = $1 group by c.id, cl.cedula, e.id`, [compraId]);
        await cx.query('commit');
        return aCompra(rows[0]);
      } catch (error) {
        await cx.query('rollback').catch(() => {});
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
    vendidas: Number(r.vendidas),
    paleta: String(r.paleta).split(','),
  };
}

function aCompra(r) {
  return {
    id: r.id,
    cedula: r.cedula,
    nombre: r.nombre,
    apellido: r.apellido,
    cantidad: r.cantidad,
    metodoPago: r.metodo_pago,
    total: Number(r.total),
    operador: r.operador,
    creadaEn: new Date(r.creada_en).toISOString(),
    evento: { id: r.evento_id, artista: r.artista, titulo: r.titulo, lugar: r.lugar, fecha: new Date(r.fecha).toISOString() },
    boletas: r.boletas,
  };
}
