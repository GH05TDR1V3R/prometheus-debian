let currentServiceId = 'gods-eye-view';
let servicesData = [];
let currentLayout = 'tab'; // 'tab' | 'quad'
let requestError = null;

const $ = (id) => document.getElementById(id);

// POST to the API; throw an Error with the server message on failure.
async function apiPost(url) {
  const res = await fetch(url, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function fetchStatus() {
  try {
    const res = await fetch('/api/services');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    servicesData = await res.json();
    updateUI();
  } catch (err) {
    console.error('Error fetching status:', err);
  }
}

const DOT = { running: 'dot-online', installing: 'dot-busy', starting: 'dot-busy' };
const dotClass = (s) => `status-dot ${DOT[s.phase] || 'dot-offline'}`;

// Quad-View: load each iframe through the frame proxy when that service is online.
function updateQuad() {
  document.querySelectorAll('#quadView iframe[data-id]').forEach((frame) => {
    const s = servicesData.find((x) => x.id === frame.dataset.id);
    const want = s?.healthy ? s.frameUrl : 'about:blank';
    if (frame.dataset.src !== want) {
      frame.dataset.src = want;
      frame.src = want;
    }
  });
}

function updateUI() {
  const statusBar = $('statusBar');
  statusBar.innerHTML = '';
  servicesData.forEach((s) => {
    const chip = document.createElement('div');
    chip.className = 'status-chip';
    chip.innerHTML = `<span class="${dotClass(s)}"></span><span>${s.name.split(' ')[0]}: <strong>:${s.port}</strong></span>`;
    statusBar.appendChild(chip);
    const dot = $(`dot-${s.id}`);
    if (dot) dot.className = dotClass(s);
  });

  if (currentLayout === 'quad') updateQuad();

  const current = servicesData.find((s) => s.id === currentServiceId);
  if (!current) return;
  $('currentServiceName').textContent = `${current.icon} ${current.name} (:${current.port})`;

  const toggleBtn = $('btnToggleService');
  const startBtn = $('btnStartCurrent');
  const overlay = $('offlineOverlay');
  const iframe = $('mainIframe');
  const busy = current.phase === 'installing' || current.phase === 'starting';

  if (current.healthy) {
    toggleBtn.textContent = '⏹ Stop';
    toggleBtn.className = 'btn-tb btn-toggle-state online';
    overlay.classList.add('hidden');
    if (iframe.dataset.src !== current.frameUrl) {
      iframe.dataset.src = current.frameUrl;
      iframe.src = current.frameUrl;
    }
    return;
  }

  if (iframe.dataset.src !== 'about:blank') {
    iframe.dataset.src = 'about:blank';
    iframe.src = 'about:blank';
  }
  overlay.classList.remove('hidden');
  toggleBtn.className = 'btn-tb btn-toggle-state offline';
  toggleBtn.textContent = busy ? '⏳ Working...' : '▶ Start';
  startBtn.disabled = busy;

  if (busy) {
    $('offlineTitle').textContent = current.phase === 'installing' ? `Installing ${current.name}` : `Starting ${current.name}`;
    $('offlineDesc').textContent = current.message || 'Please wait...';
    startBtn.textContent = '⏳ In progress — you can watch the logs';
  } else if (current.phase === 'error' || requestError) {
    $('offlineTitle').textContent = `${current.name}: error`;
    $('offlineDesc').textContent = current.message || requestError;
    startBtn.textContent = '↻ Retry';
  } else {
    $('offlineTitle').textContent = `${current.name} stopped`;
    $('offlineDesc').textContent = current.installed
      ? `The service on port ${current.port} is not running.`
      : 'Not installed yet. PROMETHEUS will download and install it automatically (first time only).';
    startBtn.textContent = current.installed ? '▶ Start service' : '⬇ Install and start';
  }
}

function showView(view) {
  ['singleView', 'quadView', 'reaView', 'logsView', 'webView'].forEach((v) => $(v).classList.toggle('hidden', v !== view));
  if (view !== 'webView' && $('webIframe').src !== 'about:blank') $('webIframe').src = 'about:blank';
  if (view !== 'quadView') {
    // Release Quad-View iframes (the 3D globe is heavy on CPU/GPU).
    document.querySelectorAll('#quadView iframe[data-id]').forEach((f) => { f.dataset.src = 'about:blank'; f.src = 'about:blank'; });
  }
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const custom = btn.getAttribute('data-custom');
    if (custom === 'rea') return showView('reaView');
    if (custom === 'logs') { showView('logsView'); return fetchLogs(); }
    if (custom === 'web') return openWeb(btn.dataset.url, btn.dataset.name, btn.dataset.external);
    currentServiceId = btn.getAttribute('data-id');
    requestError = null;
    $('logServiceSelect').value = currentServiceId;
    showView(currentLayout === 'quad' ? 'quadView' : 'singleView');
    updateUI();
  });
});

// External web sources (WorldCam...): loaded directly, nothing to install.
let currentWebUrl = null;
let currentWebExternal = null;
function openWeb(url, name, external) {
  currentWebUrl = url;
  currentWebExternal = external || url;
  $('webServiceName').textContent = name || url;
  showView('webView');
  if ($('webIframe').src !== url) $('webIframe').src = url;
}
$('btnWebExternal').addEventListener('click', () => { if (currentWebExternal) window.open(currentWebExternal, '_blank'); });
$('btnWebReload').addEventListener('click', () => { if (currentWebUrl) $('webIframe').src = currentWebUrl; });

function setLayout(layout) {
  currentLayout = layout;
  $('btnTabMode').classList.toggle('active', layout === 'tab');
  $('btnQuadMode').classList.toggle('active', layout === 'quad');
  showView(layout === 'quad' ? 'quadView' : 'singleView');
  if (layout === 'quad') updateQuad();
}
$('btnTabMode').addEventListener('click', () => setLayout('tab'));
$('btnQuadMode').addEventListener('click', () => setLayout('quad'));

$('btnStartAll').addEventListener('click', async () => {
  $('btnStartAll').textContent = 'Starting...';
  try { await apiPost('/api/services/start-all'); } catch (err) { requestError = err.message; }
  $('btnStartAll').textContent = '▶ Start all';
  fetchStatus();
});

$('btnStopAll').addEventListener('click', async () => {
  $('btnStopAll').textContent = 'Stopping...';
  await apiPost('/api/services/stop-all').catch(() => {});
  $('btnStopAll').textContent = '⏹ Stop all';
  fetchStatus();
});

async function startCurrent() {
  requestError = null;
  try { await apiPost(`/api/services/${currentServiceId}/start`); } catch (err) { requestError = err.message; }
  fetchStatus();
}

$('btnStartCurrent').addEventListener('click', startCurrent);

$('btnToggleService').addEventListener('click', async () => {
  const current = servicesData.find((s) => s.id === currentServiceId);
  if (!current) return;
  if (current.healthy) {
    $('btnToggleService').textContent = 'Stopping...';
    await apiPost(`/api/services/${current.id}/stop`).catch(() => {});
    fetchStatus();
  } else if (current.phase !== 'installing' && current.phase !== 'starting') {
    startCurrent();
  }
});

$('btnOpenExternal').addEventListener('click', () => {
  const current = servicesData.find((s) => s.id === currentServiceId);
  if (current) window.open(current.url, '_blank');
});

$('btnReloadFrame').addEventListener('click', () => {
  const iframe = $('mainIframe');
  if (iframe.dataset.src && iframe.dataset.src !== 'about:blank') iframe.src = iframe.dataset.src;
});

$('btnRunRea').addEventListener('click', async () => {
  const target = $('reaPathInput').value.trim();
  const action = $('reaActionSelect').value;
  const output = $('reaOutput');
  output.textContent = `[PROMETHEUS - REA ENGINE]\nRunning: rea ${action} ${target}\nPlease wait...\n`;
  try {
    const res = await fetch('/api/rea/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: action, args: target && action !== 'capabilities' ? [target] : [] }),
    });
    const data = await res.json();
    output.textContent = data.output || data.error || 'No output.';
  } catch (err) {
    output.textContent = `Error calling REA: ${err.message}`;
  }
});

$('btnClearRea').addEventListener('click', () => {
  $('reaOutput').textContent = 'Ready for a new analysis.';
});

async function fetchLogs() {
  try {
    const res = await fetch(`/api/services/${$('logServiceSelect').value}/logs`);
    const data = await res.json();
    const el = $('logsOutput');
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
    el.textContent = data.logs?.length ? data.logs.join('\n') : '(No logs for this service yet)';
    if (atBottom) el.scrollTop = el.scrollHeight;
  } catch {}
}
$('logServiceSelect').addEventListener('change', fetchLogs);

fetchStatus();
setInterval(() => {
  fetchStatus();
  if (!$('logsView').classList.contains('hidden')) fetchLogs();
}, 2000);
