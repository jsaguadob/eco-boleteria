// API HTTP de la taquilla. Recibe un Request estándar (Web Fetch API) y devuelve un Response,
// así la misma función corre en Netlify Functions y en el servidor local de desarrollo.
import { repositorio } from '../datos/repositorio.mjs';
import { claveNombre, ErrorDeNegocio, MAX_BOLETAS_POR_CEDULA, METODOS_PAGO, validarSolicitudCompra } from '../dominio/reglas.mjs';
import { crearSesion, leerSesion, verificarClave } from '../seguridad/claves.mjs';

const CABECERAS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

const json = (cuerpo, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: CABECERAS });

async function leerJson(req) {
  try {
    return await req.json();
  } catch {
    throw new ErrorDeNegocio('El cuerpo de la solicitud debe ser JSON.', 400);
  }
}

function exigirSesion(req) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const usuario = leerSesion(token);
  if (!usuario) throw new ErrorDeNegocio('Tu sesión no es válida o venció. Ingresa de nuevo.', 401);
  return usuario;
}

const rutas = {
  // Diagnóstico sin secretos: dice qué variable falta o qué tipo de error da la base de datos.
  'GET /api/salud': async () => {
    const local = process.env.ECO_LOCAL === '1';
    const faltan = [];
    if (!local && !process.env.DATABASE_URL && !process.env.NETLIFY_DATABASE_URL) faltan.push('DATABASE_URL o NETLIFY_DATABASE_URL');
    if (!local && !process.env.SESSION_SECRET) faltan.push('SESSION_SECRET');
    if (faltan.length) return json({ ok: false, problema: 'configuracion', faltan }, 503);
    try {
      await repositorio().listarEventos();
      return json({ ok: true, almacenamiento: repositorio().tipo });
    } catch (error) {
      console.error('[eco] salud', error);
      return json({ ok: false, problema: 'base_de_datos', codigo: error.code ?? error.name }, 503);
    }
  },

  'POST /api/login': async (req) => {
    const { usuario, contrasena } = await leerJson(req);
    if (!String(usuario ?? '').trim() || !String(contrasena ?? '')) {
      throw new ErrorDeNegocio('Escribe el usuario y la contraseña.', 400);
    }
    const operador = await repositorio().buscarOperador(String(usuario).trim());
    // Mismo mensaje para usuario o contraseña incorrectos: no revela cuál de los dos falló.
    if (!operador || !verificarClave(contrasena, operador.claveHash)) {
      throw new ErrorDeNegocio('Usuario o contraseña incorrectos.', 401);
    }
    return json({ token: crearSesion(operador.usuario), operador: { usuario: operador.usuario, nombre: operador.nombre } });
  },

  'GET /api/eventos': async (req) => {
    exigirSesion(req);
    return json(await repositorio().listarEventos());
  },

  'GET /api/cupo': async (req) => {
    exigirSesion(req);
    const cedula = (new URL(req.url).searchParams.get('cedula') ?? '').replace(/[.\s]/g, '');
    if (!/^[1-9][0-9]{5,9}$/.test(cedula)) throw new ErrorDeNegocio('La cédula debe tener entre 6 y 10 dígitos.', 400);
    const { compradas, titular } = await repositorio().cupoCedula(cedula);
    return json({
      cedula,
      compradas,
      disponibles: Math.max(0, MAX_BOLETAS_POR_CEDULA - compradas),
      maximo: MAX_BOLETAS_POR_CEDULA,
      titularRegistrado: Boolean(titular),
    });
  },

  'GET /api/metodos-pago': async (req) => {
    exigirSesion(req);
    return json(Object.entries(METODOS_PAGO).map(([id, nombre]) => ({ id, nombre })));
  },

  // Consulta de las compras de UN cliente. Exige cédula + primer apellido para que conocer
  // una cédula ajena no baste para ver sus compras; el error no revela cuál dato falló.
  'POST /api/consulta': async (req) => {
    exigirSesion(req);
    const entrada = await leerJson(req);
    const cedula = String(entrada.cedula ?? '').replace(/[.\s]/g, '');
    const apellido = String(entrada.apellido ?? '').trim();
    if (!/^[1-9][0-9]{5,9}$/.test(cedula) || !apellido) {
      throw new ErrorDeNegocio('Escribe la cédula (6 a 10 dígitos) y el primer apellido.', 400);
    }
    const { titular, compras } = await repositorio().comprasDeCedula(cedula);
    if (!titular || claveNombre(titular.apellido) !== claveNombre(apellido) || !compras.length) {
      throw new ErrorDeNegocio('No encontramos compras con esa cédula y ese apellido.', 404);
    }
    const compradas = compras.reduce((s, c) => s + c.cantidad, 0);
    return json({
      titular: { nombre: titular.nombre, apellido: titular.apellido },
      compradas,
      disponibles: Math.max(0, MAX_BOLETAS_POR_CEDULA - compradas),
      maximo: MAX_BOLETAS_POR_CEDULA,
      compras,
    });
  },

  'POST /api/compras': async (req) => {
    const operador = exigirSesion(req);
    const solicitud = validarSolicitudCompra(await leerJson(req));
    return json(await repositorio().registrarCompra(solicitud, operador), 201);
  },
};

export async function atender(req) {
  const ruta = new URL(req.url).pathname.replace(/\/+$/, '');
  const manejador = rutas[`${req.method} ${ruta}`];
  try {
    if (!manejador) {
      const existe = Object.keys(rutas).some((r) => r.endsWith(` ${ruta}`));
      return json({ error: existe ? 'Método no permitido.' : 'Ruta no encontrada.' }, existe ? 405 : 404);
    }
    return await manejador(req);
  } catch (error) {
    if (error instanceof ErrorDeNegocio) return json({ error: error.message, ...error.detalle }, error.estado);
    console.error('[eco]', error);
    return json({ error: 'La taquilla no está disponible en este momento. Intenta de nuevo.' }, 500);
  }
}
