// Install, start, and stop PROMETHEUS tools natively on Windows or Linux.
import { spawn, execFile } from 'child_process';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { TOOLS_DIR, LOGS_DIR, isWin } from './config.js';
import { startTar1090 } from './tar1090.js';
import { PROXY_OFFSET } from './frame-proxy.js';

const MAX_LOG_LINES = 300;
// OSIRIS and God's Eye View fire hundreds of requests at startup. The default
// four Node DNS threads get stuck and everything, including the map, times out.
const NODE_NET_ENV = { UV_THREADPOOL_SIZE: '64', NODE_OPTIONS: '--dns-result-order=ipv4first' };
// With a shell (needed on Windows for npm/npx .cmd) quote paths that contain spaces.
const q = (a) => (isWin && /[\s&()^]/.test(a) ? `"${a}"` : a);
const venvPython = (dir) => path.join(dir, 'venv', isWin ? 'Scripts' : 'bin', isWin ? 'python.exe' : 'python3');

export const SERVICES = [
  {
    id: 'gods-eye-view',
    name: "God's Eye View",
    tagline: '3D Earth & Situational Intelligence',
    icon: '🛰️',
    port: 4173,
    path: '/?embed=1',
    repo: 'bilawalsidhu/gods-eye-view',
    needs: ['node24'],
    setup: (dir) => [copyIfMissing(dir, '.env.example', '.env'), ['npm', 'install', '--no-audit', '--no-fund']],
    run: () => ({ cmd: 'npm', args: ['run', 'dev'], env: { ...NODE_NET_ENV, PORT: '4173', HOST: '127.0.0.1', GEV_EMBED_FRAME_ANCESTORS: '*' } }),
  },
  {
    id: 'osiris',
    name: 'OSIRIS Intelligence',
    tagline: 'Global Open-Source Threat & Event Grid',
    icon: '🌐',
    port: 3000,
    path: '/',
    repo: 'simplifaisoul/osiris',
    setup: (dir) => [copyIfMissing(dir, '.env.example', '.env.local'), patchOsirisMap(dir), ['npm', 'install', '--no-audit', '--no-fund'], ['npm', 'run', 'build']],
    // Production mode is much faster than "next dev".
    run: () => ({ cmd: 'npx', args: ['next', 'start', '-H', '127.0.0.1', '-p', '3000'], env: NODE_NET_ENV }),
  },
  {
    id: 'spiderfoot',
    name: 'SpiderFoot OSINT',
    tagline: 'Automated Target Footprinting & Graphs',
    icon: '🕷️',
    port: 5001,
    path: '/',
    repo: 'smicallef/spiderfoot',
    needs: ['python'],
    setup: (dir, env) => [
      writeRelaxedRequirements(dir),
      [env.python, ...env.pythonArgs, '-m', 'venv', 'venv'],
      [venvPython(dir), '-m', 'pip', 'install', '--upgrade', 'pip'],
      [venvPython(dir), '-m', 'pip', 'install', '-r', 'requirements-prometheus.txt'],
    ],
    run: (dir) => ({ cmd: venvPython(dir), args: ['sf.py', '-l', '127.0.0.1:5001'] }),
  },
  {
    id: 'tar1090',
    name: 'tar1090 Radar',
    tagline: 'Tactical ADS-B Air Radar Interface',
    icon: '📡',
    port: 8070,
    path: '/',
    repo: 'wiedehopf/tar1090',
    // Aircraft database (tar1090-db) goes in html/db2, where tar1090 looks for it.
    setup: (dir) => [async (m, s) => {
      const dbDir = path.join(TOOLS_DIR, 'tar1090-db');
      await m.fetchRepo(s, 'wiedehopf/tar1090-db', dbDir);
      fs.cpSync(path.join(dbDir, 'db'), path.join(dir, 'html', 'db2'), { recursive: true });
    }],
    internal: (dir) => startTar1090(path.join(dir, 'html'), 8070),
  },
];

// ---------- install helpers ----------

function copyIfMissing(dir, from, to) {
  return () => {
    const src = path.join(dir, from);
    const dst = path.join(dir, to);
    if (fs.existsSync(src) && !fs.existsSync(dst)) fs.copyFileSync(src, dst);
  };
}

// OSIRIS asks for the CARTO basemap through its own server, and CARTO may
// answer 403 from that hop. The browser can load the tiles directly.
function patchOsirisMap(dir) {
  return () => {
    const file = path.join(dir, 'src', 'components', 'OsirisMap.tsx');
    const code = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, code.replace("if (url.includes('cartocdn.com')) {", "if (false && url.includes('cartocdn.com')) {"));
  };
}

// Upstream SpiderFoot pins old lxml/cryptography/pyOpenSSL versions that have
// no wheels for current Python on Windows and can also fail on recent Debian.
// Relax those three pins; leave the rest of requirements.txt unchanged.
function writeRelaxedRequirements(dir) {
  return () => {
    const relax = /^(lxml|cryptography|pyOpenSSL)\b.*$/i;
    const lines = fs.readFileSync(path.join(dir, 'requirements.txt'), 'utf8').split(/\r?\n/)
      .map((l) => (relax.test(l) ? l.match(/^[A-Za-z0-9_.-]+/)[0] : l));
    fs.writeFileSync(path.join(dir, 'requirements-prometheus.txt'), lines.join('\n'));
  };
}

function which(cmd, args = ['--version']) {
  return new Promise((resolve) => {
    execFile(cmd, args, { shell: isWin, windowsHide: true, timeout: 15000 }, (err, stdout, stderr) =>
      resolve(err ? null : (stdout || stderr).trim()));
  });
}

async function detectEnv() {
  const env = {};
  // SpiderFoot works better with Python 3.11/3.12 than with newer versions.
  const pythonCandidates = isWin
    ? [['py', ['-3.12']], ['py', ['-3.11']], ['py', ['-3']], ['python', []]]
    : [['python3.12', []], ['python3.11', []], ['python3', []]];
  for (const [cmd, args] of pythonCandidates) {
    const v = await which(cmd, [...args, '--version']);
    if (v && /Python 3\./.test(v)) { env.python = cmd; env.pythonArgs = args; env.pythonVersion = v; break; }
  }
  env.nodeMajor = Number(process.versions.node.split('.')[0]);
  return env;
}

function pythonHint() {
  return isWin
    ? 'Python 3 is missing. Install it with:  winget install Python.Python.3.12  then restart PROMETHEUS.'
    : 'Python 3 is missing. Install it with:  sudo apt install python3 python3-venv python3-pip  then restart PROMETHEUS.';
}

function node24Hint(current) {
  return isWin
    ? `God's Eye View needs Node.js 24 (you have ${current}). Install it with:  winget install OpenJS.NodeJS.LTS`
    : `God's Eye View needs Node.js 24 (you have ${current}). Install Node.js 24 LTS from https://nodejs.org or via the NodeSource packages, then restart PROMETHEUS.`;
}

// ---------- manager ----------

class ServiceManager {
  constructor() {
    this.state = new Map(SERVICES.map((s) => [s.id, { phase: 'idle', message: '' }]));
    this.procs = new Map();
    this.internal = new Map();
  }

  dir(s) { return path.join(TOOLS_DIR, s.id); }
  logPath(s) { return path.join(LOGS_DIR, `${s.id}.log`); }
  installed(s) { return fs.existsSync(path.join(this.dir(s), '.prometheus-installed')); }

  log(s, text) {
    fs.appendFileSync(this.logPath(s), text.endsWith('\n') ? text : text + '\n');
  }

  setPhase(s, phase, message = '') {
    this.state.set(s.id, { phase, message });
    if (message) this.log(s, `[PROMETHEUS] ${message}`);
  }

  // Run a command to completion, appending output to the service log.
  exec(s, cmd, args, opts = {}) {
    this.log(s, `> ${cmd} ${args.join(' ')}`);
    return new Promise((resolve, reject) => {
      const out = fs.openSync(this.logPath(s), 'a');
      const p = spawn(q(cmd), args.map(q), { cwd: opts.cwd || this.dir(s), shell: isWin, windowsHide: true, stdio: ['ignore', out, out] });
      fs.closeSync(out);
      p.on('error', reject);
      p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`"${cmd} ${args[0] ?? ''}" exited with code ${code}`))));
    });
  }

  // Clone a GitHub repo, or fall back to a ZIP + tar extract (Windows 10+ and Linux).
  async fetchRepo(s, repo, dir) {
    const done = path.join(dir, '.prometheus-downloaded');
    if (fs.existsSync(done)) return;
    fs.rmSync(dir, { recursive: true, force: true }); // previous incomplete download
    this.setPhase(s, 'installing', `Downloading ${repo}...`);
    if (await which('git')) {
      try {
        await this.exec(s, 'git', ['clone', '--depth', '1', `https://github.com/${repo}.git`, dir], { cwd: TOOLS_DIR });
        fs.writeFileSync(done, repo);
        return;
      } catch (err) {
        this.log(s, `[PROMETHEUS] git failed (${err.message}); downloading as a ZIP.`);
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
    const res = await fetch(`https://github.com/${repo}/archive/HEAD.zip`);
    if (!res.ok) throw new Error(`Could not download ${repo} (HTTP ${res.status})`);
    const name = path.basename(dir);
    const zip = path.join(TOOLS_DIR, `${name}.zip`);
    const tmp = path.join(TOOLS_DIR, `_${name}`);
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp);
    await this.exec(s, 'tar', ['-xf', zip, '-C', tmp], { cwd: TOOLS_DIR });
    const [inner] = fs.readdirSync(tmp);
    fs.renameSync(path.join(tmp, inner), dir);
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(zip, { force: true });
    fs.writeFileSync(done, repo);
  }

  async install(s) {
    const env = await detectEnv();
    if (s.needs?.includes('python') && !env.python) {
      throw new Error(pythonHint());
    }
    if (s.needs?.includes('node24') && env.nodeMajor < 24) {
      throw new Error(node24Hint(process.versions.node));
    }
    await this.fetchRepo(s, s.repo, this.dir(s));
    const steps = s.setup(this.dir(s), env);
    for (const [i, step] of steps.entries()) {
      this.setPhase(s, 'installing', `Installing (${i + 1}/${steps.length})... the first time can take several minutes.`);
      if (typeof step === 'function') await step(this, s);
      else await this.exec(s, step[0], step.slice(1));
    }
    fs.writeFileSync(path.join(this.dir(s), '.prometheus-installed'), new Date().toISOString());
  }

  checkHttp(port) {
    return new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${port}`, { timeout: 3000 }, (res) => { res.resume(); resolve(true); });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
    });
  }

  async getStatus() {
    return Promise.all(SERVICES.map(async (s) => {
      const healthy = await this.checkHttp(s.port);
      let { phase, message } = this.state.get(s.id);
      if (healthy && phase !== 'installing') { phase = 'running'; message = ''; }
      return {
        id: s.id, name: s.name, tagline: s.tagline, icon: s.icon, port: s.port,
        url: `http://127.0.0.1:${s.port}${s.path}`,
        frameUrl: `http://127.0.0.1:${s.port + PROXY_OFFSET}${s.path}`,
        installed: this.installed(s), healthy, phase, message,
      };
    }));
  }

  // Start in the background (install first if needed) and return immediately.
  async start(id) {
    const s = findService(id);
    const { phase } = this.state.get(id);
    if (phase === 'installing' || phase === 'starting') return { status: phase };
    // Mark the phase before any await so a second click cannot start another install.
    this.state.set(id, { phase: 'starting', message: '' });
    if (await this.checkHttp(s.port)) {
      this.state.set(id, { phase: 'running', message: '' });
      return { status: 'running' };
    }

    fs.writeFileSync(this.logPath(s), '');
    this.setPhase(s, this.installed(s) ? 'starting' : 'installing', this.installed(s) ? 'Starting...' : 'Preparing installation...');
    this.launch(s).catch((err) => this.setPhase(s, 'error', err.message));
    return { status: this.state.get(id).phase };
  }

  async launch(s) {
    if (!this.installed(s)) await this.install(s);
    this.setPhase(s, 'starting', 'Starting...');

    if (s.internal) {
      this.internal.set(s.id, await s.internal(this.dir(s)));
    } else {
      const { cmd, args, env } = s.run(this.dir(s));
      this.log(s, `> ${cmd} ${args.join(' ')}`);
      const out = fs.openSync(this.logPath(s), 'a');
      const p = spawn(q(cmd), args.map(q), {
        cwd: this.dir(s), shell: isWin, windowsHide: true, detached: !isWin,
        stdio: ['ignore', out, out], env: { ...process.env, ...env },
      });
      fs.closeSync(out);
      this.procs.set(s.id, p);
      p.on('exit', (code) => {
        this.procs.delete(s.id);
        if (this.state.get(s.id).phase !== 'idle') this.setPhase(s, 'error', `The process exited (code ${code}). Check the logs.`);
      });
    }

    // Wait up to 3 minutes for the service to answer.
    for (let i = 0; i < 90; i++) {
      if (await this.checkHttp(s.port)) { this.setPhase(s, 'running'); return; }
      if (this.state.get(s.id).phase === 'error') return;
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error('The service did not respond after 3 minutes. Check the logs.');
  }

  async stop(id) {
    const s = findService(id);
    this.state.set(id, { phase: 'idle', message: '' });
    const server = this.internal.get(id);
    if (server) { server.close(); this.internal.delete(id); }
    const p = this.procs.get(id);
    if (p) { await killTree(p.pid); this.procs.delete(id); }
    if (!s.internal) await killPort(s.port);
    return { status: 'stopped' };
  }

  async startAll() {
    const results = {};
    for (const s of SERVICES) results[s.id] = await this.start(s.id).catch((err) => ({ error: err.message }));
    return results;
  }

  async stopAll() {
    const results = {};
    for (const s of SERVICES) results[s.id] = await this.stop(s.id);
    return results;
  }

  getLogs(id) {
    try {
      return fs.readFileSync(this.logPath(findService(id)), 'utf8').split(/\r?\n/).filter(Boolean).slice(-MAX_LOG_LINES);
    } catch {
      return [];
    }
  }

  // Closing PROMETHEUS also stops the tools it started.
  shutdown() {
    for (const p of this.procs.values()) killTreeSync(p.pid);
  }
}

function findService(id) {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown service: ${id}`);
  return s;
}

function run(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { windowsHide: true, timeout: 15000 }, (err, stdout) => resolve(stdout || '')));
}

function killTree(pid) {
  if (isWin) return run('taskkill', ['/PID', String(pid), '/T', '/F']);
  try { process.kill(-pid, 'SIGTERM'); } catch {}
  return Promise.resolve();
}

function killTreeSync(pid) {
  try {
    if (isWin) spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else process.kill(-pid, 'SIGTERM');
  } catch {}
}

// If the service was started from another window, close whoever is listening on the port.
async function killPort(port) {
  if (isWin) {
    const out = await run('powershell', ['-NoProfile', '-Command',
      `(Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique`]);
    for (const pid of out.split(/\s+/).filter((x) => /^\d+$/.test(x) && x !== '0')) await killTree(pid);
  } else {
    await run('/bin/bash', ['-c', `fuser -k ${port}/tcp 2>/dev/null || true`]);
  }
}

export const manager = new ServiceManager();
