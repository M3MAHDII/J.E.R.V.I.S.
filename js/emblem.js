// Central holographic emblem: concentric rings + downward triangle
import { state } from './state.js';

export function initEmblem(){
  const canvas = document.getElementById('emblemCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const CX = W / 2, CY = H / 2;

  let t = 0, last = performance.now();
  let spin = 0, spin2 = 0;
  let scanAngle = 0;
  let level = 0; // smoothed audio/energy
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); });

  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!running) return;

    t += dt;
    const st = state.aiState;
    const motion = state.reducedMotion ? 0.25 : 1;

    // base speed depends on state
    let baseSpeed = 0.25;
    let targetLevel = 0.25;
    if (st === 'thinking'){ baseSpeed = 1.6; targetLevel = 1.0; }
    else if (st === 'responding'){ baseSpeed = 0.9; targetLevel = 0.85; }
    else if (st === 'listening'){ baseSpeed = 0.7; targetLevel = 0.55 + state.audioLevel * 0.45; }
    else if (st === 'error'){ baseSpeed = 0.15; targetLevel = 0.45; }

    spin += dt * baseSpeed * motion;
    spin2 -= dt * baseSpeed * 1.7 * motion;
    scanAngle += dt * (0.8 + baseSpeed) * motion;
    level += (targetLevel - level) * Math.min(1, dt * 6);

    ctx.clearRect(0, 0, W, H);

    const cyan = '0,229,255';
    const amber = '255,179,71';
    const accent = st === 'error' ? amber : cyan;
    const pulse = 0.85 + Math.sin(t * (st === 'thinking' ? 9 : 2.4)) * 0.15;

    // --- ambient halo ---
    const halo = ctx.createRadialGradient(CX, CY, 10, CX, CY, 145);
    halo.addColorStop(0, 'rgba(' + accent + ',' + (0.22 * pulse * (0.6 + level)).toFixed(3) + ')');
    halo.addColorStop(0.5, 'rgba(' + accent + ',' + (0.09 * level).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(' + accent + ',0)');
    ctx.beginPath();
    ctx.fillStyle = halo;
    ctx.arc(CX, CY, 145, 0, Math.PI * 2);
    ctx.fill();

    // --- outer thin ring + tick marks ---
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(spin * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + accent + ',' + (0.35 + level * 0.3).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();
    // tick marks
    for (let i = 0; i < 48; i++){
      const a = (i / 48) * Math.PI * 2;
      const long = i % 4 === 0;
      const r1 = 128, r2 = long ? 119 : 124;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.strokeStyle = 'rgba(' + accent + ',' + (long ? 0.6 : 0.25) + ')';
      ctx.lineWidth = long ? 1.6 : 1;
      ctx.stroke();
    }
    ctx.restore();

    // --- outer rotating segmented ring ---
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(spin);
    for (let s = 0; s < 3; s++){
      const start = s * (Math.PI * 2 / 3) + 0.16;
      const end = start + (Math.PI * 2 / 3) - 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, 108, start, end);
      ctx.strokeStyle = 'rgba(' + accent + ',' + (0.75 + level * 0.25).toFixed(3) + ')';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(' + accent + ',0.9)';
      ctx.shadowBlur = 12 + level * 16;
      ctx.stroke();
    }
    ctx.restore();

    // --- inner counter-rotating segments ---
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(spin2);
    for (let s = 0; s < 4; s++){
      const start = s * (Math.PI / 2) + 0.2;
      const end = start + (Math.PI / 2) - 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, 88, start, end);
      ctx.strokeStyle = 'rgba(' + accent + ',' + (0.5 + level * 0.35).toFixed(3) + ')';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    // small dots on inner ring
    for (let d = 0; d < 4; d++){
      const a = d * (Math.PI / 2) + spin2 * 0.2;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(220,250,255,' + (0.7 * level + 0.2) + ')';
      ctx.arc(Math.cos(a) * 88, Math.sin(a) * 88, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // --- scanning sweep ---
    ctx.save();
    ctx.translate(CX, CY);
    const grad = ctx.createConicGradient ? null : null;
    ctx.beginPath();
    ctx.arc(0, 0, 100, scanAngle, scanAngle + 0.55);
    ctx.strokeStyle = 'rgba(' + accent + ',' + (0.28 + level * 0.3).toFixed(3) + ')';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // --- inner triangle ring ---
    ctx.save();
    ctx.translate(CX, CY);
    // circle around triangle
    ctx.beginPath();
    ctx.arc(0, 0, 66, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + accent + ',' + (0.45 + level * 0.3).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();

    // downward triangle with glow
    const R = 46 + Math.sin(t * 3) * 2 * level;
    const pts = [];
    for (let i = 0; i < 3; i++){
      const a = Math.PI / 2 + i * (Math.PI * 2 / 3); // start pointing down
      pts.push([Math.cos(a) * R, Math.sin(a) * R]);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath();
    // fill gradient
    const tg = ctx.createLinearGradient(0, -R, 0, R);
    tg.addColorStop(0, 'rgba(' + accent + ',' + (0.35 + level * 0.35).toFixed(3) + ')');
    tg.addColorStop(1, 'rgba(' + accent + ',' + (0.08 + level * 0.15).toFixed(3) + ')');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,255,255,' + (0.75 + level * 0.25).toFixed(3) + ')';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(' + accent + ',1)';
    ctx.shadowBlur = 16 + level * 22;
    ctx.stroke();

    // inner smaller triangle
    const R2 = R * 0.52;
    ctx.beginPath();
    for (let i = 0; i < 3; i++){
      const a = Math.PI / 2 + i * (Math.PI * 2 / 3);
      const x = Math.cos(a) * R2, y = Math.sin(a) * R2;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(' + accent + ',' + (0.8 + level * 0.2).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();

    // center dot
    ctx.beginPath();
    ctx.arc(0, 0, 5 + level * 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(235,255,255,' + (0.8 + level * 0.2) + ')';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();

    // --- state-specific rings ---
    if (st === 'listening'){
      // audio-reactive concentric waves
      for (let i = 1; i <= 3; i++){
        const r = 66 + i * 14 + state.audioLevel * 24;
        ctx.beginPath();
        ctx.arc(CX, CY, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,84,112,' + (0.35 / i * (0.4 + state.audioLevel)).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    if (st === 'thinking'){
      // processing arcs
      for (let i = 0; i < 3; i++){
        const a = t * (2.2 + i * 0.9) + i * 2;
        ctx.beginPath();
        ctx.arc(CX, CY, 118 - i * 8, a, a + 0.7);
        ctx.strokeStyle = 'rgba(230,255,255,' + (0.55 - i * 0.12) + ')';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
  }
  requestAnimationFrame(frame);
}
