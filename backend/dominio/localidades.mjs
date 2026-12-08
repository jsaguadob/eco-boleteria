// Localidades del escenario y plano de sillas numeradas.
// Todos los conciertos usan el mismo plano (palcos, premium, preferencial) y el resto del aforo
// es General, de pie. El precio de cada localidad sale del precio base (General) por un factor.

export const ZONAS = [
  { id: 'palco', nombre: 'Palco', factor: 4, numerada: true, descripcion: 'Palco privado de 4 sillas con servicio a la silla; se vende completo.' },
  { id: 'premium', nombre: 'Premium', factor: 2.5, numerada: true, descripcion: 'Primeras filas frente a la tarima.' },
  { id: 'preferencial', nombre: 'Preferencial', factor: 1.6, numerada: true, descripcion: 'Sillas numeradas con buena vista.' },
  { id: 'general', nombre: 'General', factor: 1, numerada: false, descripcion: 'De pie, sin silla asignada.' },
];

export const PLANO = {
  premium: { prefijo: 'PRE', filas: ['A', 'B', 'C'], sillasPorFila: 16 },
  preferencial: { prefijo: 'PRF', filas: ['D', 'E', 'F', 'G', 'H'], sillasPorFila: 20 },
  palco: { prefijo: 'PAL', palcos: 10, sillasPorPalco: 4 },
};

const dos = (n) => String(n).padStart(2, '0');

/** Lista de ids de silla de una localidad numerada, p. ej. PRE-A-01, PAL-03-2. */
export function sillasDeZona(zona) {
  if (zona === 'palco') {
    const { prefijo, palcos, sillasPorPalco } = PLANO.palco;
    return Array.from({ length: palcos * sillasPorPalco }, (_, i) =>
      `${prefijo}-${dos(Math.floor(i / sillasPorPalco) + 1)}-${(i % sillasPorPalco) + 1}`);
  }
  const plano = PLANO[zona];
  if (!plano) return [];
  return plano.filas.flatMap((fila) =>
    Array.from({ length: plano.sillasPorFila }, (_, i) => `${plano.prefijo}-${fila}-${dos(i + 1)}`));
}

const SILLAS_POR_ZONA = Object.fromEntries(ZONAS.filter((z) => z.numerada).map((z) => [z.id, new Set(sillasDeZona(z.id))]));
const TOTAL_NUMERADAS = Object.values(SILLAS_POR_ZONA).reduce((s, set) => s + set.size, 0);

export const zona = (id) => ZONAS.find((z) => z.id === id) ?? null;

export function capacidadZona(idZona, aforo) {
  return SILLAS_POR_ZONA[idZona]?.size ?? Math.max(0, aforo - TOTAL_NUMERADAS);
}

export function precioZona(precioBase, idZona) {
  const z = zona(idZona);
  return z ? Math.round((precioBase * z.factor) / 1000) * 1000 : null;
}

/** Sillas que tiene cada palco: el palco se vende completo. */
export const SILLAS_POR_PALCO = PLANO.palco.sillasPorPalco;

/** «PAL-03-2» → «03»; null si no es silla de palco. */
export function palcoDeSilla(silla) {
  const m = /^PAL-(\d{2})-\d$/.exec(String(silla));
  return m ? m[1] : null;
}

export function zonaDeSilla(silla) {
  for (const [id, set] of Object.entries(SILLAS_POR_ZONA)) if (set.has(silla)) return id;
  return null;
}

/** Nombre legible: «Premium fila A, silla 01» / «Palco 03, silla 2». */
export function nombreSilla(silla) {
  const [prefijo, a, b] = String(silla).split('-');
  if (prefijo === 'PAL') return `Palco ${a}, silla ${b}`;
  if (prefijo === 'PRE') return `Premium fila ${a}, silla ${b}`;
  if (prefijo === 'PRF') return `Preferencial fila ${a}, silla ${b}`;
  return silla;
}
