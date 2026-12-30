// Shared app state + tiny pub/sub + parallax + body state classes
export const state = {
  aiState: 'idle', // idle | listening | thinking | responding | error
  audioLevel: 0,   // 0..1 (mic input)
  reducedMotion: false,
  energy: 0.25
};

const listeners = new Map();
export function on(evt, fn){
  if(!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(fn);
  return () => listeners.get(evt).delete(fn);
}
export function emit(evt, payload){
  const set = listeners.get(evt);
  if(!set) return;
  for (const fn of set){ try { fn(payload); } catch(e){ console.error(e); } }
}

export function setAiState(next){
  if (state.aiState === next) return;
  state.aiState = next;
  document.body.classList.remove('state-idle','state-listening','state-thinking','state-responding','state-error');
  document.body.classList.add('state-' + next);
  emit('aistate', next);
}

// prefers-reduced-motion
export function initReducedMotion(){
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  state.reducedMotion = mq.matches;
  mq.addEventListener('change', (e) => { state.reducedMotion = e.matches; emit('reducedmotion', e.matches); });
}

// Parallax: writes --px/--py (-1..1) to :root on pointermove
export function initParallax(){
  let targetX = 0, targetY = 0, curX = 0, curY = 0;
  window.addEventListener('pointermove', (e) => {
    if (state.reducedMotion) return;
    const w = window.innerWidth, h = window.innerHeight;
    targetX = (e.clientX / w - 0.5) * 2;
    targetY = (e.clientY / h - 0.5) * 2;
  }, { passive: true });
  window.addEventListener('pointerleave', () => { targetX = 0; targetY = 0; });

  function tick(){
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;
    const root = document.documentElement;
    root.style.setProperty('--px', curX.toFixed(4));
    root.style.setProperty('--py', curY.toFixed(4));
    // reactive energy -> CSS var
    state.energy += ((energyTarget()) - state.energy) * 0.08;
    root.style.setProperty('--energy', state.energy.toFixed(3));
    requestAnimationFrame(tick);
  }
  function energyTarget(){
    switch (state.aiState){
      case 'thinking': return 0.95;
      case 'responding': return 0.75;
      case 'listening': return 0.6 + state.audioLevel * 0.4;
      case 'error': return 0.5;
      default: return 0.25;
    }
  }
  requestAnimationFrame(tick);
}

// tiny util
export function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t){ return a + (b - a) * t; }
export function dprCanvas(canvas){
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h){
    canvas.width = w; canvas.height = h;
  }
  return { ctx: canvas.getContext('2d'), w, h, dpr };
}
