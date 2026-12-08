// Carrusel de conciertos: flechas, puntos, teclado, deslizamiento táctil y avance automático
// (se pausa al pasar el mouse o al enfocar, y se desactiva si el usuario pide menos movimiento).
import { afiche } from './afiches.js';
import { escapar, fecha, horaDe, pesos } from './formato.js';

const INTERVALO_MS = 6000;

export function crearCarrusel({ alComprar }) {
  const raiz = document.getElementById('carrusel');
  const pista = document.getElementById('carrusel-pista');
  const puntos = document.getElementById('carrusel-puntos');
  const reducirMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actual = 0;
  let total = 0;
  let temporizador;

  function ir(indice) {
    if (!total) return;
    actual = (indice + total) % total;
    pista.style.transform = `translateX(-${actual * 100}%)`;
    [...pista.children].forEach((s, i) => {
      s.setAttribute('aria-hidden', String(i !== actual));
      s.querySelectorAll('button').forEach((b) => { b.tabIndex = i === actual ? 0 : -1; });
    });
    [...puntos.children].forEach((p, i) => p.setAttribute('aria-current', String(i === actual)));
  }

  function programar() {
    clearInterval(temporizador);
    if (!reducirMovimiento && total > 1) temporizador = setInterval(() => ir(actual + 1), INTERVALO_MS);
  }

  function pintar(eventos) {
    total = eventos.length;
    pista.innerHTML = eventos.map((e, i) => {
      const porcentaje = Math.min(100, Math.round((e.vendidas / e.aforo) * 100));
      const libres = e.zonas ? e.zonas.reduce((t, z) => t + z.disponibles, 0) : e.aforo - e.vendidas;
      return `
        <li class="diapositiva" data-evento="${escapar(e.id)}" aria-roledescription="diapositiva" aria-label="${i + 1} de ${total}">
          <div class="diapositiva__afiche">${afiche(e)}</div>
          <div class="diapositiva__info">
            <p class="sobretitulo">${escapar(e.titulo)}</p>
            <h2>${escapar(e.artista)}</h2>
            <p class="diapositiva__fecha">${escapar(fecha(e.fecha))} · ${escapar(horaDe(e.fecha))}</p>
            <p class="diapositiva__lugar">${escapar(e.lugar)}, ${escapar(e.ciudad)}</p>
            <p class="diapositiva__precio"><small>Desde</small> ${pesos(e.precio)}</p>
            <ul class="precios" aria-label="Precios por localidad">
              ${(e.zonas ?? []).map((z) => `<li class="precio precio--${z.id}"><span>${z.id === 'palco' ? 'Palco de 4' : escapar(z.nombre)}</span><strong>${pesos(z.id === 'palco' ? z.precio * 4 : z.precio)}</strong></li>`).join('')}
            </ul>
            <div class="pulso" role="meter" aria-valuemin="0" aria-valuemax="${e.aforo}" aria-valuenow="${e.vendidas}"
                 aria-label="Aforo vendido">
              <div class="pulso__barra" data-lleno="${porcentaje}"></div>
              <span>${porcentaje}% vendido · ${libres > 0 ? `${libres.toLocaleString('es-CO')} libres` : 'Agotado'}</span>
            </div>
            <button class="btn btn--primario" data-comprar="${escapar(e.id)}" ${libres > 0 ? '' : 'disabled'}>Comprar boletas</button>
          </div>
        </li>`;
    }).join('');
    puntos.innerHTML = eventos.map((e, i) =>
      `<button class="carrusel__punto" aria-label="Ver ${escapar(e.artista)}" data-ir="${i}"></button>`).join('');
    // El CSP no permite estilos en línea dentro del HTML; se asignan desde JS (CSSOM sí está permitido).
    pista.querySelectorAll('[data-lleno]').forEach((b) => b.style.setProperty('--lleno', `${b.dataset.lleno}%`));
    ir(Math.min(actual, total - 1));
    programar();
  }

  document.getElementById('carrusel-anterior').addEventListener('click', () => { ir(actual - 1); programar(); });
  document.getElementById('carrusel-siguiente').addEventListener('click', () => { ir(actual + 1); programar(); });
  puntos.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ir]');
    if (b) { ir(Number(b.dataset.ir)); programar(); }
  });
  pista.addEventListener('click', (e) => {
    const b = e.target.closest('[data-comprar]');
    if (b) alComprar(b.dataset.comprar);
  });
  raiz.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { ir(actual - 1); programar(); }
    if (e.key === 'ArrowRight') { ir(actual + 1); programar(); }
  });
  raiz.addEventListener('mouseenter', () => clearInterval(temporizador));
  raiz.addEventListener('mouseleave', programar);
  raiz.addEventListener('focusin', () => clearInterval(temporizador));
  raiz.addEventListener('focusout', programar);

  let inicioX = null;
  pista.addEventListener('pointerdown', (e) => { inicioX = e.clientX; });
  pista.addEventListener('pointerup', (e) => {
    if (inicioX !== null && Math.abs(e.clientX - inicioX) > 50) { ir(actual + (e.clientX < inicioX ? 1 : -1)); programar(); }
    inicioX = null;
  });

  return { pintar, ir, detener: () => clearInterval(temporizador) };
}
