// Contraseñas con scrypt (sal aleatoria) y sesiones firmadas con HMAC-SHA256.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { configuracion } from '../config.mjs';

export function hashClave(clave) {
  const sal = randomBytes(16);
  const hash = scryptSync(String(clave), sal, 32);
  return `scrypt$${sal.toString('base64url')}$${hash.toString('base64url')}`;
}

export function verificarClave(clave, almacenado) {
  const [tipo, salB64, hashB64] = String(almacenado).split('$');
  if (tipo !== 'scrypt' || !salB64 || !hashB64) return false;
  const esperado = Buffer.from(hashB64, 'base64url');
  const calculado = scryptSync(String(clave), Buffer.from(salB64, 'base64url'), esperado.length);
  return timingSafeEqual(esperado, calculado);
}

const DURACION_SESION_MS = 8 * 60 * 60 * 1000; // un turno de taquilla

function firmar(datos) {
  return createHmac('sha256', configuracion().secretoSesion).update(datos).digest('base64url');
}

/** Sesión firmada con el rol: 'operario' (taquilla) o 'cliente' (cuenta propia, lleva su cédula). */
export function crearSesion({ usuario, rol, cedula = null }, ahora = Date.now()) {
  const carga = Buffer.from(JSON.stringify({ sub: usuario, rol, ced: cedula, exp: ahora + DURACION_SESION_MS })).toString('base64url');
  return `${carga}.${firmar(carga)}`;
}

/** Devuelve { usuario, rol, cedula } o null si el token es inválido o venció. */
export function leerSesion(token, ahora = Date.now()) {
  const [carga, firma] = String(token ?? '').split('.');
  if (!carga || !firma) return null;
  const esperada = Buffer.from(firmar(carga));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  try {
    const { sub, rol, ced, exp } = JSON.parse(Buffer.from(carga, 'base64url').toString('utf8'));
    if (typeof sub !== 'string' || !['operario', 'cliente'].includes(rol) || !(Number(exp) > ahora)) return null;
    return { usuario: sub, rol, cedula: ced ?? null };
  } catch {
    return null;
  }
}
