// Ventana de login: si las credenciales son correctas abre automáticamente el panel de ventas.
import { api } from './api.js';
import { guardarSesion, leerSesion } from './sesion.js';

if (leerSesion()) location.replace('panel.html');
// Ingresan el operario de taquilla y los clientes con cuenta propia; el servidor dice qué rol tiene.

const form = document.getElementById('form-login');
const usuario = document.getElementById('usuario');
const contrasena = document.getElementById('contrasena');
const mensaje = document.getElementById('mensaje-login');
const boton = document.getElementById('btn-ingresar');
const verClave = document.getElementById('btn-ver-clave');

function mostrarError(texto) {
  mensaje.textContent = texto;
  mensaje.hidden = false;
  form.classList.remove('sacudir');
  void form.offsetWidth; // reinicia la animación
  form.classList.add('sacudir');
}

verClave.addEventListener('click', () => {
  const visible = contrasena.type === 'text';
  contrasena.type = visible ? 'password' : 'text';
  verClave.textContent = visible ? 'Ver' : 'Ocultar';
  verClave.setAttribute('aria-pressed', String(!visible));
});

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  mensaje.hidden = true;
  if (!usuario.value.trim() || !contrasena.value) {
    mostrarError('Escribe el usuario y la contraseña.');
    (usuario.value.trim() ? contrasena : usuario).focus();
    return;
  }

  boton.disabled = true;
  boton.textContent = 'Verificando…';
  try {
    guardarSesion(await api.ingresar(usuario.value.trim(), contrasena.value));
    location.replace('panel.html');
  } catch (error) {
    mostrarError(error.message);
    contrasena.select();
    boton.disabled = false;
    boton.textContent = 'Ingresar';
  }
});
