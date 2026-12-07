// Manejo de la sesión del operario en el navegador (sessionStorage: se borra al cerrar la pestaña).
const CLAVE = 'eco.sesion';

export function guardarSesion({ token, operador }) {
  sessionStorage.setItem(CLAVE, JSON.stringify({ token, operador }));
}

export function leerSesion() {
  try {
    const datos = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
    return datos && sesionVigente(datos.token) ? datos : null;
  } catch {
    return null;
  }
}

export function cerrarSesion() {
  sessionStorage.removeItem(CLAVE);
  location.replace('index.html');
}

/** Lee la expiración del token (la firma la valida el servidor). */
export function sesionVigente(token) {
  try {
    const carga = String(token).split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(carga)).exp > Date.now();
  } catch {
    return false;
  }
}
