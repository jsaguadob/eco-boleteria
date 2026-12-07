// Elige el repositorio según el entorno. Se crea una sola vez por proceso
// (en Netlify, una vez por instancia "caliente" de la función).
import { configuracion } from '../config.mjs';
import { crearRepositorioMemoria } from './repositorioMemoria.mjs';
import { crearRepositorioPostgres } from './repositorioPostgres.mjs';

let instancia;

export function repositorio() {
  if (!instancia) {
    const { urlBaseDatos } = configuracion();
    instancia = urlBaseDatos ? crearRepositorioPostgres(urlBaseDatos) : crearRepositorioMemoria();
  }
  return instancia;
}
