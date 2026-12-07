// Utilidades de presentación (moneda, fechas, escape de HTML, PRNG determinista).
const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const fechaLarga = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
const hora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
const fechaCorta = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });

export const pesos = (n) => moneda.format(n);
export const fecha = (iso) => {
  const texto = fechaLarga.format(new Date(iso));
  return texto.charAt(0).toUpperCase() + texto.slice(1); // «Sábado, 20 de febrero de 2027»
};
export const horaDe = (iso) => hora.format(new Date(iso));
export const fechaBreve = (iso) => fechaCorta.format(new Date(iso));

export const METODOS = { debito: 'Tarjeta débito', credito: 'Tarjeta de crédito', punto_fisico: 'Punto de venta físico' };

export function escapar(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Semilla numérica estable a partir de un texto (FNV-1a). */
export function semilla(texto) {
  let h = 0x811c9dc5;
  for (const c of String(texto)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Generador pseudoaleatorio determinista (mulberry32): mismo texto, misma secuencia. */
export function aleatorio(texto) {
  let a = semilla(texto);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
