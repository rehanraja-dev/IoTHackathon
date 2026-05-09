/* ============================================================
   Smart Climate Guardian — Dashboard Logic
   Gauges · Live Chart · Occupancy · Comfort Score · Socket.IO
   ============================================================ */

// ── DOM Refs ───────────────────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const temperatureValue = $('temperatureValue');
const humidityValue    = $('humidityValue');
const deviceStatus     = $('deviceStatus');
const statusDot        = $('statusDot');
const deviceStatusText = $('deviceStatusText');
const lastUpdated      = $('lastUpdated');
const historyTable     = $('historyTable');
const lcdForm          = $('lcdForm');
const lcdMessage       = $('lcdMessage');
const logoutBtn        = $('logoutBtn');
const refreshBtn       = $('refreshBtn');
const currentUser      = $('currentUser');
const thresholdForm    = $('thresholdForm');
const thresholdMessage = $('thresholdMessage');
const alertsList       = $('alertsList');
const trainBtn         = $('trainBtn');
const predictionMessage = $('predictionMessage');
const predictionsList  = $('predictionsList');
const occIcon          = $('occIcon');
const occLabel         = $('occLabel');
const occSince         = $('occSince');
const comfortScore     = $('comfortScore');
const comfortLabel     = $('comfortLabel');
const socketBadge      = $('socketBadge');
const socketLabel      = $('socketLabel');

// ── Chart Setup ────────────────────────────────────────────────────────────
const CHART_MAX = 20;
const CHART_OCC_MAX = 15;

// Semi-circle gauge helper
function createGauge(canvasId, color, label) {
  const ctx = document.getElementById(canvasId).getContext('2d');
  return new Chart(ctx, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [0, 100],
        backgroundColor: [color, 'rgba(255,255,255,0.05)'],
        borderWidth: 0,
        borderRadius: 6,
      }]
    },
    options: {
      circumference: 180,
      rotation: -90,
      cutout: '72%',
      animation: { duration: 600, easing: 'easeInOutQuart' },
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      responsive: false,
    }
  });
}

const tempGaugeChart   = createGauge('tempGauge',   'rgba(34,211,238,0.9)',  'Temperature');
const humidGaugeChart  = createGauge('humidGauge',  'rgba(167,139,250,0.9)','Humidity');
const comfortGaugeChart = createGauge('comfortGauge','rgba(52,211,153,0.9)','Comfort');

// Live line chart
const liveCtx = document.getElementById('liveChart').getContext('2d');
const liveChart = new Chart(liveCtx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      {
        label: 'Temperature °C',
        data: [],
        borderColor: 'rgba(34,211,238,0.9)',
        backgroundColor: 'rgba(34,211,238,0.07)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: 'rgba(34,211,238,0.9)',
        fill: true,
        tension: 0.4,
        yAxisID: 'y',
      },
      {
        label: 'Humidity %',
        data: [],
        borderColor: 'rgba(167,139,250,0.9)',
        backgroundColor: 'rgba(167,139,250,0.07)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: 'rgba(167,139,250,0.9)',
        fill: true,
        tension: 0.4,
        yAxisID: 'y1',
      }
    ]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 },
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: {
        grid: { color: 'rgba(255,255,255,0.04)' },
        ticks: { color: '#475569', font: { size: 10 }, maxTicksLimit: 8 }
      },
      y: {
        position: 'left',
        grid: { color: 'rgba(255,255,255,0.04)' },
        ticks: { color: '#22d3ee', font: { size: 10 } },
        title: { display: true, text: '°C', color: '#22d3ee', font: { size: 10 } }
      },
      y1: {
        position: 'right',
        grid: { drawOnChartArea: false },
        ticks: { color: '#a78bfa', font: { size: 10 } },
        title: { display: true, text: '%', color: '#a78bfa', font: { size: 10 } }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(8,12,20,0.9)',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        titleColor: '#94a3b8',
        bodyColor: '#f1f5f9',
        padding: 10,
      }
    }
  }
});

// Occupancy bar chart
const occCtx = document.getElementById('occChart').getContext('2d');
const occChart = new Chart(occCtx, {
  type: 'bar',
  data: {
    labels: [],
    datasets: [{
      label: 'Occupied',
      data: [],
      backgroundColor: ctx => {
        const v = ctx.dataset.data[ctx.dataIndex];
        return v ? 'rgba(52,211,153,0.7)' : 'rgba(71,85,105,0.3)';
      },
      borderRadius: 4,
      borderWidth: 0,
    }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 300 },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#475569', font: { size: 9 }, maxTicksLimit: 8 }
      },
      y: {
        grid: { color: 'rgba(255,255,255,0.04)' },
        ticks: {
          color: '#475569', font: { size: 9 },
          callback: v => v === 1 ? 'Yes' : v === 0 ? 'No' : '',
          stepSize: 1, max: 1
        }
      }
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: ctx => ctx.raw === 1 ? 'Occupied' : 'Clear'
        },
        backgroundColor: 'rgba(8,12,20,0.9)',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        titleColor: '#94a3b8',
        bodyColor: '#f1f5f9',
      }
    }
  }
});

// ── Comfort Score ───────────────────────────────────────────────────────────
function computeComfortScore(temp, humidity, occupied) {
  if (isNaN(temp) || isNaN(humidity)) return null;
  const tempScore  = Math.max(0, 100 - Math.abs(temp - 22) * 5);
  const humidScore = Math.max(0, 100 - Math.abs(humidity - 50) * 2);
  const base = tempScore * 0.5 + humidScore * 0.5;
  // Penalty when occupied but uncomfortable, bonus when clear
  return Math.round(occupied ? base : base * 0.75);
}

function comfortDescription(score) {
  if (score === null) return 'Calculating…';
  if (score >= 85) return '🌟 Excellent';
  if (score >= 70) return '✅ Comfortable';
  if (score >= 50) return '⚠️ Moderate';
  return '🔴 Uncomfortable';
}

function updateComfortGaugeColor(score) {
  if (score === null) return;
  let color;
  if (score >= 70) color = 'rgba(52,211,153,0.9)';
  else if (score >= 50) color = 'rgba(251,191,36,0.9)';
  else color = 'rgba(248,113,113,0.9)';
  comfortGaugeChart.data.datasets[0].backgroundColor[0] = color;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function formatTime(value) {
  if (!value) return '--';
  const d = new Date(value);
  return isNaN(d.getTime()) ? value : d.toLocaleTimeString();
}

function formatDateTime(value) {
  if (!value) return '--';
  const d = new Date(value);
  return isNaN(d.getTime()) ? value : d.toLocaleString();
}

// ── Gauge Updates ────────────────────────────────────────────────────────────
function updateTempGauge(val) {
  // Temp range: 0–50°C mapped to 0–100
  const pct = Math.min(100, Math.max(0, (val / 50) * 100));
  tempGaugeChart.data.datasets[0].data = [pct, 100 - pct];
  tempGaugeChart.update('none');
  temperatureValue.textContent = val;
}

function updateHumidGauge(val) {
  // Humidity 0–100%
  humidGaugeChart.data.datasets[0].data = [val, 100 - val];
  humidGaugeChart.update('none');
  humidityValue.textContent = val;
}

function updateComfort(temp, humidity, occupied) {
  const score = computeComfortScore(Number(temp), Number(humidity), occupied);
  const pct   = score !== null ? score : 0;
  comfortGaugeChart.data.datasets[0].data = [pct, 100 - pct];
  updateComfortGaugeColor(score);
  comfortGaugeChart.update('none');
  comfortScore.textContent = score !== null ? score : '--';
  comfortLabel.textContent = comfortDescription(score);
}

// ── Occupancy UI ─────────────────────────────────────────────────────────────
let occSinceTime = null;

function setOccupancy(occupied, time) {
  if (occupied) {
    occIcon.className  = 'occ-icon occ-occupied';
    occLabel.textContent = 'OCCUPIED';
    occLabel.style.color = 'var(--green)';
    if (!occSinceTime) occSinceTime = time;
    occSince.textContent = `Since ${formatTime(occSinceTime)}`;
  } else {
    occIcon.className  = 'occ-icon occ-clear';
    occLabel.textContent = 'CLEAR';
    occLabel.style.color = 'var(--text-md)';
    occSinceTime = null;
    occSince.textContent = 'Room is clear';
  }
}

// ── Device Status ─────────────────────────────────────────────────────────────
function setDeviceStatus(status) {
  deviceStatus.className = `device-chip ${status === 'online' ? 'chip-online' : 'chip-offline'}`;
  deviceStatusText.textContent = status || 'offline';
}

// ── Live Chart Append ─────────────────────────────────────────────────────────
function appendToLiveChart(reading) {
  const label = formatTime(reading.time);
  if (liveChart.data.labels.length >= CHART_MAX) {
    liveChart.data.labels.shift();
    liveChart.data.datasets[0].data.shift();
    liveChart.data.datasets[1].data.shift();
  }
  liveChart.data.labels.push(label);
  liveChart.data.datasets[0].data.push(reading.temperature);
  liveChart.data.datasets[1].data.push(reading.humidity);
  liveChart.update('none');
}

function appendToOccChart(reading) {
  const label = formatTime(reading.time);
  if (occChart.data.labels.length >= CHART_OCC_MAX) {
    occChart.data.labels.shift();
    occChart.data.datasets[0].data.shift();
  }
  occChart.data.labels.push(label);
  occChart.data.datasets[0].data.push(reading.occupied ? 1 : 0);
  occChart.update('none');
}

// ── Apply realtime reading ────────────────────────────────────────────────────
function applyReading(reading) {
  if (!reading) return;
  updateTempGauge(reading.temperature);
  updateHumidGauge(reading.humidity);
  setOccupancy(reading.occupied, reading.time);
  updateComfort(reading.temperature, reading.humidity, reading.occupied);
  lastUpdated.textContent = `Last updated: ${formatDateTime(reading.time)}`;
  setDeviceStatus('online');
  appendToLiveChart(reading);
  appendToOccChart(reading);

  // Subtle card highlights
  $('tempCard').style.borderColor  = reading.temperature > 35 || reading.temperature < 15 ? 'var(--red)' : '';
  $('humidCard').style.borderColor = reading.humidity > 80 || reading.humidity < 30 ? 'var(--amber)' : '';
}

// ── Alerts Render ─────────────────────────────────────────────────────────────
function renderAlerts(alerts) {
  if (!alerts.length) {
    alertsList.innerHTML = '<div class="text-xs text-slate-500 py-3">No alerts yet.</div>';
    return;
  }
  alertsList.innerHTML = alerts.slice(0, 20).map(a => `
    <div class="alert-item ${a.messages && a.messages.some(m => m.toLowerCase().includes('above') && m.toLowerCase().includes('temp')) && a.temperature > 38 ? 'alert-critical' : ''}">
      <p class="alert-time">${formatDateTime(a.time)}</p>
      <p class="alert-msg">${(a.messages || []).join(' · ')}</p>
      <p class="alert-val">${a.temperature}°C · ${a.humidity}%${a.occupied !== undefined ? ` · ${a.occupied ? 'Occupied' : 'Clear'}` : ''}</p>
    </div>
  `).join('');
}

// ── API Calls ─────────────────────────────────────────────────────────────────
async function loadSession() {
  try {
    const r = await fetch('/api/auth/session');
    const d = await r.json();
    if (d.user) currentUser.textContent = d.user.username;
  } catch { currentUser.textContent = 'Guest'; }
}

async function loadLatest() {
  try {
    const r = await fetch('/api/sensor/latest');
    const d = await r.json();
    if (d.data) {
      applyReading(d.data);
    } else {
      setDeviceStatus('offline');
    }
    setDeviceStatus(d.deviceStatus);
  } catch { setDeviceStatus('offline'); }
}

async function loadHistory() {
  try {
    const r = await fetch('/api/sensor/history');
    const d = await r.json();
    const rows = (d.data || []);

    // Populate charts from history (last N)
    const recent = rows.slice(0, CHART_MAX).reverse();
    liveChart.data.labels = recent.map(e => formatTime(e.time));
    liveChart.data.datasets[0].data = recent.map(e => e.temperature);
    liveChart.data.datasets[1].data = recent.map(e => e.humidity);
    liveChart.update('none');

    const occ = rows.slice(0, CHART_OCC_MAX).reverse();
    occChart.data.labels = occ.map(e => formatTime(e.time));
    occChart.data.datasets[0].data = occ.map(e => e.occupied ? 1 : 0);
    occChart.update('none');

    if (!rows.length) {
      historyTable.innerHTML = '<tr><td class="px-4 py-4 text-slate-500" colspan="4">No sensor data yet.</td></tr>';
      return;
    }
    historyTable.innerHTML = rows.slice(0, 50).map(e => `
      <tr>
        <td class="px-4 py-3">${formatDateTime(e.time)}</td>
        <td class="px-4 py-3 text-cyan-400 font-medium">${e.temperature} °C</td>
        <td class="px-4 py-3 text-violet-400 font-medium">${e.humidity} %</td>
        <td class="px-4 py-3">
          <span class="${e.occupied ? 'text-green-400' : 'text-slate-500'} font-semibold text-xs uppercase tracking-wider">
            ${e.occupied ? '🟢 Occupied' : '⬜ Clear'}
          </span>
        </td>
      </tr>
    `).join('');
  } catch {
    historyTable.innerHTML = '<tr><td class="px-4 py-4 text-red-400" colspan="4">Unable to load history.</td></tr>';
  }
}

async function loadThresholds() {
  try {
    const r = await fetch('/api/alerts/thresholds');
    const d = await r.json();
    if (!r.ok) return;
    const t = d.data || {};
    thresholdForm.temperatureHigh.value = t.temperatureHigh ?? '';
    thresholdForm.temperatureLow.value  = t.temperatureLow  ?? '';
    thresholdForm.humidityHigh.value    = t.humidityHigh    ?? '';
    thresholdForm.humidityLow.value     = t.humidityLow     ?? '';
  } catch { thresholdMessage.textContent = 'Could not load thresholds.'; }
}

async function loadAlerts() {
  try {
    const r = await fetch('/api/alerts');
    const d = await r.json();
    renderAlerts(d.data || []);
  } catch {
    alertsList.innerHTML = '<div class="text-xs text-red-400">Unable to load alerts.</div>';
  }
}

async function loadPredictions() {
  try {
    const r = await fetch('/api/predictions/forecast');
    const d = await r.json();
    if (!d.data) {
      predictionsList.innerHTML = '<div class="text-xs text-slate-500">No predictions yet. Hit Generate.</div>';
      return;
    }
    const pred = d.data;
    const p = pred.predictions || pred.rawResponse || {};
    const tVal = p.predicted_temperatures?.[0] ?? p.forecastTemperature ?? p.predictedTemperature ?? null;
    const hVal = p.predicted_humidity?.[0]     ?? p.forecastHumidity    ?? p.predictedHumidity    ?? null;

    predictionsList.innerHTML = `
      <div class="rounded-xl border border-violet-400/20 bg-violet-500/10 p-4 space-y-2">
        <p class="text-xs text-violet-300 font-semibold">Generated: ${formatDateTime(pred.timestamp)}</p>
        <p class="text-xs text-slate-400">Data points used: ${pred.dataUsed}</p>
        <div class="grid grid-cols-2 gap-3 mt-2">
          <div class="text-center">
            <p class="text-xs text-slate-400">Forecast Temp</p>
            <p class="text-lg font-bold text-cyan-400">${tVal !== null ? Number(tVal).toFixed(1) + '°C' : '--'}</p>
          </div>
          <div class="text-center">
            <p class="text-xs text-slate-400">Forecast Humidity</p>
            <p class="text-lg font-bold text-violet-400">${hVal !== null ? Number(hVal).toFixed(1) + '%' : '--'}</p>
          </div>
        </div>
        ${(typeof p === 'object' && !p.predicted_temperatures) ? `<pre class="mt-2 text-xs text-slate-400 overflow-auto rounded bg-white/5 p-2">${JSON.stringify(p, null, 2)}</pre>` : ''}
      </div>
    `;
  } catch {
    predictionsList.innerHTML = '<div class="text-xs text-red-400">Unable to load predictions.</div>';
  }
}

// ── Form Handlers ─────────────────────────────────────────────────────────────
async function sendLcdMessage(e) {
  e.preventDefault();
  lcdMessage.textContent = 'Sending…';
  const payload = { message: new FormData(lcdForm).get('message') };
  try {
    const r = await fetch('/api/lcd', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    lcdMessage.textContent = r.ok ? `✓ Sent: ${d.data.message}` : (d.message || 'Error');
    if (r.ok) lcdForm.reset();
  } catch { lcdMessage.textContent = 'Network error.'; }
}

async function saveThresholds(e) {
  e.preventDefault();
  thresholdMessage.textContent = 'Saving…';
  const payload = Object.fromEntries(new FormData(thresholdForm).entries());
  try {
    const r = await fetch('/api/alerts/thresholds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    thresholdMessage.textContent = r.ok ? '✓ Saved' : (d.message || 'Error');
  } catch { thresholdMessage.textContent = 'Network error.'; }
}

async function trainPredictions() {
  trainBtn.disabled = true;
  predictionMessage.textContent = 'Generating predictions…';
  predictionsList.innerHTML = '';
  try {
    const r = await fetch('/api/predictions/train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const d = await r.json();
    predictionMessage.textContent = r.ok ? (d.message || '✓ Done') : `Error: ${d.message}`;
    if (r.ok) await loadPredictions();
  } catch { predictionMessage.textContent = 'Network error.'; }
  finally { trainBtn.disabled = false; }
}

async function logout() {
  try { await fetch('/api/auth/logout'); } finally { window.location.href = '/login'; }
}

// ── Event Listeners ───────────────────────────────────────────────────────────
refreshBtn.addEventListener('click', () => Promise.all([loadLatest(), loadHistory(), loadAlerts(), loadPredictions()]));
trainBtn.addEventListener('click', trainPredictions);
lcdForm.addEventListener('submit', sendLcdMessage);
thresholdForm.addEventListener('submit', saveThresholds);
logoutBtn.addEventListener('click', logout);

// ── Socket.IO ─────────────────────────────────────────────────────────────────
if (window.io) {
  const socket = window.io();

  socket.on('connect', () => {
    socketBadge.classList.add('connected');
    socketBadge.classList.remove('disconnected');
    socketLabel.textContent = 'Live';
  });

  socket.on('disconnect', () => {
    socketBadge.classList.remove('connected');
    socketBadge.classList.add('disconnected');
    socketLabel.textContent = 'Disconnected';
  });

  socket.on('sensor:update', reading => {
    applyReading(reading);
    loadHistory();
  });

  socket.on('occupancy:change', ({ occupied, time }) => {
    setOccupancy(occupied, time);
  });

  socket.on('alert:update', () => {
    loadAlerts();
    // Flash the alerts section
    const sec = alertsList.closest('section') || alertsList.parentElement;
    sec.style.borderColor = 'var(--amber)';
    setTimeout(() => { sec.style.borderColor = ''; }, 2000);
  });
} else {
  socketLabel.textContent = 'Unavailable';
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
(async () => {
  await Promise.all([loadSession(), loadLatest(), loadHistory(), loadThresholds(), loadAlerts(), loadPredictions()]);
})();

setInterval(loadLatest,  5000);
setInterval(loadHistory, 15000);
