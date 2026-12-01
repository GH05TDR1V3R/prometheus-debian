// PROMETHEUS settings. Edit prometheus.config.json in the project folder,
// or ~/.config/prometheus/prometheus.config.json (your home directory).
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TOOLS_DIR = path.join(ROOT, 'tools');
export const LOGS_DIR = path.join(ROOT, 'logs');
export const isWin = process.platform === 'win32';

export const USER_CONFIG_DIR = path.join(os.homedir(), '.config', 'prometheus');
const PROJECT_CONFIG_FILE = path.join(ROOT, 'prometheus.config.json');
const USER_CONFIG_FILE = path.join(USER_CONFIG_DIR, 'prometheus.config.json');

// Generic defaults. 0, 0 stands for (your latitude) and (your longitude).
// Set real values in prometheus.config.json; do not commit personal coordinates.
const DEFAULTS = {
  port: 8888,
  radar: { lat: 0, lon: 0, radiusNm: 250 },
};

function resolveConfigFile() {
  if (fs.existsSync(PROJECT_CONFIG_FILE)) return PROJECT_CONFIG_FILE;
  if (fs.existsSync(USER_CONFIG_FILE)) return USER_CONFIG_FILE;
  return null;
}

function load() {
  const file = resolveConfigFile();
  if (!file) return DEFAULTS;
  try {
    const user = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { ...DEFAULTS, ...user, radar: { ...DEFAULTS.radar, ...(user.radar || {}) } };
  } catch {
    return DEFAULTS;
  }
}

export const config = load();
fs.mkdirSync(TOOLS_DIR, { recursive: true });
fs.mkdirSync(LOGS_DIR, { recursive: true });
