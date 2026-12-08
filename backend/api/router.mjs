// API HTTP de la boletería. Recibe un Request estándar (Web Fetch API) y devuelve un Response,
// así la misma función corre en Netlify Functions y en el servidor local de desarrollo.
//
// Dos tipos de sesión:
//   operario → taquilla: vende a cualquier cliente, consulta compras con cédula + apellido.
//   cliente  → cuenta propia: compra solo a su nombre y ve sus compras.
import { almacen } from '../datos/almacen.mjs';
import {
  cedulaValida, ErrorDeNegocio, limpiarCedula, METODOS_PAGO,
  validarMetodoPago, validarRegistro, validarSolicitudCompra, validarSolicitudReserva,
} from '../dominio/reglas.mjs';
import { crearSesion, hashClave, leerSesion, verificarClave } from '../seguridad/claves.mjs';
import * as ventas from '../servicio/ventas.mjs';

const CABECERAS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

const json = (cuerpo, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: CABECERAS });

async function leerJson(req) {
  try {
    return (await req.json()) ?? {};
  } catch {
    throw new ErrorDeNegocio('El cuerpo de la solicitud debe ser JSON.', 400);
  }
}

function exigirSesion(req, ...roles) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const sesion = leerSesion(token);
  if (!sesion) throw new ErrorDeNegocio('Tu sesión no es válida o venció. Ingresa de nuevo.', 401);
  if (roles.length && !roles.includes(sesion.rol)) {
    throw new ErrorDeNegocio('Esta opción no está disponible para tu tipo de cuenta.', 403);
  }
  return sesion;
}

/** Para un cliente, los datos del comprador salen de su cuenta (ignora lo que venga en el cuerpo). */
const datosDelComprador = (sesion) => (sesion.rol === 'cliente' ? ventas.datosDeCuenta(sesion.usuario) : null);

function respuestaDeIngreso(perfil) {
  return { token: crearSesion({ usuario: perfil.usuario, rol: perfil.rol, cedula: perfil.cedula ?? null }), perfil };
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
      await almacen().eventos();
      return json({ ok: true, almacenamiento: almacen().tipo });
    } catch (error) {
      console.error('[eco] salud', error);
      return json({ ok: false, problema: 'base_de_datos', codigo: error.code ?? error.name }, 503);
    }
  },

  // ---- Ingreso y cuentas ----
  'POST /api/login': async (req) => {
    const { usuario, contrasena } = await leerJson(req);
    const nombre = String(usuario ?? '').trim();
    if (!nombre || !String(contrasena ?? '')) throw new ErrorDeNegocio('Escribe el usuario y la contraseña.', 400);

    const operador = await almacen().buscarOperador(nombre);
    if (operador && verificarClave(contrasena, operador.claveHash)) {
      return json(respuestaDeIngreso({ usuario: operador.usuario, rol: 'operario', nombre: operador.nombre }));
    }
    const cuenta = !operador && (await almacen().buscarCuenta(nombre.toLowerCase()));
    if (cuenta && verificarClave(contrasena, cuenta.claveHash)) {
      return json(respuestaDeIngreso({
        usuario: cuenta.usuario, rol: 'cliente', nombre: cuenta.nombre, apellido: cuenta.apellido, cedula: cuenta.cedula,
      }));
    }
    // Mismo mensaje para usuario o contraseña incorrectos: no revela cuál de los dos falló.
    throw new ErrorDeNegocio('Usuario o contraseña incorrectos.', 401);
  },

  'POST /api/registro': async (req) => {
    const datos = validarRegistro(await leerJson(req));
    const perfil = await ventas.registrarCuenta(datos, hashClave(datos.contrasena));
    return json(respuestaDeIngreso(perfil), 201);
  },

  // ---- Catálogo ----
  'GET /api/eventos': async (req) => {
    exigirSesion(req);
    return json(await ventas.listarEventos());
  },

  'GET /api/sillas': async (req) => {
    exigirSesion(req);
    const eventoId = new URL(req.url).searchParams.get('evento') ?? '';
    if (!eventoId) throw new ErrorDeNegocio('Indica el evento.', 400);
    return json(await ventas.sillasOcupadas(eventoId));
  },

  'GET /api/metodos-pago': async (req) => {
    exigirSesion(req);
    return json(Object.entries(METODOS_PAGO).map(([id, nombre]) => ({ id, nombre })));
  },

  // ---- Reservas de 15 minutos ----
  'POST /api/reservas': async (req) => {
    const sesion = exigirSesion(req);
    const solicitud = validarSolicitudReserva(await leerJson(req), await datosDelComprador(sesion));
    return json(await ventas.reservar(solicitud, sesion), 201);
  },

  'POST /api/reservas/confirmar': async (req) => {
    const sesion = exigirSesion(req);
    const entrada = await leerJson(req);
    const errores = {};
    const metodoPago = validarMetodoPago(entrada.metodoPago, errores);
    if (Object.keys(errores).length) throw new ErrorDeNegocio('Elige cómo se pagan las boletas.', 400, { errores });
    return json(await ventas.confirmarReserva(String(entrada.reservaId ?? ''), metodoPago, sesion), 201);
  },

  'POST /api/reservas/cancelar': async (req) => {
    const sesion = exigirSesion(req);
    const { reservaId } = await leerJson(req);
    return json(await ventas.cancelarReserva(String(reservaId ?? ''), sesion));
  },

  // ---- Compra directa (reserva + pago en un paso) ----
  'POST /api/compras': async (req) => {
    const sesion = exigirSesion(req);
    const solicitud = validarSolicitudCompra(await leerJson(req), await datosDelComprador(sesion));
    return json(await ventas.comprar(solicitud, sesion), 201);
  },

  // ---- Consultas ----
  'GET /api/mis-compras': async (req) => {
    const sesion = exigirSesion(req, 'cliente');
    const { cedula } = await ventas.datosDeCuenta(sesion.usuario);
    return json(await ventas.misCompras(cedula));
  },

  'GET /api/cupo': async (req) => {
    exigirSesion(req, 'operario');
    const params = new URL(req.url).searchParams;
    const cedula = limpiarCedula(params.get('cedula'));
    const eventoId = String(params.get('evento') ?? '').trim();
    if (!cedulaValida(cedula)) throw new ErrorDeNegocio('La cédula debe tener entre 6 y 10 dígitos.', 400);
    if (!eventoId) throw new ErrorDeNegocio('Indica el concierto: el tope de 3 boletas es por concierto.', 400);
    return json(await ventas.cupo(cedula, eventoId));
  },

  // Compras de UN cliente, para el operario: cédula + primer apellido (conocer una cédula ajena no basta).
  'POST /api/consulta': async (req) => {
    exigirSesion(req, 'operario');
    const entrada = await leerJson(req);
    const cedula = limpiarCedula(entrada.cedula);
    const apellido = String(entrada.apellido ?? '').trim();
    if (!cedulaValida(cedula) || !apellido) {
      throw new ErrorDeNegocio('Escribe la cédula (6 a 10 dígitos) y el primer apellido.', 400);
    }
    return json(await ventas.consultarCliente(cedula, apellido));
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
