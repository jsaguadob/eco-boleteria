// Huella sonora de una boleta: el código se convierte en una forma de onda (SVG) y en una
// melodía corta (Web Audio). En la puerta, el portero puede reconocer la boleta "de oído"
// y comparar la onda impresa con la que muestra el sistema.
import { aleatorio } from './formato.js';

// Escala pentatónica menor en La: suena agradable con cualquier combinación.
const ESCALA = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];

export function notasDe(codigo) {
  const azar = aleatorio(codigo);
  return Array.from({ length: 6 }, () => ESCALA[Math.floor(azar() * ESCALA.length)]);
}

export function ondaSvg(codigo, color = 'currentColor') {
  const azar = aleatorio(`onda:${codigo}`);
  const n = 40;
  const barras = Array.from({ length: n }, (_, i) => {
    const envolvente = Math.sin((Math.PI * (i + 0.5)) / n);
    const alto = Math.max(2, (0.25 + azar() * 0.75) * envolvente * 28);
    return `<rect x="${i * 5}" y="${16 - alto / 2}" width="3" height="${alto.toFixed(1)}" rx="1.5"/>`;
  }).join('');
  return `<svg class="onda" viewBox="0 0 200 32" aria-hidden="true" fill="${color}">${barras}</svg>`;
}

let contexto;

export function reproducir(codigo) {
  contexto ??= new (window.AudioContext || window.webkitAudioContext)();
  const inicio = contexto.currentTime + 0.05;
  notasDe(codigo).forEach((frecuencia, i) => {
    const osc = contexto.createOscillator();
    const vol = contexto.createGain();
    osc.type = i % 2 ? 'triangle' : 'sine';
    osc.frequency.value = frecuencia;
    const t = inicio + i * 0.16;
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(0.18, t + 0.02);
    vol.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(vol).connect(contexto.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  });
}
