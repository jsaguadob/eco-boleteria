// Reglas de negocio de la boletería. No dependen de la base de datos ni de HTTP:
// el servicio de ventas y la API las usan, y así se aplican igual en memoria y en PostgreSQL.
import { palcoDeSilla, SILLAS_POR_PALCO, sillasDeZona, zona as zonaPorId, zonaDeSilla } from './localidades.mjs';

export const MAX_BOLETAS_POR_CEDULA = 3;
export const MINUTOS_RESERVA = 15;

export const METODOS_PAGO = Object.freeze({
  debito: 'Tarjeta débito',
  credito: 'Tarjeta de crédito',
  punto_fisico: 'Punto de venta físico',
});

const SOLO_LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]{1,29}$/;
const CEDULA = /^[1-9][0-9]{5,9}$/;
const USUARIO = /^[a-z0-9._]{4,20}$/;
const USUARIOS_RESERVADOS = new Set(['operario', 'admin', 'administrador', 'eco', 'taquilla', 'root']);

export class ErrorDeNegocio extends Error {
  /** @param {number} estado código HTTP  @param {object} [detalle] datos extra para el cliente */
  constructor(mensaje, estado = 400, detalle = {}) {
    super(mensaje);
    this.estado = estado;
    this.detalle = detalle;
  }
}

/** Normaliza un nombre para compararlo sin tildes ni mayúsculas. */
export function claveNombre(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Primera letra en mayúscula, resto en minúscula (respeta tildes). */
export function capitalizar(texto) {
  const t = String(texto ?? '').trim().toLocaleLowerCase('es-CO');
  return t.charAt(0).toLocaleUpperCase('es-CO') + t.slice(1);
}

export const limpiarCedula = (c) => String(c ?? '').replace(/[.\s]/g, '');
export const cedulaValida = (c) => CEDULA.test(c);

function lanzarSiHayErrores(errores, mensaje) {
  if (Object.keys(errores).length) throw new ErrorDeNegocio(mensaje, 400, { errores });
}

/** Primer nombre, primer apellido y cédula del comprador. */
export function validarDatosCliente(entrada, errores = {}) {
  const e = entrada ?? {};
  const nombre = String(e.nombre ?? '').trim();
  const apellido = String(e.apellido ?? '').trim();
  const cedula = limpiarCedula(e.cedula);
  if (!SOLO_LETRAS.test(nombre)) errores.nombre = 'Escribe solo el primer nombre (2 a 30 letras, sin espacios).';
  if (!SOLO_LETRAS.test(apellido)) errores.apellido = 'Escribe solo el primer apellido (2 a 30 letras, sin espacios).';
  if (!CEDULA.test(cedula)) errores.cedula = 'La cédula debe tener entre 6 y 10 dígitos y no empezar por 0.';
  return { nombre: capitalizar(nombre), apellido: capitalizar(apellido), cedula };
}

/**
 * Evento, localidad y sillas (o cantidad, si la localidad no es numerada).
 * En localidades numeradas la cantidad es el número de sillas elegidas.
 */
export function validarSeleccion(entrada, errores = {}) {
  const e = entrada ?? {};
  const eventoId = String(e.eventoId ?? '').trim();
  const idZona = String(e.zona ?? 'general').trim();
  const z = zonaPorId(idZona);
  if (!eventoId) errores.eventoId = 'Selecciona un evento.';
  if (!z) {
    errores.zona = 'Elige una localidad: General, Preferencial, Premium o Palco.';
    return { eventoId, zona: idZona, sillas: [], cantidad: 0 };
  }

  let sillas = [];
  let cantidad;
  if (z.numerada) {
    sillas = [...new Set((Array.isArray(e.sillas) ? e.sillas : []).map(String))].sort();
    cantidad = sillas.length;
    const ajenas = sillas.filter((s) => zonaDeSilla(s) !== z.id);
    if (!sillas.length) errores.sillas = `Elige tus sillas en el mapa de ${z.nombre}.`;
    else if (ajenas.length) errores.sillas = `Estas sillas no son de ${z.nombre}: ${ajenas.join(', ')}.`;
    else if (z.id === 'palco' && (sillas.length !== SILLAS_POR_PALCO || new Set(sillas.map(palcoDeSilla)).size !== 1)) {
      errores.sillas = `El palco se vende completo: elige las ${SILLAS_POR_PALCO} sillas de un mismo palco.`;
    }
  } else {
    cantidad = Number(e.cantidad);
  }
  const maximo = z.id === 'palco' ? SILLAS_POR_PALCO : MAX_BOLETAS_POR_CEDULA;
  if (!errores.sillas && (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > maximo)) {
    errores[z.numerada && !errores.sillas ? 'sillas' : 'cantidad'] ??= `Puedes comprar entre 1 y ${MAX_BOLETAS_POR_CEDULA} boletas.`;
  }
  return { eventoId, zona: z.id, sillas, cantidad };
}

export function validarMetodoPago(valor, errores = {}) {
  const metodoPago = String(valor ?? '').trim();
  if (!Object.hasOwn(METODOS_PAGO, metodoPago)) errores.metodoPago = 'Elige débito, crédito o punto de venta físico.';
  return metodoPago;
}

/** Reserva hecha por el operario (trae los datos del cliente) o por un cliente (los toma de su cuenta). */
export function validarSolicitudReserva(entrada, datosDeCuenta = null) {
  const errores = {};
  const cliente = datosDeCuenta ?? validarDatosCliente(entrada, errores);
  const seleccion = validarSeleccion(entrada, errores);
  lanzarSiHayErrores(errores, 'Revisa los datos de la compra.');
  return { ...cliente, ...seleccion };
}

/** Compra directa (reserva + pago en un solo paso). */
export function validarSolicitudCompra(entrada, datosDeCuenta = null) {
  const errores = {};
  const cliente = datosDeCuenta ?? validarDatosCliente(entrada, errores);
  const seleccion = validarSeleccion(entrada, errores);
  const metodoPago = validarMetodoPago(entrada?.metodoPago, errores);
  lanzarSiHayErrores(errores, 'Revisa los datos de la compra.');
  return { ...cliente, ...seleccion, metodoPago };
}

/** Datos para crear la cuenta de un cliente. */
export function validarRegistro(entrada) {
  const errores = {};
  const cliente = validarDatosCliente(entrada, errores);
  const usuario = String(entrada?.usuario ?? '').trim().toLowerCase();
  const contrasena = String(entrada?.contrasena ?? '');
  if (!USUARIO.test(usuario)) errores.usuario = 'El usuario debe tener de 4 a 20 caracteres: letras, números, punto o guion bajo.';
  else if (USUARIOS_RESERVADOS.has(usuario)) errores.usuario = 'Ese nombre de usuario no está disponible.';
  if (contrasena.length < 8 || !/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(contrasena) || !/[0-9]/.test(contrasena)) {
    errores.contrasena = 'La contraseña debe tener al menos 8 caracteres, con letras y números.';
  }
  lanzarSiHayErrores(errores, 'Revisa los datos de tu cuenta.');
  return { ...cliente, usuario, contrasena };
}

/** La cédula debe pertenecer al mismo titular de su primera compra o cuenta. */
export function verificarTitular(titular, datos) {
  if (titular && (claveNombre(titular.nombre) !== claveNombre(datos.nombre)
    || claveNombre(titular.apellido) !== claveNombre(datos.apellido))) {
    throw new ErrorDeNegocio(
      `La cédula ${datos.cedula} ya está registrada a nombre de ${iniciales(titular)}; verifica el documento.`,
      409,
      { motivo: 'TITULAR_DISTINTO' },
    );
  }
}

/**
 * Tope de boletas por cédula EN CADA CONCIERTO (compras confirmadas): hasta 3 boletas, o un palco completo de 4.
 * El palco es la única excepción y solo lo compra una cédula que todavía no tiene boletas;
 * después del palco la cédula ya no compra más.
 */
export function verificarTope(compradas, cantidad, cedula, idZona = 'general') {
  if (idZona === 'palco') {
    if (compradas > 0) {
      throw new ErrorDeNegocio(
        `El palco completo solo lo puede comprar una cédula sin boletas para este concierto, y la cédula ${cedula} ya tiene ${compradas}.`,
        409,
        { motivo: 'TOPE_CEDULA', compradas, disponibles: Math.max(0, MAX_BOLETAS_POR_CEDULA - compradas) },
      );
    }
    return;
  }
  const disponibles = MAX_BOLETAS_POR_CEDULA - compradas;
  if (cantidad > disponibles) {
    throw new ErrorDeNegocio(
      compradas > MAX_BOLETAS_POR_CEDULA
        ? `La cédula ${cedula} ya compró un palco completo para este concierto y no puede comprar más boletas para él.`
        : disponibles <= 0
        ? `La cédula ${cedula} ya compró las ${MAX_BOLETAS_POR_CEDULA} boletas permitidas para este concierto.`
        : `La cédula ${cedula} solo puede comprar ${disponibles} boleta(s) más para este concierto.`,
      409,
      { motivo: 'TOPE_CEDULA', compradas, disponibles: Math.max(0, disponibles) },
    );
  }
}

/** Evento existente y futuro. */
export function verificarEvento(evento, ahora = new Date()) {
  if (!evento) throw new ErrorDeNegocio('El evento seleccionado no existe.', 404, { motivo: 'EVENTO_NO_EXISTE' });
  if (new Date(evento.fecha) <= ahora) {
    throw new ErrorDeNegocio('Ese concierto ya se realizó; elige una fecha próxima.', 409, { motivo: 'EVENTO_PASADO' });
  }
}

/** Cupo de la localidad (vendidas + reservadas por otros). */
export function verificarCupoZona(nombreZona, libres, cantidad) {
  if (cantidad > libres) {
    throw new ErrorDeNegocio(
      libres <= 0 ? `${nombreZona} está agotada.` : `En ${nombreZona} solo quedan ${libres} boleta(s).`,
      409,
      { motivo: 'SIN_AFORO', libres: Math.max(0, libres) },
    );
  }
}

export { sillasDeZona };

function iniciales(t) {
  return `${t.nombre.charAt(0)}. ${t.apellido.charAt(0)}.`;
}
