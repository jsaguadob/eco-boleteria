// Registro de clientes: crea la cuenta con la cédula y entra directo al panel.
import { api } from './api.js';
import { guardarSesion, leerSesion } from './sesion.js';

if (leerSesion()) location.replace('panel.html');

const form = document.getElementById('form-registro');
const mensaje = document.getElementById('mensaje-registro');
const boton = document.getElementById('btn-crear-cuenta');
const campo = (id) => document.getElementById(id);

const LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]{1,29}$/;

function marcar(errores = {}) {
  form.querySelectorAll('[data-error-de]').forEach((el) => {
    el.textContent = errores[el.dataset.errorDe] ?? '';
    campo(el.dataset.errorDe)?.setAttribute('aria-invalid', String(Boolean(errores[el.dataset.errorDe])));
  });
  const primero = Object.keys(errores)[0];
  if (primero) campo(primero)?.focus();
}

campo('cedula').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); });
campo('usuario').addEventListener('input', (e) => { e.target.value = e.target.value.toLowerCase().replace(/\s/g, ''); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  mensaje.hidden = true;
  const datos = {
    nombre: campo('nombre').value.trim(),
    apellido: campo('apellido').value.trim(),
    cedula: campo('cedula').value,
    usuario: campo('usuario').value.trim(),
    contrasena: campo('contrasena').value,
  };
  const errores = {};
  if (!LETRAS.test(datos.nombre)) errores.nombre = 'Solo el primer nombre, sin espacios.';
  if (!LETRAS.test(datos.apellido)) errores.apellido = 'Solo el primer apellido, sin espacios.';
  if (!/^[1-9][0-9]{5,9}$/.test(datos.cedula)) errores.cedula = 'Entre 6 y 10 dígitos, sin puntos.';
  if (!/^[a-z0-9._]{4,20}$/.test(datos.usuario)) errores.usuario = 'De 4 a 20 caracteres: letras, números, punto o guion bajo.';
  if (datos.contrasena.length < 8 || !/[a-zA-Z]/.test(datos.contrasena) || !/[0-9]/.test(datos.contrasena)) {
    errores.contrasena = 'Mínimo 8 caracteres, con letras y números.';
  }
  if (campo('confirmacion').value !== datos.contrasena) errores.confirmacion = 'Las contraseñas no coinciden.';
  marcar(errores);
  if (Object.keys(errores).length) return;

  boton.disabled = true;
  boton.textContent = 'Creando tu cuenta…';
  try {
    guardarSesion(await api.registrar(datos));
    location.replace('panel.html#compra');
  } catch (error) {
    marcar(error.datos?.errores);
    mensaje.textContent = error.message;
    mensaje.hidden = false;
    boton.disabled = false;
    boton.textContent = 'Crear cuenta y entrar';
  }
});
