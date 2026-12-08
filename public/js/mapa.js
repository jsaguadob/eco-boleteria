// Mapa del escenario: tarima, palcos a los lados, platea Premium y Preferencial, y General de pie.
// Muestra sillas libres, ocupadas y elegidas; avisa con alCambiar({ zona, sillas }).
// Los palcos se venden completos: tocar cualquier silla de un palco elige sus 4 sillas.
import { escapar, pesos } from './formato.js';
import { idSillaFila, idSillaPalco, nombreSilla, palcoDeSilla, PLANO, sillasDelPalco, zonaDeSilla } from './plano.js';

export function crearMapa(contenedor, { alCambiar }) {
  let zonas = [];
  let ocupadas = new Set();
  let maximo = 3;
  let palcoPermitido = true;
  let seleccion = { zona: 'general', sillas: [] };

  const precio = (id) => zonas.find((z) => z.id === id)?.precio;

  const boton = (id, palcoOcupado = false) => {
    const z = zonaDeSilla(id);
    const ocupada = ocupadas.has(id) || palcoOcupado;
    const elegida = seleccion.sillas.includes(id);
    return `<button type="button" class="silla silla--${z}${ocupada ? ' silla--ocupada' : ''}" data-silla="${id}" aria-pressed="${elegida}" ${ocupada ? 'disabled' : ''}
      title="${escapar(nombreSilla(id))} · ${ocupada ? 'ocupada' : pesos(precio(z) ?? 0)}" aria-label="${escapar(nombreSilla(id))}${ocupada ? ', ocupada' : ''}"></button>`;
  };

  const palcos = (desde, hasta) => {
    let html = '';
    for (let p = desde; p <= hasta; p++) {
      const ids = sillasDelPalco(p);
      const ocupado = ids.some((id) => ocupadas.has(id)); // con una silla tomada, el palco ya no se vende
      const elegido = ids.every((id) => seleccion.sillas.includes(id));
      html += `<div class="palco${ocupado ? ' palco--ocupado' : ''}${elegido ? ' palco--elegido' : ''}" title="Palco ${String(p).padStart(2, '0')} completo · 4 sillas">
        <span>P${String(p).padStart(2, '0')}</span><div>${ids.map((id) => boton(id, ocupado)).join('')}</div></div>`;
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
      <p class="mapa__pista">Desliza las filas ← → para ver todas las sillas</p>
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
      if (z === 'palco') {
        if (!palcoPermitido) {
          alCambiar({ ...seleccion, sillas: [...seleccion.sillas], limite: 'palco' });
          return;
        }
        const palco = palcoDeSilla(id);
        const mismo = seleccion.zona === 'palco' && palcoDeSilla(seleccion.sillas[0]) === palco;
        seleccion = { zona: 'palco', sillas: mismo ? [] : sillasDelPalco(palco) };
        avisar();
        return;
      }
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
      const libres = seleccion.sillas.filter((s) => !ocupadas.has(s));
      seleccion.sillas = seleccion.zona === 'palco' && libres.length !== seleccion.sillas.length ? [] : libres;
      pintar();
    },
    elegirZona(id) {
      seleccion = { zona: id, sillas: [] };
      avisar();
    },
    fijarMaximo(n) {
      maximo = Math.max(1, n);
      if (seleccion.zona !== 'palco' && seleccion.sillas.length > maximo) {
        seleccion.sillas = seleccion.sillas.slice(0, maximo);
        avisar();
      }
    },
    /** El palco (4 boletas) solo lo compra una cédula que todavía no tiene boletas. */
    permitirPalco(si) {
      palcoPermitido = si;
      if (!si && seleccion.zona === 'palco' && seleccion.sillas.length) {
        seleccion.sillas = [];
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
