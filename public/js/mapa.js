// Mapa del escenario: tarima, palcos a los lados, platea Premium y Preferencial, y General de pie.
// Muestra sillas libres, ocupadas y elegidas; avisa con alCambiar({ zona, sillas }).
import { escapar, pesos } from './formato.js';
import { idSillaFila, idSillaPalco, nombreSilla, PLANO, zonaDeSilla } from './plano.js';

export function crearMapa(contenedor, { alCambiar }) {
  let zonas = [];
  let ocupadas = new Set();
  let maximo = 3;
  let seleccion = { zona: 'general', sillas: [] };

  const precio = (id) => zonas.find((z) => z.id === id)?.precio;

  const boton = (id) => {
    const z = zonaDeSilla(id);
    const ocupada = ocupadas.has(id);
    const elegida = seleccion.sillas.includes(id);
    return `<button type="button" class="silla silla--${z}${ocupada ? ' silla--ocupada' : ''}" data-silla="${id}" aria-pressed="${elegida}" ${ocupada ? 'disabled' : ''}
      title="${escapar(nombreSilla(id))} · ${ocupada ? 'ocupada' : pesos(precio(z) ?? 0)}" aria-label="${escapar(nombreSilla(id))}${ocupada ? ', ocupada' : ''}"></button>`;
  };

  const palcos = (desde, hasta) => {
    let html = '';
    for (let p = desde; p <= hasta; p++) {
      const sillas = Array.from({ length: PLANO.palco.sillasPorPalco }, (_, i) => boton(idSillaPalco(p, i + 1))).join('');
      html += `<div class="palco"><span>P${String(p).padStart(2, '0')}</span><div>${sillas}</div></div>`;
    }
    return html;
  };

  const filas = (zona) => PLANO[zona].filas.map((f) => `
    <div class="mapa__fila mapa__fila--${zona}">
      <span class="mapa__letra">${f}</span>
      ${Array.from({ length: PLANO[zona].sillasPorFila }, (_, i) => boton(idSillaFila(zona, f, i + 1))).join('')}
      <span class="mapa__letra">${f}</span>
    </div>`).join('');

  function pintar() {
    const general = zonas.find((z) => z.id === 'general');
    contenedor.innerHTML = `
      <div class="tarima">TARIMA</div>
      <div class="mapa__cuerpo">
        <div class="palcos">${palcos(1, 5)}</div>
        <div class="platea">${filas('premium')}<div class="mapa__pasillo"></div>${filas('preferencial')}</div>
        <div class="palcos">${palcos(6, 10)}</div>
      </div>
      <button type="button" class="zona-general" data-zona="general" aria-pressed="${seleccion.zona === 'general'}"
        ${general && general.disponibles <= 0 ? 'disabled' : ''}>
        <strong>GENERAL</strong> · de pie${general ? ` · ${pesos(general.precio)} · ${general.disponibles.toLocaleString('es-CO')} disponibles` : ''}
      </button>`;
  }

  function avisar() {
    pintar();
    alCambiar({ ...seleccion, sillas: [...seleccion.sillas] });
  }

  contenedor.addEventListener('click', (e) => {
    const silla = e.target.closest('[data-silla]');
    if (silla && !silla.disabled) {
      const id = silla.dataset.silla;
      const z = zonaDeSilla(id);
      if (seleccion.zona !== z) seleccion = { zona: z, sillas: [] }; // una localidad por compra
      if (seleccion.sillas.includes(id)) seleccion.sillas = seleccion.sillas.filter((s) => s !== id);
      else if (seleccion.sillas.length < maximo) seleccion.sillas.push(id);
      else {
        alCambiar({ ...seleccion, limite: true });
        return;
      }
      if (!seleccion.sillas.length && z !== 'general') seleccion.zona = z;
      avisar();
      return;
    }
    const general = e.target.closest('[data-zona="general"]');
    if (general && !general.disabled) {
      seleccion = { zona: 'general', sillas: [] };
      avisar();
    }
  });

  return {
    cargar({ zonas: z, ocupadas: o }) {
      zonas = z;
      ocupadas = new Set(o);
      seleccion.sillas = seleccion.sillas.filter((s) => !ocupadas.has(s));
      pintar();
    },
    elegirZona(id) {
      seleccion = { zona: id, sillas: [] };
      avisar();
    },
    fijarMaximo(n) {
      maximo = Math.max(1, n);
      if (seleccion.sillas.length > maximo) {
        seleccion.sillas = seleccion.sillas.slice(0, maximo);
        avisar();
      }
    },
    limpiar() {
      seleccion = { zona: 'general', sillas: [] };
      avisar();
    },
    seleccion: () => ({ ...seleccion, sillas: [...seleccion.sillas] }),
  };
}
