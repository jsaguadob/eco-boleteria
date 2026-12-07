// Servidor de desarrollo: sirve public/ y la misma API que corre en Netlify.
//   npm run dev                      -> http://localhost:8888 (memoria si no hay DATABASE_URL)
//   DATABASE_URL=postgres://... npm run dev  -> usa PostgreSQL
// Las pruebas Java lo arrancan solas si no se les pasa -DbaseUrl.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.ECO_LOCAL ??= '1';
const { atender } = await import('../backend/api/router.mjs');

const RAIZ = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const PUERTO = Number(process.env.PORT) || 8888;
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

async function servirEstatico(ruta, res) {
  const relativa = normalize(decodeURIComponent(ruta === '/' ? '/index.html' : ruta)).replace(/^([/\\])+/, '');
  const archivo = resolve(join(RAIZ, relativa));
  if (archivo !== RAIZ && !archivo.startsWith(RAIZ + sep)) return false; // evita ../
  try {
    if (!(await stat(archivo)).isFile()) return false;
    res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(await readFile(archivo));
    return true;
  } catch {
    return false;
  }
}

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) {
    const trozos = [];
    for await (const t of req) trozos.push(t);
    const cuerpo = trozos.length ? Buffer.concat(trozos) : undefined;
    const respuesta = await atender(new Request(url, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : cuerpo,
    }));
    res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
    res.end(Buffer.from(await respuesta.arrayBuffer()));
    return;
  }
  if (!(await servirEstatico(url.pathname, res))) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
});

servidor.listen(PUERTO, () => {
  const almacenamiento = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL ? 'PostgreSQL' : 'memoria';
  console.log(`Eco en http://localhost:${PUERTO} (datos: ${almacenamiento})`);
});
