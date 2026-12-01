// Proxy local para fuentes web externas (WorldCam...). Esas webs prohíben mostrarse
// dentro de otra página (X-Frame-Options / CSP frame-ancestors). Se sirven desde
// http://localhost:<puerto> quitando esas cabeceras para poder verlas en el panel.
import http from 'http';
import https from 'https';
import tls from 'tls';

export const WEB_SOURCES = [
  { id: 'worldcam', name: 'WorldCam', target: 'https://worldcam.io', port: 8891, path: '/app' },
];

const DROP = ['x-frame-options', 'content-security-policy', 'content-security-policy-report-only',
  'strict-transport-security', 'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy'];

function startWebProxy(src) {
  const target = new URL(src.target);
  const local = `http://localhost:${src.port}`;

  const server = http.createServer((req, res) => {
    const headers = { ...req.headers, host: target.host };
    for (const h of ['origin', 'referer']) {
      if (headers[h]) headers[h] = headers[h].replace(/^https?:\/\/(localhost|127\.0\.0\.1):\d+/, target.origin);
    }
    const up = https.request({ host: target.hostname, port: 443, method: req.method, path: req.url, headers, servername: target.hostname }, (r) => {
      const out = { ...r.headers };
      for (const h of DROP) delete out[h];
      if (out.location) out.location = out.location.replace(target.origin, local);
      if (out['set-cookie']) {
        out['set-cookie'] = out['set-cookie'].map((c) => c.replace(/;\s*Domain=[^;]*/i, '').replace(/;\s*SameSite=None/i, '; SameSite=Lax'));
      }
      res.writeHead(r.statusCode, out);
      r.pipe(res);
    });
    up.on('error', (err) => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`${src.name} is not available: ${err.message}`);
    });
    req.pipe(up);
  });

  // WebSockets (si la web los usa)
  server.on('upgrade', (req, socket, head) => {
    const up = tls.connect(443, target.hostname, { servername: target.hostname }, () => {
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        let [k, v] = [req.rawHeaders[i], req.rawHeaders[i + 1]];
        if (/^host$/i.test(k)) v = target.host;
        if (/^origin$/i.test(k)) v = target.origin;
        lines.push(`${k}: ${v}`);
      }
      up.write(lines.join('\r\n') + '\r\n\r\n');
      if (head?.length) up.write(head);
      up.pipe(socket).pipe(up);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
  });

  server.on('error', (err) => console.error(`[WEB] ${src.name} :${src.port}: ${err.message}`));
  server.listen(src.port, '127.0.0.1', () => console.log(`✔ ${src.name} (proxy):          ${local}${src.path}`));
}

export function startWebProxies() {
  WEB_SOURCES.forEach(startWebProxy);
}
