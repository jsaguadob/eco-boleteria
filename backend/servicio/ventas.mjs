// Servicio de ventas: toda la lógica de cuentas, reservas de 15 minutos, localidades y compras.
// Trabaja sobre un "almacén" (PostgreSQL o memoria) que solo sabe guardar y leer; las reglas
// viven aquí y en dominio/, así que se aplican igual en los dos.
//
// Orden dentro de cada transacción: primero TODAS las validaciones y después las escrituras,
// para que un error no deje cambios a medias (el almacén en memoria no tiene rollback).
import { randomBytes } from 'node:crypto';
import { configuracion } from '../config.mjs';
import { almacen } from '../datos/almacen.mjs';
import { generarCodigos } from '../dominio/boletas.mjs';
import { capacidadZona, precioZona, ZONAS, zona as zonaPorId } from '../dominio/localidades.mjs';
import {
  claveNombre, ErrorDeNegocio, MAX_BOLETAS_POR_CEDULA,
  verificarCupoZona, verificarEvento, verificarTitular, verificarTope,
} from '../dominio/reglas.mjs';

const segundosRestantes = (expiraEn) => Math.max(0, Math.round((new Date(expiraEn) - Date.now()) / 1000));

function conLocalidades(evento, ocupacion) {
  const zonas = ZONAS.map((z) => {
    const o = ocupacion.find((x) => x.eventoId === evento.id && x.zona === z.id) ?? { vendidas: 0, reservadas: 0 };
    const capacidad = capacidadZona(z.id, evento.aforo);
    return {
      id: z.id,
      nombre: z.nombre,
      descripcion: z.descripcion,
      numerada: z.numerada,
      precio: precioZona(evento.precio, z.id),
      capacidad,
      disponibles: Math.max(0, capacidad - o.vendidas - o.reservadas),
    };
  });
  const vendidas = ocupacion.filter((x) => x.eventoId === evento.id).reduce((s, x) => s + x.vendidas, 0);
  return { ...evento, vendidas, zonas };
}

export async function listarEventos() {
  const [eventos, ocupacion] = await Promise.all([almacen().eventos(), almacen().ocupacionZonas()]);
  return eventos.map((e) => conLocalidades(e, ocupacion)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export async function sillasOcupadas(eventoId) {
  return { eventoId, ocupadas: (await almacen().sillasOcupadas(eventoId)).sort() };
}

/** Cupo de una cédula en UN concierto: el tope de 3 boletas es por concierto. */
export async function cupo(cedula, eventoId) {
  const { compradas, titular } = await almacen().cupo(cedula, eventoId);
  return {
    cedula,
    eventoId,
    compradas,
    disponibles: Math.max(0, MAX_BOLETAS_POR_CEDULA - compradas),
    maximo: MAX_BOLETAS_POR_CEDULA,
    titularRegistrado: Boolean(titular),
  };
}

// ---------- Reservas ----------

async function reservarEn(t, s, actor) {
  await t.liberarVencidas();
  await t.bloquearCedula(s.cedula);

  const evento = await t.evento(s.eventoId);
  verificarEvento(evento);
  const titular = await t.titular(s.cedula);
  verificarTitular(titular, s);
  verificarTope(await t.compradas(s.cedula, s.eventoId), s.cantidad, s.cedula, s.zona);

  const z = zonaPorId(s.zona);
  // Las reservas activas de esta misma cédula se reemplazan, así que no cuentan contra el cupo.
  const { vendidas, reservadas } = await t.ocupacionZona(s.eventoId, s.zona, s.cedula);
  verificarCupoZona(z.nombre, capacidadZona(s.zona, evento.aforo) - vendidas - reservadas, s.cantidad);
  if (z.numerada) {
    const tomadas = await t.sillasTomadas(s.eventoId, s.sillas, s.cedula);
    if (tomadas.length) {
      throw new ErrorDeNegocio(
        `${tomadas.length === 1 ? 'La silla' : 'Las sillas'} ${tomadas.join(', ')} ya ${tomadas.length === 1 ? 'está' : 'están'} ocupada${tomadas.length === 1 ? '' : 's'}. Elige otra${tomadas.length === 1 ? '' : 's'}.`,
        409,
        { motivo: 'SILLA_OCUPADA', sillas: tomadas },
      );
    }
  }

  // --- escrituras ---
  if (!titular) await t.crearCliente({ cedula: s.cedula, nombre: s.nombre, apellido: s.apellido });
  await t.cancelarReservasActivas(s.cedula);
  const reserva = {
    id: `R-${randomBytes(9).toString('base64url')}`,
    eventoId: s.eventoId,
    zona: s.zona,
    cantidad: s.cantidad,
    cedula: s.cedula,
    actor: actor.usuario,
    rol: actor.rol,
    expiraEn: new Date(Date.now() + configuracion().segundosReserva * 1000),
  };
  await t.crearReserva(reserva);
  if (s.sillas.length) await t.apartarSillas(s.eventoId, s.sillas, reserva.id);

  const precioUnitario = precioZona(evento.precio, s.zona);
  return {
    id: reserva.id,
    eventoId: evento.id,
    artista: evento.artista,
    zona: z.id,
    zonaNombre: z.nombre,
    sillas: s.sillas,
    cantidad: s.cantidad,
    precioUnitario,
    total: precioUnitario * s.cantidad,
    nombre: titular?.nombre ?? s.nombre,
    apellido: titular?.apellido ?? s.apellido,
    cedula: s.cedula,
    expiraEn: reserva.expiraEn.toISOString(),
    segundosRestantes: segundosRestantes(reserva.expiraEn),
  };
}

async function confirmarEn(t, reservaId, metodoPago, actor, canal) {
  const r = await t.reserva(reservaId);
  // Una reserva ajena se trata como inexistente: no se revela que existe.
  if (!r || r.actor !== actor.usuario || r.rol !== actor.rol) {
    throw new ErrorDeNegocio('La reserva no existe.', 404, { motivo: 'RESERVA_NO_EXISTE' });
  }
  await t.bloquearCedula(r.cedula);
  if (r.estado === 'vencida' || (r.estado === 'activa' && new Date(r.expiraEn) <= new Date())) {
    throw new ErrorDeNegocio('Tu reserva venció: pasaron los 15 minutos y las sillas quedaron libres. Elige de nuevo.', 410,
      { motivo: 'RESERVA_VENCIDA' });
  }
  if (r.estado !== 'activa') {
    throw new ErrorDeNegocio('Esta reserva ya fue pagada o cancelada.', 409, { motivo: 'RESERVA_CERRADA' });
  }
  verificarTope(await t.compradas(r.cedula, r.eventoId), r.cantidad, r.cedula, r.zona);
  const evento = await t.evento(r.eventoId);

  // --- escrituras ---
  const compraId = await t.crearCompra({
    cedula: r.cedula,
    eventoId: r.eventoId,
    zona: r.zona,
    cantidad: r.cantidad,
    metodoPago,
    total: precioZona(evento.precio, r.zona) * r.cantidad,
    vendedor: actor.usuario,
    canal,
    reservaId: r.id,
  });
  const codigos = generarCodigos(r.cantidad);
  await t.crearBoletas(compraId, codigos.map((codigo, i) => ({ codigo, silla: r.sillas[i] ?? null })));
  await t.marcarReserva(r.id, 'confirmada');
  return t.compra(compraId);
}

const canalDe = (actor) => (actor.rol === 'cliente' ? 'web' : 'taquilla');

export function reservar(solicitud, actor) {
  return almacen().transaccion((t) => reservarEn(t, solicitud, actor));
}

export function confirmarReserva(reservaId, metodoPago, actor) {
  return almacen().transaccion((t) => confirmarEn(t, reservaId, metodoPago, actor, canalDe(actor)));
}

export function cancelarReserva(reservaId, actor) {
  return almacen().transaccion(async (t) => {
    const r = await t.reserva(reservaId);
    if (!r || r.actor !== actor.usuario || r.rol !== actor.rol) {
      throw new ErrorDeNegocio('La reserva no existe.', 404, { motivo: 'RESERVA_NO_EXISTE' });
    }
    if (r.estado === 'activa') await t.marcarReserva(r.id, 'cancelada');
    return { ok: true, estado: r.estado === 'activa' ? 'cancelada' : r.estado };
  });
}

/** Compra directa: reserva y paga en una sola transacción. */
export function comprar(solicitud, actor) {
  return almacen().transaccion(async (t) => {
    const r = await reservarEn(t, solicitud, actor);
    return confirmarEn(t, r.id, solicitud.metodoPago, actor, canalDe(actor));
  });
}

// ---------- Cuentas de cliente ----------

export function registrarCuenta(datos, claveHash) {
  return almacen().transaccion(async (t) => {
    await t.bloquearCedula(datos.cedula);
    if (await t.usuarioExiste(datos.usuario)) {
      throw new ErrorDeNegocio('Ese nombre de usuario ya está en uso. Prueba con otro.', 409, { motivo: 'USUARIO_EXISTE', errores: { usuario: 'Ya está en uso.' } });
    }
    if (await t.cuentaDeCedula(datos.cedula)) {
      throw new ErrorDeNegocio('Ya existe una cuenta con esa cédula. Ingresa con tu usuario.', 409, { motivo: 'CEDULA_CON_CUENTA', errores: { cedula: 'Ya tiene una cuenta.' } });
    }
    const titular = await t.titular(datos.cedula);
    verificarTitular(titular, datos);

    if (!titular) await t.crearCliente({ cedula: datos.cedula, nombre: datos.nombre, apellido: datos.apellido });
    await t.crearCuenta({ usuario: datos.usuario, claveHash, cedula: datos.cedula });
    return {
      usuario: datos.usuario,
      rol: 'cliente',
      nombre: titular?.nombre ?? datos.nombre,
      apellido: titular?.apellido ?? datos.apellido,
      cedula: datos.cedula,
    };
  });
}

export async function datosDeCuenta(usuario) {
  const cuenta = await almacen().buscarCuenta(usuario);
  if (!cuenta) throw new ErrorDeNegocio('Tu sesión no es válida o venció. Ingresa de nuevo.', 401);
  return { nombre: cuenta.nombre, apellido: cuenta.apellido, cedula: cuenta.cedula };
}

// ---------- Consultas ----------

function resumenCompras(titular, compras) {
  // El tope es por concierto: se resume cuántas lleva en cada uno.
  const porEvento = {};
  for (const c of compras) {
    const e = (porEvento[c.evento.id] ??= { eventoId: c.evento.id, artista: c.evento.artista, compradas: 0 });
    e.compradas += c.cantidad;
  }
  return {
    titular: titular ? { nombre: titular.nombre, apellido: titular.apellido } : null,
    compradas: compras.reduce((s, c) => s + c.cantidad, 0),
    maximo: MAX_BOLETAS_POR_CEDULA,
    porEvento: Object.values(porEvento).map((e) => ({ ...e, disponibles: Math.max(0, MAX_BOLETAS_POR_CEDULA - e.compradas) })),
    compras,
  };
}

export async function misCompras(cedula) {
  const [{ titular }, compras] = await Promise.all([almacen().cupo(cedula), almacen().comprasDeCedula(cedula)]);
  return resumenCompras(titular, compras);
}

/** Consulta del operario: exige cédula + primer apellido; el error no revela cuál falló. */
export async function consultarCliente(cedula, apellido) {
  const [{ titular }, compras] = await Promise.all([almacen().cupo(cedula), almacen().comprasDeCedula(cedula)]);
  if (!titular || claveNombre(titular.apellido) !== claveNombre(apellido) || !compras.length) {
    throw new ErrorDeNegocio('No encontramos compras con esa cédula y ese apellido.', 404);
  }
  return resumenCompras(titular, compras);
}
