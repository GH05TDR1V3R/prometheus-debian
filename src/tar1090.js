// Servidor del radar tar1090. Sin receptor ADS-B propio, tar1090 no encuentra
// data/receiver.json y se recarga cada 10 s; aquí se le da un receptor "virtual"
// alimentado con datos públicos (airplanes.live, con adsb.lol de respaldo).
import express from 'express';
import path from 'path';
import { config } from './config.js';

const FEEDS = [
  (lat, lon, nm) => `https://api.airplanes.live/v2/point/${lat}/${lon}/${nm}`,
  (lat, lon, nm) => `https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/${nm}`,
];
const CACHE_MS = 2000;
let cache = { at: 0, body: null };
let pending = null;

async function fetchAircraft() {
  const { lat, lon, radiusNm } = config.radar;
  for (const url of FEEDS) {
    try {
      const res = await fetch(url(lat, lon, Math.min(radiusNm, 250)), {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'PROMETHEUS-tar1090' },
      });
      if (!res.ok) continue;
      const data = await res.json();
      const now = data.now || Date.now();
      return { now: now > 1e11 ? now / 1000 : now, messages: 0, aircraft: data.ac || [] };
    } catch {}
  }
  return null;
}

export function startTar1090(htmlDir, port) {
  const app = express();

  app.get('/data/receiver.json', (req, res) => {
    res.json({ version: 'PROMETHEUS (public data)', refresh: 2000, history: 0, lat: config.radar.lat, lon: config.radar.lon });
  });

  app.get('/data/aircraft.json', async (req, res) => {
    if (Date.now() - cache.at > CACHE_MS) {
      pending ??= fetchAircraft().finally(() => { pending = null; });
      const body = await pending;
      if (body) cache = { at: Date.now(), body };
    }
    if (!cache.body) return res.status(503).json({ error: 'No aircraft data (offline?)' });
    res.set('Cache-Control', 'no-store').json(cache.body);
  });

  // Sin servidor de históricos: respuestas vacías para que tar1090 no espere.
  app.get('/chunks/chunks.json', (req, res) => res.status(404).end());

  app.use(express.static(htmlDir, { maxAge: '1h' }));

  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });
}
