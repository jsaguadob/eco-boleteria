// Elige el almacén según el entorno. Se crea una sola vez por proceso
// (en Netlify, una vez por instancia "caliente" de la función).
import { configuracion } from '../config.mjs';
import { crearAlmacenMemoria } from './almacenMemoria.mjs';
import { crearAlmacenPostgres } from './almacenPostgres.mjs';

let instancia;

export function almacen() {
  if (!instancia) {
    const { urlBaseDatos } = configuracion();
    instancia = urlBaseDatos ? crearAlmacenPostgres(urlBaseDatos) : crearAlmacenMemoria();
  }
  return instancia;
}
