// Servidor falso para las pruebas: responde como la suite (/api/suite/status), App 1 o el bot (/api/status).
// Uso: node fake_server.cjs <puerto> [suite|app1|bot] [segundos antes de escuchar]
const http = require('http');
const port = parseInt(process.argv[2], 10);
const kind = process.argv[3] || 'app1';
const delay = parseFloat(process.argv[4] || '0') * 1000;
const server = http.createServer((req, res) => {
  const body = { kind, url: req.url, method: req.method, origin: req.headers.origin || null, host: req.headers.host };
  if (kind === 'suite' && req.url === '/api/suite/status') Object.assign(body, { success: true });
  if (req.url === '/api/status') body.status = kind === 'bot' ? 'online' : 'ok';
  // El bot falso: posiciones y ordenes de FAKE_BOT (JSON { positions, orders }), para las confirmaciones
  if (kind === 'bot' && req.url.startsWith('/api/positions')) {
    const fb = JSON.parse(process.env.FAKE_BOT || '{}');
    Object.assign(body, { success: true, positions: fb.positions || [], account: { name: 'Demo de prueba' } });
  }
  if (kind === 'bot' && req.url.startsWith('/api/orders/open')) {
    const fb = JSON.parse(process.env.FAKE_BOT || '{}');
    Object.assign(body, { success: true, orders: fb.orders || [] });
  }
  if (req.url === '/api/crash') { res.end('{}'); process.exit(3); }
  let data = '';
  req.on('data', (c) => { data += c; });
  req.on('end', () => {
    body.body = data;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  });
});
setTimeout(() => server.listen(port, '127.0.0.1'), delay);
