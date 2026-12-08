// Almacén en memoria: SOLO para desarrollo local sin base de datos (ECO_LOCAL=1).
// Misma interfaz que almacenPostgres.mjs. Las transacciones se ejecutan una a la vez (cola),
// que es lo que garantizan los bloqueos en PostgreSQL.
import { EVENTOS_INICIALES, OPERADOR_INICIAL } from '../dominio/catalogo.mjs';
import { hashClave } from '../seguridad/claves.mjs';

export function crearAlmacenMemoria() {
  const operadores = new Map([[OPERADOR_INICIAL.usuario, {
    usuario: OPERADOR_INICIAL.usuario, claveHash: hashClave(OPERADOR_INICIAL.clave), nombre: OPERADOR_INICIAL.nombre,
  }]]);
  const eventos = EVENTOS_INICIALES.map((e) => ({ ...e, fecha: new Date(e.fecha).toISOString(), paleta: e.paleta.split(',') }));
  const clientes = new Map(); // cedula -> { nombre, apellido }
  const cuentas = new Map(); // usuario -> { usuario, claveHash, cedula }
  const reservas = new Map(); // id -> reserva
  const sillas = new Map(); // `${eventoId}|${silla}` -> reservaId
  const compras = [];
  const boletas = [];
  let secuencia = 0;
  let cola = Promise.resolve();

  const vigente = (r) => r.estado === 'confirmada' || (r.estado === 'activa' && r.expiraEn > new Date());
  const activa = (r) => r.estado === 'activa' && r.expiraEn > new Date();
  const liberarSillasDe = (reservaId) => {
    for (const [clave, id] of sillas) if (id === reservaId) sillas.delete(clave);
  };

  function compraCompleta(c) {
    const t = clientes.get(c.cedula);
    const e = eventos.find((x) => x.id === c.eventoId);
    const propias = boletas.filter((b) => b.compraId === c.id)
      .sort((a, b) => (a.silla ?? '~').localeCompare(b.silla ?? '~') || a.codigo.localeCompare(b.codigo));
    return {
      id: c.id,
      cedula: c.cedula,
      nombre: t.nombre,
      apellido: t.apellido,
      zona: c.zona,
      cantidad: c.cantidad,
      metodoPago: c.metodoPago,
      total: c.total,
      operador: c.vendedor,
      canal: c.canal,
      creadaEn: c.creadaEn,
      evento: { id: e.id, artista: e.artista, titulo: e.titulo, lugar: e.lugar, fecha: e.fecha },
      boletas: propias.map((b) => b.codigo),
      sillas: propias.filter((b) => b.silla).map((b) => b.silla),
    };
  }

  const ops = {
    async bloquearCedula() {},
    async liberarVencidas() {
      for (const r of reservas.values()) {
        if (r.estado === 'activa' && r.expiraEn <= new Date()) {
          r.estado = 'vencida';
          liberarSillasDe(r.id);
        }
      }
    },
    async evento(id) { return eventos.find((e) => e.id === id) ?? null; },
    async titular(cedula) { return clientes.get(cedula) ?? null; },
    async crearCliente({ cedula, nombre, apellido }) { clientes.set(cedula, { nombre, apellido }); },
    async cuentaDeCedula(cedula) { return [...cuentas.values()].find((c) => c.cedula === cedula)?.usuario ?? null; },
    async usuarioExiste(usuario) { return cuentas.has(usuario); },
    async crearCuenta({ usuario, claveHash, cedula }) { cuentas.set(usuario, { usuario, claveHash, cedula }); },
    async compradas(cedula, eventoId) {
      return compras.filter((c) => c.cedula === cedula && c.eventoId === eventoId).reduce((s, c) => s + c.cantidad, 0);
    },
    async ocupacionZona(eventoId, zona, excluirCedula) {
      const vendidas = compras.filter((c) => c.eventoId === eventoId && c.zona === zona).reduce((s, c) => s + c.cantidad, 0);
      const reservadas = [...reservas.values()]
        .filter((r) => r.eventoId === eventoId && r.zona === zona && activa(r) && r.cedula !== excluirCedula)
        .reduce((s, r) => s + r.cantidad, 0);
      return { vendidas, reservadas };
    },
    async sillasTomadas(eventoId, lista, excluirCedula) {
      return lista.filter((silla) => {
        const r = reservas.get(sillas.get(`${eventoId}|${silla}`));
        return r && vigente(r) && !(r.estado === 'activa' && r.cedula === excluirCedula);
      }).sort();
    },
    async cancelarReservasActivas(cedula) {
      for (const r of reservas.values()) {
        if (r.cedula === cedula && r.estado === 'activa') {
          r.estado = 'cancelada';
          liberarSillasDe(r.id);
        }
      }
    },
    async crearReserva(r) { reservas.set(r.id, { ...r, estado: 'activa' }); },
    async apartarSillas(eventoId, lista, reservaId) {
      for (const silla of lista) {
        const anterior = reservas.get(sillas.get(`${eventoId}|${silla}`));
        if (anterior && vigente(anterior)) throw new Error(`Silla ${silla} ocupada`);
        sillas.set(`${eventoId}|${silla}`, reservaId);
      }
    },
    async reserva(id) {
      const r = reservas.get(id);
      if (!r) return null;
      const propias = [...sillas].filter(([, rid]) => rid === id).map(([clave]) => clave.split('|')[1]).sort();
      return { ...r, sillas: propias };
    },
    async marcarReserva(id, estado) {
      reservas.get(id).estado = estado;
      if (estado !== 'confirmada') liberarSillasDe(id);
    },
    async crearCompra(c) {
      const id = ++secuencia;
      compras.push({ ...c, id, creadaEn: new Date().toISOString() });
      return id;
    },
    async crearBoletas(compraId, lista) { for (const b of lista) boletas.push({ ...b, compraId }); },
    async compra(id) { return compraCompleta(compras.find((c) => c.id === id)); },
  };

  return {
    tipo: 'memoria',

    async buscarOperador(usuario) { return operadores.get(usuario) ?? null; },

    async buscarCuenta(usuario) {
      const c = cuentas.get(usuario);
      return c ? { ...c, ...clientes.get(c.cedula) } : null;
    },

    async eventos() { return eventos.map((e) => ({ ...e })); },

    async ocupacionZonas() {
      const mapa = new Map();
      const sumar = (eventoId, zona, campo, n) => {
        const k = `${eventoId}|${zona}`;
        const o = mapa.get(k) ?? { eventoId, zona, vendidas: 0, reservadas: 0 };
        o[campo] += n;
        mapa.set(k, o);
      };
      for (const c of compras) sumar(c.eventoId, c.zona, 'vendidas', c.cantidad);
      for (const r of reservas.values()) if (activa(r)) sumar(r.eventoId, r.zona, 'reservadas', r.cantidad);
      return [...mapa.values()];
    },

    async sillasOcupadas(eventoId) {
      return [...sillas].filter(([clave, rid]) => clave.startsWith(`${eventoId}|`) && vigente(reservas.get(rid)))
        .map(([clave]) => clave.split('|')[1]);
    },

    async cupo(cedula, eventoId) {
      return { compradas: await ops.compradas(cedula, eventoId), titular: clientes.get(cedula) ?? null };
    },

    async comprasDeCedula(cedula) {
      return compras.filter((c) => c.cedula === cedula).reverse().map(compraCompleta);
    },

    transaccion(fn) {
      const resultado = cola.then(() => fn(ops));
      cola = resultado.catch(() => {});
      return resultado;
    },
  };
}
