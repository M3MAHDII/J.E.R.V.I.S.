// Surrounding electronic modules: waveform, energy core, globe, stats, weather/clock
import { state } from './state.js';

// ---------- top-left waveform ----------
export function initWaveform(){
  const canvas = document.getElementById('waveCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  let t = 0, last = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); });

  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!running) return;
    t += dt;
    ctx.clearRect(0, 0, W, H);

    const amp = 0.25 + state.energy * 0.85;
    const mid = H / 2;

    // faint horizontal grid
    ctx.strokeStyle = 'rgba(0,229,255,.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, mid); ctx.lineTo(W, mid);
    ctx.stroke();

    // two layered waves
    for (let layer = 0; layer < 2; layer++){
      ctx.beginPath();
      const phase = t * (2.2 + layer * 1.3) + layer * 1.7;
      const freq = 0.055 + layer * 0.02;
      for (let x = 0; x <= W; x += 2){
        const env = Math.sin((x / W) * Math.PI);
        const y = mid + Math.sin(x * freq + phase) * 12 * amp * env * (0.6 + 0.4 * Math.sin(x * 0.13 + t * 3 + layer)) + (layer ? 0 : Math.sin(x * 0.21 - t * 4) * 5 * amp * env);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = layer === 0 ? 'rgba(0,229,255,.85)' : 'rgba(0,119,255,.55)';
      ctx.lineWidth = layer === 0 ? 1.8 : 1.2;
      ctx.shadowColor = 'rgba(0,229,255,.8)';
      ctx.shadowBlur = layer === 0 ? 8 : 4;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  requestAnimationFrame(frame);
}

// ---------- top-right energy core ----------
export function initCore(){
  const canvas = document.getElementById('coreCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const CX = W / 2, CY = H / 2;
  let t = 0, last = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); });

  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!running) return;
    t += dt;
    ctx.clearRect(0, 0, W, H);

    const energy = 0.35 + state.energy * 0.65;
    const pulse = 0.85 + Math.sin(t * (state.aiState === 'thinking' ? 7 : 1.8)) * 0.15;

    // outer housing (octagon-ish ring)
    ctx.save();
    ctx.translate(CX, CY);
    ctx.beginPath();
    const oct = 8, R = 86;
    for (let i = 0; i < oct; i++){
      const a = (i / oct) * Math.PI * 2 + Math.PI / oct;
      const x = Math.cos(a) * R, y = Math.sin(a) * R;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(0,229,255,.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // rotating rings
    ctx.rotate(t * 0.5);
    for (let i = 0; i < 3; i++){
      const rr = 68 - i * 12;
      const a0 = i * 1.3 + t * (0.4 + i * 0.2);
      ctx.beginPath();
      ctx.arc(0, 0, rr, a0, a0 + Math.PI * (0.5 + i * 0.15));
      ctx.strokeStyle = 'rgba(0,229,255,' + (0.65 - i * 0.14) + ')';
      ctx.lineWidth = 3 - i * 0.6;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(0,229,255,.9)';
      ctx.shadowBlur = 10;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // counter-rotating dashed ring
    ctx.rotate(-t * 1.3);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = 'rgba(150,240,255,.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // core glow
    const grad = ctx.createRadialGradient(CX, CY, 0, CX, CY, 46 + energy * 20);
    grad.addColorStop(0, 'rgba(235,255,255,' + (0.95 * pulse).toFixed(3) + ')');
    grad.addColorStop(0.25, 'rgba(0,229,255,' + (0.75 * energy * pulse).toFixed(3) + ')');
    grad.addColorStop(0.6, 'rgba(0,119,255,' + (0.25 * energy).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(0,60,120,0)');
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.arc(CX, CY, 46 + energy * 20, 0, Math.PI * 2);
    ctx.fill();

    // center diamond
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(Math.PI / 4);
    const s = 9 + energy * 5 + Math.sin(t * 3) * 1.5;
    ctx.beginPath();
    ctx.rect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = 'rgba(240,255,255,' + (0.85 * pulse).toFixed(3) + ')';
    ctx.shadowColor = 'rgba(0,229,255,1)';
    ctx.shadowBlur = 16;
    ctx.fill();
    ctx.restore();
  }
  requestAnimationFrame(frame);
}

// ---------- bottom-left globe ----------
export function initGlobe(){
  const canvas = document.getElementById('globeCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const CX = W / 2, CY = H / 2;
  let t = 0, last = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); });

  // random dots (land-ish distribution using crude clusters)
  const clusters = [
    { x: -0.5, y: -0.35, r: 0.35 }, { x: -0.15, y: 0.1, r: 0.32 },
    { x: 0.35, y: -0.3, r: 0.38 }, { x: 0.5, y: 0.2, r: 0.28 },
    { x: 0.1, y: -0.55, r: 0.25 }, { x: -0.35, y: 0.45, r: 0.22 }
  ];
  const dots = [];
  for (let i = 0; i < 260; i++){
    const c = clusters[i % clusters.length];
    dots.push({
      lat: c.y + (Math.random() - 0.5) * c.r * 1.2,
      lon: c.x + (Math.random() - 0.5) * c.r * 1.2,
      s: 0.5 + Math.random() * 1.2,
      tw: Math.random() * Math.PI * 2
    });
  }
  const arcs = [
    { from: 0.15, to: -0.35, speed: 0.35 },
    { from: 0.8, to: 0.2, speed: 0.5 },
    { from: 0.45, to: -0.55, speed: 0.4 }
  ];

  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!running) return;
    t += dt;
    ctx.clearRect(0, 0, W, H);
    const R = Math.min(W, H) * 0.44;

    // back glow
    const g = ctx.createRadialGradient(CX, CY, R * 0.2, CX, CY, R * 1.35);
    g.addColorStop(0, 'rgba(0,180,255,.22)');
    g.addColorStop(0.6, 'rgba(0,120,220,.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.fillStyle = g;
    ctx.arc(CX, CY, R * 1.35, 0, Math.PI * 2);
    ctx.fill();

    // sphere outline
    ctx.beginPath();
    ctx.arc(CX, CY, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,229,255,.55)';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = 'rgba(0,229,255,.8)';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // latitude lines
    for (let k = -2; k <= 2; k++){
      const lat = k * 0.42;
      const rr = Math.cos(lat) * R;
      const yy = CY + Math.sin(lat) * R;
      ctx.beginPath();
      ctx.ellipse(CX, yy, rr, rr * 0.22, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,229,255,.13)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // rotating longitude lines + dots
    const rot = t * 0.35;
    for (let lon = 0; lon < Math.PI; lon += Math.PI / 6){
      const a = lon + rot;
      const rx = Math.abs(Math.cos(a)) * R;
      ctx.beginPath();
      ctx.ellipse(CX, CY, rx, R, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0,229,255,.10)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // dots on front hemisphere
    for (const d of dots){
      const lon = d.lon + rot;
      const x3 = Math.cos(d.lat) * Math.sin(lon);
      const y3 = Math.sin(d.lat);
      const z3 = Math.cos(d.lat) * Math.cos(lon);
      if (z3 < 0) continue; // back side
      const x = CX + x3 * R;
      const y = CY - y3 * R;
      const alpha = 0.25 + 0.65 * z3 * (0.6 + 0.4 * Math.sin(t * 2 + d.tw));
      ctx.beginPath();
      ctx.fillStyle = 'rgba(160,240,255,' + alpha.toFixed(3) + ')';
      ctx.arc(x, y, d.s, 0, Math.PI * 2);
      ctx.fill();
    }

    // arcs (data links)
    for (const arc of arcs){
      const p = (t * arc.speed) % 1;
      const a1 = arc.from + rot;
      const a2 = arc.to + rot;
      const x1 = CX + Math.cos(a1) * R * 0.9, y1 = CY + Math.sin(a1) * R * 0.55;
      const x2 = CX + Math.cos(a2) * R * 0.9, y2 = CY + Math.sin(a2) * R * 0.55;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - R * 0.45;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.strokeStyle = 'rgba(255,179,71,.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // traveling dot
      const u = 1 - p;
      const px = u * u * x1 + 2 * u * p * mx + p * p * x2;
      const py = u * u * y1 + 2 * u * p * my + p * p * y2;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,210,140,.95)';
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  requestAnimationFrame(frame);
}

// ---------- spark bars ----------
export function initSpark(){
  const el = document.getElementById('spark');
  if (!el) return;
  const bars = 14;
  for (let i = 0; i < bars; i++){
    const b = document.createElement('i');
    b.style.height = (20 + Math.random() * 70) + '%';
    el.appendChild(b);
  }
  setInterval(() => {
    for (const b of el.children){
      b.style.height = (18 + Math.random() * 76) + '%';
    }
  }, 1800);
}

// ---------- monitor stats ----------
export function initMonitor(){
  const cpuLabel = document.getElementById('cpuLabel');
  const monStatus = document.getElementById('monStatus');
  const statNodes = document.getElementById('statNodes');
  const statLatency = document.getElementById('statLatency');
  const corePct = document.getElementById('corePct');

  function update(){
    const cpu = 28 + Math.round(Math.random() * 26 + state.energy * 30);
    if (cpuLabel){
      cpuLabel.textContent = Math.min(99, cpu) + '%';
      cpuLabel.parentElement.style.background =
        'conic-gradient(var(--cyan) 0 ' + Math.min(100, cpu) + '%, rgba(0,229,255,.12) ' + Math.min(100, cpu) + '% 100%)';
    }
    if (monStatus){
      monStatus.textContent = state.aiState === 'thinking' ? 'BUSY' : (state.aiState === 'error' ? 'CHECK' : 'NOMINAL');
      monStatus.style.color = state.aiState === 'error' ? 'var(--amber)' : 'var(--cyan)';
    }
    if (statNodes) statNodes.textContent = (1280 + Math.round(Math.random() * 30)).toLocaleString('en-US');
    if (statLatency) statLatency.textContent = (8 + Math.round(Math.random() * 9)) + 'ms';
    if (corePct) corePct.textContent = (97 + Math.random() * 2.4).toFixed(1) + '%';
  }
  update();
  setInterval(update, 3000);
}

// ---------- clock + weather ----------
export function initClockWeather(){
  const clockTime = document.getElementById('clockTime');
  const clockDate = document.getElementById('clockDate');
  const weatherTemp = document.getElementById('weatherTemp');
  const weatherCity = document.getElementById('weatherCity');

  function tick(){
    const now = new Date();
    if (clockTime) clockTime.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    if (clockDate) clockDate.textContent = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
  }
  tick();
  setInterval(tick, 15000);

  // Weather via Open-Meteo (free, no key) for Tehran by default
  const LAT = 35.6892, LON = 51.3890;
  async function fetchWeather(){
    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON + '&current=temperature_2m&timezone=auto';
      const res = await fetch(url);
      if (!res.ok) throw new Error('weather ' + res.status);
      const data = await res.json();
      const t = data && data.current ? Math.round(data.current.temperature_2m) : null;
      if (t !== null && weatherTemp) weatherTemp.textContent = t + '°C';
      if (weatherCity) weatherCity.textContent = 'Tehran';
    } catch(e){
      if (weatherTemp) weatherTemp.textContent = '--°C';
    }
  }
  fetchWeather();
  setInterval(fetchWeather, 10 * 60 * 1000);
}
