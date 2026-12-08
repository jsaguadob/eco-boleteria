// Plano de sillas numeradas (espejo de backend/dominio/localidades.mjs; el servidor valida todo).
export const PLANO = {
  premium: { prefijo: 'PRE', filas: ['A', 'B', 'C'], sillasPorFila: 16 },
  preferencial: { prefijo: 'PRF', filas: ['D', 'E', 'F', 'G', 'H'], sillasPorFila: 20 },
  palco: { prefijo: 'PAL', palcos: 10, sillasPorPalco: 4 },
};

const dos = (n) => String(n).padStart(2, '0');

export const idSillaFila = (zona, fila, n) => `${PLANO[zona].prefijo}-${fila}-${dos(n)}`;
export const idSillaPalco = (palco, n) => `PAL-${dos(palco)}-${n}`;

export function zonaDeSilla(silla) {
  return { PAL: 'palco', PRE: 'premium', PRF: 'preferencial' }[String(silla).split('-')[0]] ?? null;
}

export function nombreSilla(silla) {
  const [p, a, b] = String(silla).split('-');
  if (p === 'PAL') return `Palco ${a}, silla ${b}`;
  if (p === 'PRE') return `Premium fila ${a}, silla ${b}`;
  if (p === 'PRF') return `Preferencial fila ${a}, silla ${b}`;
  return silla;
}
