// Reglas de negocio de la taquilla. No dependen de la base de datos ni de HTTP:
// el repositorio y la API las usan, y así se prueban igual en memoria y en PostgreSQL.

export const MAX_BOLETAS_POR_CEDULA = 3;

export const METODOS_PAGO = Object.freeze({
  debito: 'Tarjeta débito',
  credito: 'Tarjeta de crédito',
  punto_fisico: 'Punto de venta físico',
});

const SOLO_LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]{1,29}$/;
const CEDULA = /^[1-9][0-9]{5,9}$/;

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

/**
 * Valida la forma de una solicitud de compra (sin consultar la base de datos).
 * Devuelve la compra limpia o lanza ErrorDeNegocio con la lista de campos inválidos.
 */
export function validarSolicitudCompra(entrada) {
  const e = entrada ?? {};
  const errores = {};

  const nombre = String(e.nombre ?? '').trim();
  const apellido = String(e.apellido ?? '').trim();
  const cedula = String(e.cedula ?? '').replace(/[.\s]/g, '');
  const eventoId = String(e.eventoId ?? '').trim();
  const cantidad = Number(e.cantidad);
  const metodoPago = String(e.metodoPago ?? '').trim();

  if (!SOLO_LETRAS.test(nombre)) errores.nombre = 'Escribe solo el primer nombre (2 a 30 letras, sin espacios).';
  if (!SOLO_LETRAS.test(apellido)) errores.apellido = 'Escribe solo el primer apellido (2 a 30 letras, sin espacios).';
  if (!CEDULA.test(cedula)) errores.cedula = 'La cédula debe tener entre 6 y 10 dígitos.';
  if (!eventoId) errores.eventoId = 'Selecciona un evento.';
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_BOLETAS_POR_CEDULA) {
    errores.cantidad = `Puedes comprar entre 1 y ${MAX_BOLETAS_POR_CEDULA} boletas.`;
  }
  if (!Object.hasOwn(METODOS_PAGO, metodoPago)) errores.metodoPago = 'Elige débito, crédito o punto de venta físico.';

  if (Object.keys(errores).length) {
    throw new ErrorDeNegocio('Revisa los datos de la compra.', 400, { errores });
  }
  return { nombre: capitalizar(nombre), apellido: capitalizar(apellido), cedula, eventoId, cantidad, metodoPago };
}

/** Valida que la cédula sea coherente con el titular ya registrado y que no supere el tope. */
export function verificarTopeYTitular({ titular, compradas, solicitud }) {
  if (titular && (claveNombre(titular.nombre) !== claveNombre(solicitud.nombre)
    || claveNombre(titular.apellido) !== claveNombre(solicitud.apellido))) {
    throw new ErrorDeNegocio(
      `La cédula ${solicitud.cedula} ya está registrada a nombre de ${iniciales(titular)}; verifica el documento.`,
      409,
      { motivo: 'TITULAR_DISTINTO' },
    );
  }
  const disponibles = MAX_BOLETAS_POR_CEDULA - compradas;
  if (solicitud.cantidad > disponibles) {
    throw new ErrorDeNegocio(
      disponibles <= 0
        ? `La cédula ${solicitud.cedula} ya compró las ${MAX_BOLETAS_POR_CEDULA} boletas permitidas.`
        : `La cédula ${solicitud.cedula} solo puede comprar ${disponibles} boleta(s) más.`,
      409,
      { motivo: 'TOPE_CEDULA', compradas, disponibles: Math.max(0, disponibles) },
    );
  }
}

/** Valida que el evento exista, no haya pasado y tenga aforo para la cantidad pedida. */
export function verificarEvento(evento, cantidad, ahora = new Date()) {
  if (!evento) throw new ErrorDeNegocio('El evento seleccionado no existe.', 404, { motivo: 'EVENTO_NO_EXISTE' });
  if (new Date(evento.fecha) <= ahora) {
    throw new ErrorDeNegocio('Ese concierto ya se realizó; elige una fecha próxima.', 409, { motivo: 'EVENTO_PASADO' });
  }
  const libres = evento.aforo - evento.vendidas;
  if (cantidad > libres) {
    throw new ErrorDeNegocio(
      libres <= 0 ? 'El evento está agotado.' : `Solo quedan ${libres} boleta(s) para este evento.`,
      409,
      { motivo: 'SIN_AFORO', libres: Math.max(0, libres) },
    );
  }
}

function iniciales(t) {
  return `${t.nombre.charAt(0)}. ${t.apellido.charAt(0)}.`;
}
