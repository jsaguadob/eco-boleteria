// Área de compras.
//  · Operario: muestra el comprobante de la compra recién confirmada, o las compras de UN cliente
//    consultado con cédula + primer apellido. Nunca lista a otros clientes.
//  · Cliente: «Mis compras», todas las compras de su cédula.
// La cédula aparece enmascarada: la pantalla puede estar a la vista del público.
import { api } from './api.js';
import { escapar, fecha, horaDe, METODOS, pesos } from './formato.js';
import { ondaSvg, reproducir } from './huella.js';
import { nombreSilla } from './plano.js';

const area = document.getElementById('area-compras');
const vacia = document.getElementById('area-vacia');
const ZONAS = { palco: 'Palco', premium: 'Premium', preferencial: 'Preferencial', general: 'General' };

/** «1144556677» → «••••••6677» */
export function enmascararCedula(cedula) {
  const c = String(cedula);
  return '•'.repeat(Math.max(0, c.length - 4)) + c.slice(-4);
}

function comprobante(c, { nueva = false } = {}) {
  const zona = c.zona ?? 'general';
  const boletas = c.boletas.map((codigo, i) => `
    <li class="talon">
      <span class="talon__datos">
        <code class="talon__codigo">${escapar(codigo)}</code>
        <small class="talon__silla">${escapar(c.sillas?.[i] ? nombreSilla(c.sillas[i]) : `${ZONAS[zona]} · de pie`)}</small>
      </span>
      ${ondaSvg(codigo)}
      <button type="button" class="btn-icono" data-escuchar="${escapar(codigo)}" aria-label="Escuchar la huella de ${escapar(codigo)}">▶</button>
    </li>`).join('');

  return `
    <article class="compra-registrada${nueva ? ' compra-registrada--nueva' : ''}" data-compra-id="${c.id}">
      <header>
        <strong class="compra-registrada__cliente">${escapar(c.nombre)} ${escapar(c.apellido)}</strong>
        <span class="compra-registrada__cedula">CC ${escapar(enmascararCedula(c.cedula))}</span>
      </header>
      <p class="compra-registrada__evento">${escapar(c.evento.artista)} · ${escapar(fecha(c.evento.fecha))}</p>
      <p class="compra-registrada__detalle">
        <span class="insignia-zona insignia-zona--${escapar(zona)}">${escapar(ZONAS[zona] ?? zona)}</span>
        <span data-campo="cantidad">${c.cantidad} boleta${c.cantidad > 1 ? 's' : ''}</span> ·
        <span data-campo="metodo">${escapar(METODOS[c.metodoPago] ?? c.metodoPago)}</span> ·
        <strong data-campo="total">${pesos(c.total)}</strong>
      </p>
      <ul class="talonario">${boletas}</ul>
      <footer>Compra Nº ${c.id} · ${c.canal === 'web' ? 'comprada en línea' : `vendida por ${escapar(c.operador)}`} a las ${escapar(horaDe(c.creadaEn))}</footer>
    </article>`;
}

export function mostrarCompra(compra) {
  area.innerHTML = comprobante(compra, { nueva: true });
  vacia.hidden = true;
}

export function mostrarConsulta({ titular, maximo, porEvento = [], compras }, { titulo } = {}) {
  if (!compras.length) {
    limpiarArea();
    return;
  }
  // El tope es por concierto: se muestra cuántas lleva en cada uno.
  const cupos = porEvento.map((p) => `<li><span>${escapar(p.artista)}</span>
    <strong>${p.compradas > maximo ? `palco · ${p.compradas}` : `${p.compradas} de ${maximo}`}</strong></li>`).join('');
  area.innerHTML = `
    <p class="resumen-cliente"><strong>${escapar(titulo ?? `Compras de ${titular.nombre} ${titular.apellido}`)}</strong></p>
    <ul class="cupos-evento" aria-label="Boletas por concierto">${cupos}</ul>
    ${compras.map((c) => comprobante(c)).join('')}`;
  vacia.hidden = true;
}

export function limpiarArea() {
  area.innerHTML = '';
  vacia.hidden = false;
}

/** Ajusta el área según el rol de la sesión. */
export function configurarArea(perfil) {
  const formConsulta = document.getElementById('form-consulta');
  if (perfil.rol === 'cliente') {
    document.getElementById('titulo-area').textContent = 'Mis compras';
    document.getElementById('area-ayuda').innerHTML = 'Tus boletas, con su código verificable y su <strong>huella sonora</strong> única: pulsa ▶ para escucharla.';
    vacia.textContent = 'Todavía no has comprado boletas. Elige tus sillas y reserva: tienes 15 minutos para pagar.';
    formConsulta.remove();
    return;
  }
  const cedulaConsulta = document.getElementById('consulta-cedula');
  const apellidoConsulta = document.getElementById('consulta-apellido');
  const mensajeConsulta = document.getElementById('mensaje-consulta');
  cedulaConsulta.addEventListener('input', () => { cedulaConsulta.value = cedulaConsulta.value.replace(/\D/g, ''); });
  formConsulta.addEventListener('submit', async (e) => {
    e.preventDefault();
    mensajeConsulta.hidden = true;
    const boton = document.getElementById('btn-consultar');
    boton.disabled = true;
    try {
      mostrarConsulta(await api.consultar(cedulaConsulta.value, apellidoConsulta.value));
      formConsulta.reset();
    } catch (error) {
      limpiarArea();
      mensajeConsulta.textContent = error.message;
      mensajeConsulta.hidden = false;
    } finally {
      boton.disabled = false;
    }
  });
}

/** Cliente: recarga «Mis compras» y devuelve el resumen (compradas / disponibles). */
export async function cargarMisCompras() {
  const resumen = await api.misCompras();
  mostrarConsulta(resumen, { titulo: 'Tus boletas' });
  return resumen;
}

area.addEventListener('click', (e) => {
  const boton = e.target.closest('[data-escuchar]');
  if (!boton) return;
  reproducir(boton.dataset.escuchar);
  boton.classList.add('sonando');
  setTimeout(() => boton.classList.remove('sonando'), 1000);
});
