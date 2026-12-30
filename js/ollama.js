// Minimal Ollama client (local, free)
export const OLLAMA_BASE = 'http://127.0.0.1:11434';

export async function listModels(){
  const res = await fetch(OLLAMA_BASE + '/api/tags', { cache: 'no-store' });
  if (!res.ok) throw new Error('Ollama HTTP ' + res.status);
  const data = await res.json();
  return (data.models || []).map(m => m.name).filter(Boolean);
}

export function pingOllama(){
  return fetch(OLLAMA_BASE + '/api/tags', { cache: 'no-store' })
    .then(r => r.ok)
    .catch(() => false);
}

/**
 * Stream a chat completion.
 * @param {object} opts { model, messages, signal, onToken(text), onDone(full), onError(err) }
 */
export async function streamChat(opts){
  const { model, messages, signal, onToken, onDone, onError } = opts;
  let acc = '';
  try {
    const res = await fetch(OLLAMA_BASE + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: true,
        options: { temperature: 0.7 }
      })
    });
    if (!res.ok){
      let detail = '';
      try { detail = await res.text(); } catch(e){}
      throw new Error('Ollama HTTP ' + res.status + (detail ? ' — ' + detail.slice(0, 200) : ''));
    }
    if (!res.body) throw new Error('Streaming not supported by this browser');

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true){
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines){
        if (!line.trim()) continue;
        let obj;
        try { obj = JSON.parse(line); } catch(e){ continue; }
        if (obj.error) throw new Error(obj.error);
        const tok = obj.message && obj.message.content;
        if (tok){
          acc += tok;
          if (onToken) onToken(tok, acc);
        }
      }
    }
    if (onDone) onDone(acc);
    return acc;
  } catch(err){
    if (err && err.name === 'AbortError'){
      if (onDone) onDone(acc);
      return acc;
    }
    if (onError) onError(err);
    throw err;
  }
}
