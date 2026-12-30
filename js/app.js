import { state, setAiState, initReducedMotion, initParallax, clamp } from './state.js';
import { initBoard } from './board.js';
import { initEmblem } from './emblem.js';
import { initWaveform, initCore, initGlobe, initSpark, initMonitor, initClockWeather } from './modules.js';
import * as store from './store.js';
import { listModels, streamChat, pingOllama, OLLAMA_BASE } from './ollama.js';
import { listGroqModels, streamGroqChat, GROQ_BASE } from './groq.js';

// ---------- DOM refs ----------
const $ = (id) => document.getElementById(id);
const els = {
  messages: $('messages'),
  input: $('input'),
  composer: $('composer'),
  btnSend: $('btnSend'),
  btnMic: $('btnMic'),
  btnNew: $('btnNew'),
  btnHistory: $('btnHistory'),
  btnVoice: $('btnVoice'),
  modelSelect: $('modelSelect'),
  convTitle: $('convTitle'),
  connDot: $('connDot'),
  processing: $('processing'),
  listenIndicator: $('listenIndicator'),
  drawer: $('historyDrawer'),
  backdrop: $('drawerBackdrop'),
  btnCloseDrawer: $('btnCloseDrawer'),
  searchInput: $('searchInput'),
  convList: $('convList'),
  btnArchivedToggle: $('btnArchivedToggle'),
  toast: $('toast'),
  btnSettings: $('btnSettings'),
  settingsModal: $('settingsModal'),
  settingsBackdrop: $('settingsBackdrop'),
  btnCloseSettings: $('btnCloseSettings'),
  providerSeg: $('providerSeg'),
  groqFields: $('groqFields'),
  groqKey: $('groqKey'),
  groqModel: $('groqModel'),
  groqStatus: $('groqStatus'),
  btnGroqFetch: $('btnGroqFetch'),
  btnSettingsSave: $('btnSettingsSave')
};

// ---------- app state ----------
let currentConv = null;
let model = '';
let provider = 'ollama';
let groqKey = '';
let groqModel = '';
let ttsOn = true;
let busy = false;
let abortCtl = null;
let showArchived = false;
let listening = false;
let recognizer = null;
let audioCtx = null, analyser = null, micStream = null, audioRaf = 0;
let typeQueue = '';
let typeRaf = 0;
let typingActive = false;
let pendingDone = null;

// ---------- toast ----------
let toastTimer = null;
function toast(msg, isError){
  els.toast.textContent = msg;
  els.toast.classList.toggle('error', !!isError);
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3200);
}

// ---------- markdown-lite ----------
function escapeHtml(s){
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
function renderMarkdown(text){
  let h = escapeHtml(text || '');
  // fenced code blocks
  h = h.replace(/```([\s\S]*?)```/g, (m, code) => {
    let c = code;
    // strip leading language line
    c = c.replace(/^[a-zA-Z0-9_+\-]+\n/, '');
    return '<pre><code>' + c.replace(/\n$/, '') + '</code></pre>';
  });
  // inline code
  h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // bold
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return h;
}

// ---------- render messages ----------
function renderMessages(){
  els.messages.innerHTML = '';
  if (!currentConv || !currentConv.messages.length){
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = '<b>J.A.R.V.I.S. ONLINE</b><span>Your local AI command interface.<br>Ask anything — or pick a quick prompt:</span>' +
      '<div class="chips">' +
      '<span class="chip" data-prompt="Hello! Introduce yourself briefly.">Who are you?</span>' +
      '<span class="chip" data-prompt="Give me a short motivational quote.">Motivate me</span>' +
      '<span class="chip" data-prompt="Explain what you can do for me.">What can you do?</span>' +
      '</div>';
    els.messages.appendChild(empty);
    empty.querySelectorAll('.chip').forEach(ch => {
      ch.addEventListener('click', () => {
        els.input.value = ch.dataset.prompt;
        autoGrow();
        sendMessage();
      });
    });
    return;
  }
  for (const m of currentConv.messages){
    addMessageEl(m.role, m.content, false);
  }
  scrollToBottom();
}

function addMessageEl(role, content, streaming){
  const div = document.createElement('div');
  div.className = 'msg ' + (role === 'user' ? 'user' : 'ai');
  if (role === 'user'){
    div.textContent = content;
  } else {
    const tag = document.createElement('span');
    tag.className = 'role-tag';
    tag.textContent = 'J.A.R.V.I.S.';
    div.appendChild(tag);
    const body = document.createElement('div');
    body.className = 'msg-body';
    body.innerHTML = streaming ? renderMarkdown(content) + '<span class="cursor"></span>' : renderMarkdown(content);
    div.appendChild(body);
  }
  els.messages.appendChild(div);
  scrollToBottom();
  return div;
}

function scrollToBottom(){
  els.messages.scrollTop = els.messages.scrollHeight;
}

// ---------- typewriter for assistant streaming ----------
function startTyping(div){
  typingActive = true;
  const body = div.querySelector('.msg-body');
  let shown = '';
  function step(){
    if (!typingActive && !typeQueue){ finishTyping(); return; }
    // reveal a few chars per frame proportional to queue
    let take = Math.max(1, Math.ceil(typeQueue.length / 12));
    if (typeQueue.length){
      shown += typeQueue.slice(0, take);
      typeQueue = typeQueue.slice(take);
      body.innerHTML = renderMarkdown(shown) + '<span class="cursor"></span>';
      scrollToBottom();
    } else if (pendingDone){
      // stream ended, flush rest and finish
      const full = pendingDone;
      pendingDone = null;
      typingActive = false;
      body.innerHTML = renderMarkdown(full);
      scrollToBottom();
      if (currentConv){
        store.updateLastAssistant(currentConv.id, full);
        currentConv = store.getConversation(currentConv.id);
        updateTitle();
        refreshDrawer();
      }
      speak(full);
      if (state.aiState === 'responding') setAiState('idle');
      return;
    }
    typeRaf = requestAnimationFrame(step);
  }
  function finishTyping(){
    typingActive = false;
    cancelAnimationFrame(typeRaf);
  }
  cancelAnimationFrame(typeRaf);
  typeRaf = requestAnimationFrame(step);
}

function flushTyping(){
  // called on abort/error
  typingActive = false;
  typeQueue = '';
  if (pendingDone){
    const full = pendingDone; pendingDone = null;
    const last = els.messages.querySelector('.msg.ai:last-child .msg-body');
    if (last) last.innerHTML = renderMarkdown(full);
    if (currentConv){
      store.updateLastAssistant(currentConv.id, full);
      currentConv = store.getConversation(currentConv.id);
      refreshDrawer();
    }
    speak(full);
  }
  setAiState('idle');
}

// ---------- TTS ----------
function speak(text){
  if (!ttsOn || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const clean = (text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[`*_#>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 700);
    if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    const fa = /[\u0600-\u06FF]/.test(clean);
    u.lang = fa ? 'fa-IR' : 'en-US';
    u.rate = 1.0;
    u.pitch = 0.95;
    u.onstart = () => { if (!busy) setAiState('responding'); };
    u.onend = () => { if (!busy && !listening) setAiState('idle'); };
    u.onerror = () => { if (!busy && !listening) setAiState('idle'); };
    window.speechSynthesis.speak(u);
  } catch(e){}
}

// ---------- connection status ----------
async function refreshModels(){
  if (provider === 'groq'){
    if (!groqKey){
      setOnline(false, 'No Groq API key. Open Settings (⚙) and add your key from console.groq.com/keys');
      return;
    }
    try {
      const names = await listGroqModels(groqKey);
      if (!names.length){
        setOnline(false, 'Groq returned no models. Check your API key.');
        return;
      }
      els.modelSelect.innerHTML = '';
      for (const n of names){
        const o = document.createElement('option');
        o.value = n; o.textContent = n;
        els.modelSelect.appendChild(o);
      }
      if (groqModel && names.includes(groqModel)) els.modelSelect.value = groqModel;
      model = els.modelSelect.value;
      setOnline(true);
    } catch(e){
      setOnline(false, 'Groq error: ' + (e.message || e));
    }
    return;
  }
  try {
    const names = await listModels();
    if (!names.length){
      setOnline(false, 'No models installed in Ollama. In cmd run: ollama pull qwen2.5:3b');
      return;
    }
    els.modelSelect.innerHTML = '';
    for (const n of names){
      const o = document.createElement('option');
      o.value = n; o.textContent = n;
      els.modelSelect.appendChild(o);
    }
    const saved = localStorage.getItem('jarvis_model');
    if (saved && names.includes(saved)) els.modelSelect.value = saved;
    model = els.modelSelect.value;
    setOnline(true);
  } catch(e){
    setOnline(false, 'Ollama is not running. Open the Ollama app, or run: ollama serve');
  }
}

function setOnline(ok, msg){
  els.connDot.className = 'conn-dot ' + (ok ? 'ok' : 'bad');
  els.connDot.title = ok ? 'Connected to Ollama' : (msg || 'Disconnected');
  if (!ok && msg) toast(msg, true);
}

// ---------- title ----------
function updateTitle(){
  els.convTitle.textContent = (currentConv && currentConv.title) || 'New conversation';
}

// ---------- conversation switching ----------
function openConversation(id){
  const c = store.getConversation(id);
  if (!c) return;
  currentConv = c;
  store.setCurrentId(id);
  updateTitle();
  renderMessages();
  refreshDrawer();
  closeDrawer();
  setAiState('idle');
}

function newConversation(){
  if (busy){ abortCtl && abortCtl.abort(); }
  const c = store.createConversation('New conversation');
  currentConv = c;
  store.setCurrentId(c.id);
  updateTitle();
  renderMessages();
  refreshDrawer();
  setAiState('idle');
  els.input.focus();
}

// ---------- sending ----------
async function sendMessage(){
  const text = els.input.value.trim();
  if (!text || busy) return;
  if (!model){
    toast('No model selected. Is Ollama running?', true);
    return;
  }
  if (!currentConv) newConversation();

  els.input.value = '';
  autoGrow();
  els.listenIndicator.hidden = true;

  // remove empty state if present
  const empty = els.messages.querySelector('.empty-state');
  if (empty) empty.remove();

  store.addMessage(currentConv.id, 'user', text);
  currentConv = store.getConversation(currentConv.id);
  addMessageEl('user', text, false);
  updateTitle();
  refreshDrawer();

  busy = true;
  els.btnSend.disabled = true;
  els.processing.hidden = false;
  setAiState('thinking');

  const aiDiv = addMessageEl('assistant', '', true);
  typeQueue = '';
  pendingDone = null;
  startTyping(aiDiv);

  abortCtl = new AbortController();
  const history = currentConv.messages.map(m => ({ role: m.role, content: m.content }));

  // placeholder assistant msg in store (will be updated as it streams)
  store.addMessage(currentConv.id, 'assistant', '');
  currentConv = store.getConversation(currentConv.id);

  const onToken = (tok, acc) => {
        if (state.aiState === 'thinking'){
          els.processing.hidden = true;
          setAiState('responding');
        }
        typeQueue += tok;
      };
  const onDone = (full) => {
        pendingDone = full || typeQueue;
        els.processing.hidden = true;
      };
  const onError = (err) => {
        els.processing.hidden = true;
        setAiState('error');
        toast('Error: ' + (err.message || err), true);
      };
  try {
    if (provider === 'groq'){
      await streamGroqChat({
        apiKey: groqKey,
        model,
        messages: history,
        signal: abortCtl.signal,
        onToken, onDone, onError
      });
    } else {
    await streamChat({
      model,
      messages: history,
      signal: abortCtl.signal,
      onToken: (tok, acc) => {
        if (state.aiState === 'thinking'){
          els.processing.hidden = true;
          setAiState('responding');
        }
        typeQueue += tok;
      },
      onDone: (full) => {
        pendingDone = full || typeQueue;
        els.processing.hidden = true;
      },
      onError: (err) => {
        els.processing.hidden = true;
        setAiState('error');
        toast('Error: ' + (err.message || err), true);
      }
    });
    }
  } catch(err){
    if (err && err.name !== 'AbortError'){
      // handled in onError; also ensure UI isn't stuck
      if (state.aiState !== 'error') setAiState('error');
      setTimeout(() => { if (state.aiState === 'error') setAiState('idle'); }, 2500);
    }
  } finally {
    busy = false;
    els.btnSend.disabled = false;
    els.processing.hidden = true;
    abortCtl = null;
    if (typeQueue || pendingDone){
      // typing loop will flush
    } else {
      if (state.aiState === 'thinking' || state.aiState === 'responding') setAiState('idle');
      setAiState('idle');
    }
  }
}

function stopGeneration(){
  if (abortCtl) abortCtl.abort();
  flushTyping();
}

// ---------- drawer / history ----------
function openDrawer(){
  refreshDrawer();
  els.drawer.classList.add('open');
  els.drawer.setAttribute('aria-hidden', 'false');
  els.backdrop.classList.add('open');
  setTimeout(() => els.searchInput.focus(), 200);
}
function closeDrawer(){
  els.drawer.classList.remove('open');
  els.drawer.setAttribute('aria-hidden', 'true');
  els.backdrop.classList.remove('open');
}

function refreshDrawer(){
  const q = els.searchInput.value || '';
  let list = store.searchConversations(q);
  if (!showArchived) list = list.filter(c => !c.archived);
  els.convList.innerHTML = '';

  if (!list.length){
    const d = document.createElement('div');
    d.className = 'drawer-group';
    d.textContent = q ? 'No matches' : (showArchived ? 'No conversations' : 'No active conversations');
    els.convList.appendChild(d);
    return;
  }

  const groups = [
    { label: 'Pinned', items: list.filter(c => c.pinned && !c.archived) },
    { label: showArchived ? 'All' : 'Recent', items: list.filter(c => !c.pinned && !c.archived) },
    { label: 'Archived', items: list.filter(c => c.archived), archived: true }
  ];

  for (const g of groups){
    if (g.archived && !showArchived) continue;
    if (!g.items.length) continue;
    const h = document.createElement('div');
    h.className = 'drawer-group';
    h.textContent = g.label;
    els.convList.appendChild(h);

    for (const c of g.items){
      const item = document.createElement('div');
      item.className = 'conv-item' + (currentConv && currentConv.id === c.id ? ' active' : '');
      item.tabIndex = 0;

      const top = document.createElement('div');
      top.className = 'ci-top';
      if (c.pinned){
        const pin = document.createElement('span'); pin.className = 'pin-mark'; pin.textContent = '★';
        top.appendChild(pin);
      }
      const title = document.createElement('span'); title.className = 'ci-title'; title.textContent = c.title || 'Untitled';
      top.appendChild(title);

      const actions = document.createElement('div');
      actions.className = 'ci-actions';
      const mk = (label, cls, title, fn) => {
        const b = document.createElement('button');
        b.className = 'ci-btn ' + (cls || '');
        b.textContent = label; b.title = title;
        b.type = 'button';
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        return b;
      };
      actions.appendChild(mk(c.pinned ? '☆' : '★', '', 'Pin', () => { store.togglePin(c.id); refreshDrawer(); if (currentConv && currentConv.id === c.id) { /* title unchanged */ } }));
      actions.appendChild(mk('✎', '', 'Rename', () => {
        const n = prompt('Rename conversation:', c.title || '');
        if (n !== null && n.trim()){
          store.renameConversation(c.id, n);
          if (currentConv && currentConv.id === c.id){ currentConv = store.getConversation(c.id); updateTitle(); }
          refreshDrawer();
        }
      }));
      actions.appendChild(mk(c.archived ? '↩' : '⤓', '', c.archived ? 'Unarchive' : 'Archive', () => {
        store.toggleArchive(c.id);
        if (currentConv && currentConv.id === c.id && !c.archived){}
        refreshDrawer();
      }));
      actions.appendChild(mk('✕', 'danger', 'Delete', () => {
        if (confirm('Delete this conversation?')){
          store.deleteConversation(c.id);
          if (currentConv && currentConv.id === c.id){
            const all = store.getConversations();
            if (all.length) openConversation(all[0].id); else newConversation();
          }
          refreshDrawer();
        }
      }));
      top.appendChild(actions);
      item.appendChild(top);

      const meta = document.createElement('div');
      meta.className = 'ci-meta';
      const d = new Date(c.updatedAt || c.createdAt || Date.now());
      meta.textContent = (c.messages ? c.messages.length : 0) + ' messages · ' + d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
      item.appendChild(meta);

      item.addEventListener('click', () => openConversation(c.id));
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openConversation(c.id); }
      });
      els.convList.appendChild(item);
    }
  }
}

// ---------- input auto-grow ----------
function autoGrow(){
  els.input.style.height = 'auto';
  els.input.style.height = Math.min(els.input.scrollHeight, 130) + 'px';
}

// ---------- mic (SpeechRecognition + audio analyser) ----------
async function startMic(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR){
    toast('Speech recognition is not supported in this browser. Use Chrome or Edge.', true);
    return;
  }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = audioCtx.createMediaStreamSource(micStream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    const loop = () => {
      if (!listening){ state.audioLevel = 0; return; }
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++){
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      state.audioLevel = clamp(rms * 3.2, 0, 1);
      audioRaf = requestAnimationFrame(loop);
    };
    loop();
  } catch(e){
    // mic permission denied or no device: still allow speech recognition to try
    audioCtx = null; analyser = null;
  }

  recognizer = new SR();
  recognizer.lang = 'fa-IR';
  recognizer.interimResults = true;
  recognizer.continuous = false;
  listening = true;
  els.btnMic.classList.add('listening');
  els.listenIndicator.hidden = false;
  setAiState('listening');

  let finalText = '';
  recognizer.onresult = (ev) => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++){
      const r = ev.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    els.input.value = (finalText + interim).trim();
    autoGrow();
  };
  recognizer.onerror = (ev) => {
    console.warn('speech error', ev.error);
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed'){
      toast('Microphone permission was denied.', true);
    }
  };
  recognizer.onend = () => {
    stopMic(false);
    if (els.input.value.trim()) sendMessage();
  };
  try { recognizer.start(); } catch(e){ stopMic(false); }
}

function stopMic(abortRecog){
  listening = false;
  cancelAnimationFrame(audioRaf);
  state.audioLevel = 0;
  els.btnMic.classList.remove('listening');
  els.listenIndicator.hidden = true;
  if (abortRecog && recognizer){ try { recognizer.abort(); } catch(e){} }
  recognizer = null;
  if (micStream){ micStream.getTracks().forEach(t => t.stop()); micStream = null; }
  if (audioCtx){ try { audioCtx.close(); } catch(e){} audioCtx = null; analyser = null; }
  if (!busy) setAiState('idle');
}

function toggleMic(){
  if (listening) stopMic(true);
  else startMic();
}

// ---------- event wiring ----------
els.composer.addEventListener('submit', (e) => { e.preventDefault(); sendMessage(); });
els.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey){
    e.preventDefault();
    if (busy){ return; }
    sendMessage();
  }
});
els.input.addEventListener('input', autoGrow);
els.btnMic.addEventListener('click', toggleMic);
els.btnNew.addEventListener('click', newConversation);
els.btnHistory.addEventListener('click', openDrawer);
els.btnCloseDrawer.addEventListener('click', closeDrawer);
els.backdrop.addEventListener('click', closeDrawer);
els.searchInput.addEventListener('input', refreshDrawer);
els.btnArchivedToggle.addEventListener('click', () => {
  showArchived = !showArchived;
  els.btnArchivedToggle.textContent = showArchived ? 'Hide archived' : 'Show archived';
  refreshDrawer();
});
els.modelSelect.addEventListener('change', () => {
  model = els.modelSelect.value;
  if (provider === 'groq'){ groqModel = model; localStorage.setItem('jarvis_groq_model', model); }
  else localStorage.setItem('jarvis_model', model);
});
els.btnVoice.addEventListener('click', () => {
  ttsOn = !ttsOn;
  els.btnVoice.setAttribute('aria-pressed', String(ttsOn));
  els.btnVoice.textContent = ttsOn ? '🔊' : '🔇';
  if (!ttsOn && 'speechSynthesis' in window) window.speechSynthesis.cancel();
});

// ---------- settings modal ----------
function openSettings(){
  els.groqKey.value = groqKey || '';
  els.groqModel.innerHTML = '';
  if (groqModel){
    const o = document.createElement('option'); o.value = groqModel; o.textContent = groqModel; els.groqModel.appendChild(o);
  }
  els.groqStatus.textContent = '';
  els.groqStatus.className = '';
  updateProviderUI();
  els.settingsModal.classList.add('open');
  els.settingsModal.setAttribute('aria-hidden', 'false');
  els.settingsBackdrop.classList.add('open');
}
function closeSettings(){
  els.settingsModal.classList.remove('open');
  els.settingsModal.setAttribute('aria-hidden', 'true');
  els.settingsBackdrop.classList.remove('open');
}
function updateProviderUI(){
  els.providerSeg.querySelectorAll('button').forEach(b => {
    b.classList.toggle('active', b.dataset.provider === provider);
  });
  els.groqFields.classList.toggle('show', provider === 'groq');
}
els.btnSettings.addEventListener('click', openSettings);
els.btnCloseSettings.addEventListener('click', closeSettings);
els.settingsBackdrop.addEventListener('click', closeSettings);
els.providerSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-provider]');
  if (!b) return;
  provider = b.dataset.provider;
  updateProviderUI();
});
els.btnGroqFetch.addEventListener('click', async () => {
  const key = els.groqKey.value.trim();
  if (!key){
    els.groqStatus.textContent = 'Enter your Groq API key first.';
    els.groqStatus.className = 'err';
    return;
  }
  els.groqStatus.textContent = 'Loading models…';
  els.groqStatus.className = '';
  try {
    const names = await listGroqModels(key);
    els.groqModel.innerHTML = '';
    for (const n of names){
      const o = document.createElement('option'); o.value = n; o.textContent = n;
      els.groqModel.appendChild(o);
    }
    els.groqStatus.textContent = names.length + ' models loaded.';
    els.groqStatus.className = 'ok';
  } catch(err){
    els.groqStatus.textContent = 'Error: ' + (err.message || err);
    els.groqStatus.className = 'err';
  }
});
els.btnSettingsSave.addEventListener('click', () => {
  groqKey = els.groqKey.value.trim();
  if (els.groqModel.value) groqModel = els.groqModel.value;
  if (provider === 'groq'){
    if (!groqKey){
      els.groqStatus.textContent = 'Groq API key is required.';
      els.groqStatus.className = 'err';
      return;
    }
    if (!groqModel){
      els.groqStatus.textContent = 'Load models and pick one first.';
      els.groqStatus.className = 'err';
      return;
    }
  }
  localStorage.setItem('jarvis_provider', provider);
  localStorage.setItem('jarvis_groq_key', groqKey);
  localStorage.setItem('jarvis_groq_model', groqModel);
  closeSettings();
  toast('Settings saved. Provider: ' + (provider === 'groq' ? 'Groq' : 'Ollama'));
  refreshModels();
});

// keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey){
    if (e.key.toLowerCase() === 'n'){ e.preventDefault(); newConversation(); }
    if (e.key.toLowerCase() === 'h'){ e.preventDefault(); openDrawer(); }
  }
  if (e.key === 'Escape'){
    if (els.drawer.classList.contains('open')) closeDrawer();
    else if (busy) stopGeneration();
  }
});

// ---------- boot ----------
function boot(){
  initReducedMotion();
  initParallax();
  initBoard();
  initEmblem();
  initWaveform();
  initCore();
  initGlobe();
  initSpark();
  initMonitor();
  initClockWeather();

  // load conversations
  const all = store.getConversations();
  const savedId = store.getCurrentId();
  let conv = savedId ? store.getConversation(savedId) : null;
  if (!conv) conv = all.length ? all[0] : store.createConversation('New conversation');
  currentConv = conv;
  store.setCurrentId(conv.id);
  updateTitle();
  renderMessages();

  // load provider settings
  provider = localStorage.getItem('jarvis_provider') || 'ollama';
  groqKey = localStorage.getItem('jarvis_groq_key') || '';
  groqModel = localStorage.getItem('jarvis_groq_model') || '';
  updateProviderUI();

  // models + connection
  refreshModels();
  setInterval(refreshModels, 20000);
  pingOllama().then(ok => { if (!ok) setOnline(false); });

  // initial button state
  els.btnVoice.setAttribute('aria-pressed', 'true');
  autoGrow();
  els.input.focus();

  // stop generation on unload
  window.addEventListener('beforeunload', () => { if (abortCtl) abortCtl.abort(); });
}

boot();
