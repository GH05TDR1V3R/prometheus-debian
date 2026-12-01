// Proxy por puerto (servicio + 10000) que quita las cabeceras que impiden mostrar
// un servicio dentro del panel (X-Frame-Options y la regla frame-ancestors de la CSP).
// Mantiene rutas absolutas y WebSockets (recarga en vivo de Vite/Next).
import http from 'http';
import net from 'net';

export const PROXY_OFFSET = 10000;

function stripFraming(headers) {
  const out = { ...headers };
  delete out['x-frame-options'];
  for (const key of ['content-security-policy', 'content-security-policy-report-only']) {
    if (!out[key]) continue;
    const kept = String(out[key]).split(';').map((d) => d.trim()).filter((d) => d && !/^frame-ancestors\b/i.test(d));
    if (kept.length) out[key] = kept.join('; ');
    else delete out[key];
  }
  return out;
}

function startProxy(target) {
  const listenPort = target + PROXY_OFFSET;
  const server = http.createServer((req, res) => {
    const upstream = http.request(
      { host: '127.0.0.1', port: target, method: req.method, path: req.url, headers: { ...req.headers, host: `localhost:${target}` } },
      (up) => {
        res.writeHead(up.statusCode, stripFraming(up.headers));
        up.pipe(res);
      }
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Service on port ${target} is not available.`);
    });
    req.pipe(upstream);
  });

  server.on('upgrade', (req, socket, head) => {
    const up = net.connect(target, '127.0.0.1', () => {
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      up.write(lines.join('\r\n') + '\r\n\r\n');
      if (head?.length) up.write(head);
      up.pipe(socket).pipe(up);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
  });

  server.on('error', (err) => console.error(`[PROXY] :${listenPort} -> :${target}: ${err.message}`));
  server.listen(listenPort, '127.0.0.1');
}

export function startFrameProxies(ports) {
  ports.forEach(startProxy);
}
