// Códigos de boleta con dígito de control (Luhn mod 32).
// Formato: CV-XXXX-XXXX-C. El alfabeto evita 0/O y 1/I para que el operario
// pueda dictarlos por teléfono sin confusiones. Las pruebas Java recalculan el
// dígito con una implementación independiente (contrato entre lenguajes).
import { randomInt } from 'node:crypto';

export const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const N = ALFABETO.length; // 32

export function digitoControl(cuerpo) {
  let factor = 2;
  let suma = 0;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    const valor = ALFABETO.indexOf(cuerpo[i]);
    if (valor < 0) throw new Error(`Carácter inválido en código: ${cuerpo[i]}`);
    let sumando = factor * valor;
    factor = factor === 2 ? 1 : 2;
    sumando = Math.floor(sumando / N) + (sumando % N);
    suma += sumando;
  }
  return ALFABETO[(N - (suma % N)) % N];
}

export function generarCodigo() {
  let cuerpo = '';
  for (let i = 0; i < 8; i++) cuerpo += ALFABETO[randomInt(N)];
  return `CV-${cuerpo.slice(0, 4)}-${cuerpo.slice(4)}-${digitoControl(cuerpo)}`;
}

export function codigoValido(codigo) {
  const m = /^CV-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z])$/.exec(String(codigo));
  return Boolean(m) && digitoControl(m[1] + m[2]) === m[3];
}

export function generarCodigos(cantidad) {
  const codigos = new Set();
  while (codigos.size < cantidad) codigos.add(generarCodigo());
  return [...codigos];
}
