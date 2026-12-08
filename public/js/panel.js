// Panel de ventas: pestañas Eventos, Compra y Cerrar sesión.
import { api } from './api.js';
import { configurarArea } from './area.js';
import { crearCarrusel } from './carrusel.js';
import { crearFormularioCompra } from './compra.js';
import { cerrarSesion, leerSesion } from './sesion.js';

const sesion = leerSesion();
const perfil = sesion?.perfil ?? { rol: 'operario', usuario: '' };
document.body.dataset.rol = perfil.rol;
document.getElementById('usuario-actual').textContent = perfil.rol === 'cliente'
  ? `Hola, ${perfil.nombre}`
  : `Turno de ${perfil.usuario}`;
configurarArea(perfil);

const pestanas = {
  eventos: { tab: document.getElementById('tab-eventos'), panel: document.getElementById('panel-eventos') },
  compra: { tab: document.getElementById('tab-compra'), panel: document.getElementById('panel-compra') },
};
const tabSalir = document.getElementById('tab-salir');

function mostrar(nombre, { enfocar = false } = {}) {
  for (const [clave, { tab, panel }] of Object.entries(pestanas)) {
    const activa = clave === nombre;
    tab.setAttribute('aria-selected', String(activa));
    tab.tabIndex = activa ? 0 : -1;
    panel.hidden = !activa;
  }
  if (enfocar) pestanas[nombre].tab.focus();
  history.replaceState(null, '', `#${nombre}`);
}

pestanas.eventos.tab.addEventListener('click', () => mostrar('eventos'));
pestanas.compra.tab.addEventListener('click', () => mostrar('compra'));
tabSalir.addEventListener('click', async () => {
  await formulario.liberar(); // si había sillas apartadas, quedan libres de inmediato
  cerrarSesion();
});

// Flechas izquierda/derecha entre pestañas (patrón ARIA de tabs).
const orden = [pestanas.eventos.tab, pestanas.compra.tab, tabSalir];
document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  const i = orden.indexOf(document.activeElement);
  if (i < 0 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const siguiente = orden[(i + (e.key === 'ArrowRight' ? 1 : orden.length - 1)) % orden.length];
  orden.forEach((t) => { t.tabIndex = t === siguiente ? 0 : -1; });
  siguiente.focus();
});

const formulario = crearFormularioCompra({ perfil, alCambiarVentas: () => cargarEventos() });
const carrusel = crearCarrusel({
  alComprar: (eventoId) => {
    mostrar('compra');
    formulario.preseleccionar(eventoId);
  },
});

async function cargarEventos() {
  const mensaje = document.getElementById('mensaje-eventos');
  try {
    const eventos = await api.eventos();
    carrusel.pintar(eventos);
    formulario.cargarEventos(eventos);
    mensaje.hidden = true;
  } catch (error) {
    mensaje.textContent = error.message;
    mensaje.hidden = false;
  }
}

mostrar(location.hash === '#compra' ? 'compra' : 'eventos');
cargarEventos();
