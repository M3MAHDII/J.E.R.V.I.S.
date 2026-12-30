// Conversation persistence + management (localStorage)
const KEY = 'jarvis_conversations_v1';
const CUR_KEY = 'jarvis_current_conv_v1';

function uid(){
  return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

let cache = null;

function load(){
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) cache = parsed;
    else cache = [];
  } catch(e){ cache = []; }
  return cache;
}

function persist(){
  try { localStorage.setItem(KEY, JSON.stringify(load())); } catch(e){ console.warn('persist failed', e); }
}

export function getConversations(){
  return load().slice().sort((a, b) => {
    if (!!b.pinned !== !!a.pinned) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

export function getConversation(id){
  return load().find(c => c.id === id) || null;
}

export function createConversation(title){
  const now = Date.now();
  const conv = {
    id: uid(),
    title: title || 'New conversation',
    messages: [],
    createdAt: now,
    updatedAt: now,
    pinned: false,
    archived: false
  };
  load().push(conv);
  persist();
  return conv;
}

export function deleteConversation(id){
  const arr = load();
  const i = arr.findIndex(c => c.id === id);
  if (i >= 0){ arr.splice(i, 1); persist(); return true; }
  return false;
}

export function renameConversation(id, title){
  const c = getConversation(id);
  if (!c) return false;
  c.title = (title || '').trim() || 'Untitled';
  c.updatedAt = Date.now();
  persist();
  return true;
}

export function togglePin(id){
  const c = getConversation(id);
  if (!c) return false;
  c.pinned = !c.pinned;
  persist();
  return c.pinned;
}

export function toggleArchive(id){
  const c = getConversation(id);
  if (!c) return false;
  c.archived = !c.archived;
  persist();
  return c.archived;
}

export function addMessage(id, role, content){
  const c = getConversation(id);
  if (!c) return null;
  const msg = { role, content, ts: Date.now() };
  c.messages.push(msg);
  c.updatedAt = Date.now();
  // auto title from first user message
  if (c.title === 'New conversation'){
    const firstUser = c.messages.find(m => m.role === 'user');
    if (firstUser && firstUser.content){
      c.title = firstUser.content.replace(/\s+/g, ' ').trim().slice(0, 48);
    }
  }
  persist();
  return msg;
}

export function updateLastAssistant(id, content){
  const c = getConversation(id);
  if (!c) return null;
  for (let i = c.messages.length - 1; i >= 0; i--){
    if (c.messages[i].role === 'assistant'){
      c.messages[i].content = content;
      c.updatedAt = Date.now();
      persist();
      return c.messages[i];
    }
  }
  return addMessage(id, 'assistant', content);
}

export function searchConversations(query){
  const q = (query || '').trim().toLowerCase();
  const all = getConversations();
  if (!q) return all;
  return all.filter(c => {
    if ((c.title || '').toLowerCase().includes(q)) return true;
    return c.messages.some(m => (m.content || '').toLowerCase().includes(q));
  });
}

export function getCurrentId(){
  try { return localStorage.getItem(CUR_KEY); } catch(e){ return null; }
}
export function setCurrentId(id){
  try { localStorage.setItem(CUR_KEY, id || ''); } catch(e){}
}
