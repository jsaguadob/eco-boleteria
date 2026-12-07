// Área de compras: muestra la compra que se acaba de confirmar (como un comprobante) o las
// compras de UN cliente consultado con cédula + primer apellido. Nunca lista a otros clientes,
// y la cédula aparece enmascarada: la pantalla de la taquilla puede estar a la vista del público.
import { api } from './api.js';
import { escapar, fecha, horaDe, METODOS, pesos } from './formato.js';
import { ondaSvg, reproducir } from './huella.js';

const area = document.getElementById('area-compras');
const vacia = document.getElementById('area-vacia');

/** «1144556677» → «••••••6677» */
export function enmascararCedula(cedula) {
  const c = String(cedula);
  return '•'.repeat(Math.max(0, c.length - 4)) + c.slice(-4);
}

function comprobante(c) {
  const boletas = c.boletas.map((codigo) => `
    <li class="talon">
      <code class="talon__codigo">${escapar(codigo)}</code>
      ${ondaSvg(codigo)}
      <button type="button" class="btn-icono" data-escuchar="${escapar(codigo)}" aria-label="Escuchar la huella de ${escapar(codigo)}">▶</button>
    </li>`).join('');

  return `
    <article class="compra-registrada compra-registrada--nueva" data-compra-id="${c.id}">
      <header>
        <strong class="compra-registrada__cliente">${escapar(c.nombre)} ${escapar(c.apellido)}</strong>
        <span class="compra-registrada__cedula">CC ${escapar(enmascararCedula(c.cedula))}</span>
      </header>
      <p class="compra-registrada__evento">${escapar(c.evento.artista)} · ${escapar(fecha(c.evento.fecha))}</p>
      <p class="compra-registrada__detalle">
        <span data-campo="cantidad">${c.cantidad} boleta${c.cantidad > 1 ? 's' : ''}</span> ·
        <span data-campo="metodo">${escapar(METODOS[c.metodoPago] ?? c.metodoPago)}</span> ·
        <strong data-campo="total">${pesos(c.total)}</strong>
      </p>
      <ul class="talonario">${boletas}</ul>
      <footer>Compra Nº ${c.id} · vendida por ${escapar(c.operador)} a las ${escapar(horaDe(c.creadaEn))}</footer>
    </article>`;
}

export function mostrarCompra(compra) {
  area.innerHTML = comprobante(compra);
  vacia.hidden = true;
}

export function mostrarConsulta({ titular, compradas, maximo, compras }) {
  area.innerHTML = `
    <p class="resumen-cliente"><strong>Compras de ${escapar(titular.nombre)} ${escapar(titular.apellido)}</strong>
      <span>${compradas} de ${maximo} boletas</span></p>
    ${compras.map(comprobante).join('')}`;
  vacia.hidden = true;
}

const formConsulta = document.getElementById('form-consulta');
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

export function limpiarArea() {
  if (!area.childElementCount) return;
  area.innerHTML = '';
  vacia.hidden = false;
}

area.addEventListener('click', (e) => {
  const boton = e.target.closest('[data-escuchar]');
  if (!boton) return;
  reproducir(boton.dataset.escuchar);
  boton.classList.add('sonando');
  setTimeout(() => boton.classList.remove('sonando'), 1000);
});
