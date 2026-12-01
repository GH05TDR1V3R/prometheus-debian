import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { manager, SERVICES } from './manager.js';
import { startFrameProxies } from './frame-proxy.js';
import { startWebProxies } from './web-proxy.js';
import { runReaCommand, getReaCapabilities } from './rea-bridge.js';
import { getCameras, CAMERA_SOURCES } from './cameras.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || config.port;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Wrap async handlers and return errors as JSON.
const route = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    console.error(`[API] ${req.method} ${req.path}: ${err.message}`);
    res.status(500).json({ error: err.message });
  }
};

app.get('/api/version', (req, res) => res.json({ version: '2.1.0' }));
app.get('/api/services', route(() => manager.getStatus()));
app.post('/api/services/start-all', route(() => manager.startAll()));
app.post('/api/services/stop-all', route(() => manager.stopAll()));
app.post('/api/services/:id/start', route((req) => manager.start(req.params.id)));
app.post('/api/services/:id/stop', route((req) => manager.stop(req.params.id)));
app.get('/api/services/:id/logs', route((req) => ({ logs: manager.getLogs(req.params.id) })));

app.post('/api/rea/execute', route((req) => {
  const { command, args } = req.body || {};
  if (!command) throw new Error('A REA command is required.');
  return runReaCommand(command, Array.isArray(args) ? args : []);
}));
app.get('/api/rea/capabilities', route(() => getReaCapabilities()));

// Public traffic cameras (open 511 sources, no subscription).
app.get('/api/cameras', route(async () => {
  const { cams, errors } = await getCameras();
  return { count: cams.length, sources: CAMERA_SOURCES.map((s) => ({ id: s.id, label: s.label })), errors, cameras: cams };
}));

startFrameProxies(SERVICES.map((s) => s.port));
startWebProxies();

// Localhost only: the API can install and start programs on this machine.
const server = app.listen(PORT, '127.0.0.1', () => {
  console.log('\n============================================================');
  console.log('PROMETHEUS — Unified Intelligence & OSINT Command Center');
  console.log('============================================================');
  console.log(`Panel:  http://127.0.0.1:${PORT}`);
  console.log('Tools:  tools/     Logs:  logs/');
  console.log('Do not publish this port. The dashboard has no login.');
  console.log('============================================================\n');
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE'
    ? `[ERROR] Port ${PORT} is already in use. Is PROMETHEUS already running?`
    : `[ERROR] ${err.message}`);
  process.exit(1);
});

for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
  process.on(sig, () => { manager.shutdown(); process.exit(0); });
}
