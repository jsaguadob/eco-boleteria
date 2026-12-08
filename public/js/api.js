// Cliente de la API Node (/api/*). Adjunta la sesión y traduce errores a excepciones con mensaje.
import { cerrarSesion, leerSesion } from './sesion.js';

export class ErrorApi extends Error {
  constructor(mensaje, estado, datos) {
    super(mensaje);
    this.estado = estado;
    this.datos = datos;
  }
}

async function solicitar(ruta, { metodo = 'GET', cuerpo, conSesion = true } = {}) {
  const cabeceras = { accept: 'application/json' };
  if (cuerpo !== undefined) cabeceras['content-type'] = 'application/json';
  if (conSesion) {
    const sesion = leerSesion();
    if (!sesion) return cerrarSesion();
    cabeceras.authorization = `Bearer ${sesion.token}`;
  }

  let respuesta;
  try {
    respuesta = await fetch(ruta, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  } catch {
    throw new ErrorApi('No hay conexión con la taquilla. Revisa tu internet.', 0, {});
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (respuesta.status === 401 && conSesion) cerrarSesion();
  if (!respuesta.ok) throw new ErrorApi(datos.error ?? 'Ocurrió un error inesperado.', respuesta.status, datos);
  return datos;
}

export const api = {
  ingresar: (usuario, contrasena) => solicitar('/api/login', { metodo: 'POST', cuerpo: { usuario, contrasena }, conSesion: false }),
  eventos: () => solicitar('/api/eventos'),
  cupo: (cedula, eventoId) => solicitar(`/api/cupo?cedula=${encodeURIComponent(cedula)}&evento=${encodeURIComponent(eventoId)}`),
  comprar: (compra) => solicitar('/api/compras', { metodo: 'POST', cuerpo: compra }),
  consultar: (cedula, apellido) => solicitar('/api/consulta', { metodo: 'POST', cuerpo: { cedula, apellido } }),
  registrar: (datos) => solicitar('/api/registro', { metodo: 'POST', cuerpo: datos, conSesion: false }),
  sillas: (eventoId) => solicitar(`/api/sillas?evento=${encodeURIComponent(eventoId)}`),
  reservar: (datos) => solicitar('/api/reservas', { metodo: 'POST', cuerpo: datos }),
  confirmar: (reservaId, metodoPago) => solicitar('/api/reservas/confirmar', { metodo: 'POST', cuerpo: { reservaId, metodoPago } }),
  cancelar: (reservaId) => solicitar('/api/reservas/cancelar', { metodo: 'POST', cuerpo: { reservaId } }),
  misCompras: () => solicitar('/api/mis-compras'),
};
