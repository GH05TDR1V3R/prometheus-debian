// Agregador de cámaras públicas de tráfico (fuentes abiertas, sin suscripción).
// Cada fuente es un despliegue de la plataforma "Castle Rock" 511, que expone la
// lista de cámaras con nombre, carretera, coordenadas e imagen en vivo:
//   POST {base}/List/GetData/Cameras   -> lista completa (DataTables)
//   GET  {base}/map/Cctv/{id}          -> imagen JPEG en vivo de esa cámara
// El backend corre en el PC del usuario (internet normal, sin CORS).
// Para añadir más regiones, basta con sumar su base a CAMERA_SOURCES.

export const CAMERA_SOURCES = [
  { id: 'alberta', label: 'Alberta (CA)',  base: 'https://511.alberta.ca', platform: 'castlerock' },
  { id: 'florida', label: 'Florida (US)',  base: 'https://fl511.com',      platform: 'castlerock' },
  { id: 'idaho',   label: 'Idaho (US)',    base: 'https://511.idaho.gov',  platform: 'castlerock' },
  { id: 'georgia', label: 'Georgia (US)',  base: 'https://511ga.org',      platform: 'castlerock' },
  { id: 'nevada',  label: 'Nevada (US)',   base: 'https://nvroads.com',    platform: 'castlerock' },
];

const CACHE_MS = 60_000;
let cache = { at: 0, cams: [], errors: [] };

function parsePoint(wkt) {
  const m = /POINT\s*\(([-\d.]+)\s+([-\d.]+)\)/i.exec(wkt || '');
  return m ? { lng: Number(m[1]), lat: Number(m[2]) } : null;
}

const PAGE = 100;          // la plataforma devuelve como máx. 100 por petición
const MAX_PAGES = 60;      // tope de seguridad (6000 cámaras por fuente)

async function fetchPage(src, start) {
  const body = new URLSearchParams();
  body.set('draw', '1');
  body.set('start', String(start));
  body.set('length', String(PAGE));
  body.set('columns[0][data]', '0');
  body.set('order[0][column]', '0');
  body.set('order[0][dir]', 'asc');
  body.set('search[value]', '');
  const res = await fetch(`${src.base}/List/GetData/Cameras`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      'Accept': 'application/json',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchCastlerock(src) {
  const rows = [];
  let total = Infinity;
  for (let page = 0; page < MAX_PAGES && rows.length < total; page++) {
    const json = await fetchPage(src, page * PAGE);
    total = json.recordsTotal ?? rows.length;
    const batch = json.data || [];
    if (!batch.length) break;
    rows.push(...batch);
  }
  const cams = [];
  for (const row of rows) {
    if (row.blocked || row.visible === false) continue;
    const img = (row.images || []).find((i) => !i.disabled && !i.blocked) || (row.images || [])[0];
    if (!img || !img.imageUrl) continue;
    const pt = parsePoint(row.latLng?.geography?.wellKnownText);
    if (!pt) continue;
    cams.push({
      id: `${src.id}:${row.id}`,
      name: row.location || row.roadway || `Camera ${row.id}`,
      roadway: row.roadway || '',
      lat: pt.lat,
      lng: pt.lng,
      img: src.base + img.imageUrl,
      source: src.id,
      sourceLabel: src.label,
    });
  }
  return cams;
}

const ADAPTERS = { castlerock: fetchCastlerock };

export async function getCameras() {
  if (Date.now() - cache.at < CACHE_MS && cache.cams.length) return cache;
  const cams = [];
  const errors = [];
  await Promise.all(CAMERA_SOURCES.map(async (src) => {
    const adapter = ADAPTERS[src.platform];
    if (!adapter) { errors.push(`${src.id}: unknown platform`); return; }
    try {
      const list = await adapter(src);
      cams.push(...list);
    } catch (err) {
      errors.push(`${src.label}: ${err.message}`);
    }
  }));
  cache = { at: Date.now(), cams, errors };
  return cache;
}
