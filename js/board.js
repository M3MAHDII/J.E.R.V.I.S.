// Background board: electrical pulses along circuit paths + holographic particles
import { state, on, clamp } from './state.js';

// Circuit path definitions in normalized 0..1 coordinates (viewBox 1600x900)
// Each path is a polyline through waypoints; pulses travel along them.
const PATHS = [
  [[0,130],[330,130],[330,90],[620,90]],
  [[0,160],[300,160],[300,210],[540,210],[540,260]],
  [[1,120],[1320,120],[1320,80],[1040,80]],
  [[1,150],[1360,150],[1360,230],[1120,230]],
  [[0,760],[360,760],[360,820],[700,820]],
  [[0,730],[330,730],[330,690],[600,690]],
  [[1,760],[1260,760],[1260,810],[960,810]],
  [[1,730],[1300,730],[1300,670],[1040,670]],
  [[640,0],[640,180],[700,180],[700,240]],
  [[960,0],[960,180],[900,180],[900,240]],
  [[640,900],[640,720],[700,720],[700,660]],
  [[960,900],[960,720],[900,720],[900,660]],
  [[40,260],[40,420],[160,420],[160,470],[300,470]],
  [[80,480],[80,600],[220,600],[220,640],[420,640]],
  [[1560,260],[1560,420],[1440,420],[1440,470],[1300,470]],
  [[1520,480],[1520,600],[1380,600],[1380,640],[1180,640]],
  [[420,120],[520,220],[600,220]],
  [[1180,120],[1080,220],[1000,220]],
  [[420,780],[520,680],[600,680]],
  [[1180,780],[1080,680],[1000,680]],
  [[330,330],[460,330],[460,400]],
  [[1270,330],[1140,330],[1140,400]]
];

const VB_W = 1600, VB_H = 900;

function buildLUT(points){
  // compute cumulative length along polyline in viewBox units
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++){
    const [x1,y1] = points[i], [x2,y2] = points[i+1];
    const len = Math.hypot(x2-x1, y2-y1);
    segs.push({ x1,y1,x2,y2,len, start: total });
    total += len;
  }
  return { segs, total };
}

function pointAt(lut, dist){
  let d = clamp(dist, 0, lut.total);
  for (const s of lut.segs){
    if (d <= s.start + s.len){
      const t = s.len === 0 ? 0 : (d - s.start) / s.len;
      return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
    }
  }
  const last = lut.segs[lut.segs.length - 1];
  return { x: last.x2, y: last.y2 };
}

export function initBoard(){
  const canvas = document.getElementById('boardCanvas');
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, scale = 1, offX = 0, offY = 0;
  function resize(){
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // cover mapping from viewBox to screen
    scale = Math.max(W / VB_W, H / VB_H);
    offX = (W - VB_W * scale) / 2;
    offY = (H - VB_H * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  const luts = PATHS.map(buildLUT);
  // pulses: each path has 1-2 pulses looping
  const pulses = [];
  luts.forEach((lut, i) => {
    const count = 1 + (i % 2);
    for (let k = 0; k < count; k++){
      pulses.push({
        lut,
        t: Math.random(),
        speed: 0.06 + Math.random() * 0.09,
        hue: Math.random() > 0.85 ? 'amber' : 'cyan',
        size: 1.6 + Math.random() * 1.4,
        trail: 16
      });
    }
  });
  const nodeFlashes = [];

  let last = performance.now();
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); });

  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!running) return;

    ctx.clearRect(0, 0, W, H);

    const energy = state.energy;
    const speedMul = state.reducedMotion ? 0.3 : (1 + energy * 1.4);

    // draw pulses
    for (const p of pulses){
      p.t += p.speed * dt * speedMul;
      if (p.t > 1.08){
        p.t = -0.08;
      }
      const dist = p.t * p.lut.total;
      const head = pointAt(p.lut, dist);

      // trail
      if (!state.reducedMotion){
        for (let j = 1; j <= p.trail; j++){
          const d2 = dist - j * 6;
          if (d2 < 0) continue;
          const pt = pointAt(p.lut, d2);
          const a = (1 - j / p.trail) * 0.55 * (0.5 + energy);
          const x = offX + pt.x * scale;
          const y = offY + pt.y * scale;
          ctx.beginPath();
          ctx.fillStyle = p.hue === 'amber'
            ? 'rgba(255,179,71,' + a.toFixed(3) + ')'
            : 'rgba(0,229,255,' + a.toFixed(3) + ')';
          ctx.arc(x, y, p.size * (1 - j / (p.trail * 1.4)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const hx = offX + head.x * scale;
      const hy = offY + head.y * scale;
      const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16 + energy * 12);
      if (p.hue === 'amber'){
        glow.addColorStop(0, 'rgba(255,200,120,.95)');
        glow.addColorStop(.4, 'rgba(255,179,71,.45)');
        glow.addColorStop(1, 'rgba(255,179,71,0)');
      } else {
        glow.addColorStop(0, 'rgba(200,250,255,.95)');
        glow.addColorStop(.4, 'rgba(0,229,255,.5)');
        glow.addColorStop(1, 'rgba(0,229,255,0)');
      }
      ctx.beginPath();
      ctx.fillStyle = glow;
      ctx.arc(hx, hy, 16 + energy * 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = p.hue === 'amber' ? '#ffd9a0' : '#eaffff';
      ctx.arc(hx, hy, p.size, 0, Math.PI * 2);
      ctx.fill();

      // occasional node flash
      if (p.t > 0.99 && Math.random() < 0.08 && nodeFlashes.length < 12){
        nodeFlashes.push({ x: hx, y: hy, life: 1 });
      }
    }

    // node flashes (expanding rings)
    for (let i = nodeFlashes.length - 1; i >= 0; i--){
      const f = nodeFlashes[i];
      f.life -= dt * 1.4;
      if (f.life <= 0){ nodeFlashes.splice(i, 1); continue; }
      const r = (1 - f.life) * 26;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(0,229,255,' + (f.life * 0.6).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  requestAnimationFrame(frame);

  // ---- particles canvas ----
  const pc = document.getElementById('particleCanvas');
  const pctx = pc.getContext('2d');
  let PW = 0, PH = 0;
  const parts = [];
  function resizeP(){
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    PW = pc.clientWidth; PH = pc.clientHeight;
    pc.width = Math.round(PW * dpr); pc.height = Math.round(PH * dpr);
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    parts.length = 0;
    const count = Math.round(Math.min(90, (PW * PH) / 22000));
    for (let i = 0; i < count; i++){
      parts.push({
        x: Math.random() * PW,
        y: Math.random() * PH,
        r: 0.5 + Math.random() * 1.6,
        vx: (Math.random() - 0.5) * 8,
        vy: -4 - Math.random() * 10,
        a: 0.15 + Math.random() * 0.45,
        tw: Math.random() * Math.PI * 2
      });
    }
  }
  window.addEventListener('resize', resizeP);
  resizeP();

  let lastP = performance.now();
  function pframe(now){
    requestAnimationFrame(pframe);
    const dt = Math.min(0.05, (now - lastP) / 1000);
    lastP = now;
    if (!running) return;
    pctx.clearRect(0, 0, PW, PH);
    const motion = state.reducedMotion ? 0.15 : 1;
    for (const p of parts){
      p.x += p.vx * dt * motion;
      p.y += p.vy * dt * motion;
      p.tw += dt * 1.5 * motion;
      if (p.y < -10){ p.y = PH + 10; p.x = Math.random() * PW; }
      if (p.x < -10) p.x = PW + 10;
      if (p.x > PW + 10) p.x = -10;
      const alpha = p.a * (0.55 + 0.45 * Math.sin(p.tw));
      pctx.beginPath();
      pctx.fillStyle = 'rgba(140,230,255,' + alpha.toFixed(3) + ')';
      pctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      pctx.fill();
    }
  }
  requestAnimationFrame(pframe);
}
