/**
 * La pagina de App 1 dentro de la app unificada.
 *
 * Sirve la pagina armada de App 1 (app1-web/dist, ver build_app1.mjs) y pasa /api/* al backend de App 1. La
 * pagina armada llama a su backend en su mismo origen (API_BASE_URL = ""), asi que no depende de los origenes
 * que permite el backend de App 1 ni de su puerto. Solo escucha en 127.0.0.1.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.gif': 'image/gif',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.map': 'application/json', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

function proxy(req, res, backend) {
  const target = new URL(req.url, backend);
  const headers = { ...req.headers, host: target.host };
  delete headers.origin; // el backend recibe el pedido como de su propio origen
  delete headers.referer;
  const up = http.request(target, { method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode || 502, r.headers);
    r.pipe(res);
  });
  up.setTimeout(30 * 60000); // corridas largas del backtesting global
  up.on('timeout', () => up.destroy(new Error('timeout')));
  up.on('error', (e) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: false, error: `El backend de App 1 no responde (${e.message})` }));
    } else {
      res.destroy();
    }
  });
  req.pipe(up);
}

function serveFile(req, res, dist) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const root = path.resolve(dist);
  let file = path.resolve(root, `.${pathname}`);
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  // Sin archivo: la pagina (los modos de App 1 van en la consulta: ?probador=1, ?grafico=2)
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('La pagina de App 1 no esta armada todavia.');
    return;
  }
  const ext = path.extname(file).toLowerCase();
  const isIndex = path.basename(file) === 'index.html';
  res.writeHead(200, {
    'content-type': TYPES[ext] || 'application/octet-stream',
    // los archivos de /assets llevan su huella en el nombre; la pagina se pide siempre
    'cache-control': isIndex ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/** Arranca el servidor de la pagina. Devuelve una promesa con el servidor, o falla si el puerto esta ocupado. */
function startApp1Web({ port, dist, backend }) {
  const server = http.createServer((req, res) => {
    // Solo pedidos a esta direccion (contra paginas ajenas que apunten a 127.0.0.1)
    const host = (req.headers.host || '').toLowerCase();
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(403).end();
      return;
    }
    if (req.url.startsWith('/api/') || req.url === '/api') proxy(req, res, backend);
    else serveFile(req, res, dist);
  });
  server.keepAliveTimeout = 65000;
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

module.exports = { startApp1Web };
