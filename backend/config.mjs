// Configuración leída de variables de entorno.
// En Netlify son obligatorias DATABASE_URL (o NETLIFY_DATABASE_URL) y SESSION_SECRET.
// El servidor local (server/servidor-local.mjs) marca ECO_LOCAL=1 y, si no hay
// base de datos, usa un repositorio en memoria para poder desarrollar sin instalar nada.

export function configuracion() {
  const local = process.env.ECO_LOCAL === '1';
  const urlBaseDatos = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || '';
  const secretoSesion = process.env.SESSION_SECRET || (local ? 'secreto-solo-para-desarrollo-local' : '');

  if (!local && !urlBaseDatos) throw new Error('Falta la variable DATABASE_URL en el entorno.');
  if (!secretoSesion) throw new Error('Falta la variable SESSION_SECRET en el entorno.');

  // Duración de la reserva de sillas: 15 minutos. Solo en local se puede acortar (pruebas de vencimiento).
  const segundosLocal = Number(process.env.ECO_RESERVA_SEGUNDOS);
  const segundosReserva = local && segundosLocal > 0 ? segundosLocal : 15 * 60;

  return { local, urlBaseDatos, secretoSesion, segundosReserva };
}
