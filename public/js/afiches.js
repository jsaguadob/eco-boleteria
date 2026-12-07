// Afiches generativos: cada concierto dibuja su propia imagen SVG a partir de su paleta e id.
// No se usan fotos de terceros; el mismo evento produce siempre el mismo afiche.
import { aleatorio, escapar, fechaBreve } from './formato.js';

function partirEnLineas(texto, maximo = 13) {
  const lineas = [];
  for (const palabra of texto.split(/\s+/)) {
    const ultima = lineas.at(-1);
    if (ultima && (ultima + ' ' + palabra).length <= maximo) lineas[lineas.length - 1] = `${ultima} ${palabra}`;
    else lineas.push(palabra);
  }
  return lineas;
}

export function afiche(evento) {
  const [c1, c2, fondo] = evento.paleta;
  const azar = aleatorio(evento.id);
  const id = `af-${evento.id}`;
  const cx = 120 + azar() * 200;
  const cy = 150 + azar() * 90;

  const anillos = Array.from({ length: 7 }, (_, i) =>
    `<circle cx="${cx}" cy="${cy}" r="${60 + i * 34}" fill="none" stroke="${c2}" stroke-opacity="${0.55 - i * 0.07}" stroke-width="${2 + (i % 2)}" ${i % 3 === 2 ? 'stroke-dasharray="4 10"' : ''}/>`).join('');

  const barras = Array.from({ length: 28 }, (_, i) => {
    const alto = 12 + azar() ** 1.6 * 90;
    return `<rect x="${14 + i * 13.6}" y="${500 - 40 - alto}" width="8" height="${alto}" rx="4" fill="${i % 4 === 0 ? c1 : c2}" opacity="0.9"/>`;
  }).join('');

  const lineas = partirEnLineas(evento.artista.toUpperCase());
  const tam = lineas.length > 2 ? 38 : 46;
  const arriba = 330 - lineas.length * (tam + 2); // el nombre termina antes de las barras
  const nombre = lineas.map((l, i) =>
    `<text x="28" y="${arriba + tam + i * (tam + 2)}" font-size="${tam}" font-weight="800" fill="#fffaf0" font-family="Bricolage Grotesque, system-ui, sans-serif" letter-spacing="-1">${escapar(l)}</text>`).join('');

  return `
<svg viewBox="0 0 400 500" role="img" aria-label="Afiche de ${escapar(evento.artista)}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}-g" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="${fondo}"/><stop offset="1" stop-color="#05040d"/>
    </linearGradient>
    <radialGradient id="${id}-s" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="500" fill="url(#${id}-g)"/>
  <circle cx="${cx}" cy="${cy}" r="150" fill="url(#${id}-s)" opacity="0.75"/>
  <circle cx="${cx}" cy="${cy}" r="46" fill="${c1}"/>
  ${anillos}
  ${barras}
  <text x="28" y="48" font-size="15" font-weight="700" fill="${c2}" font-family="JetBrains Mono, monospace" letter-spacing="3">${escapar(fechaBreve(evento.fecha).toUpperCase())} · ${escapar(evento.ciudad.toUpperCase())}</text>
  ${nombre}
</svg>`;
}
