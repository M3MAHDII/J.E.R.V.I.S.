// Groq client (OpenAI-compatible, free tier)
export const GROQ_BASE = 'https://api.groq.com/openai/v1';

export async function listGroqModels(apiKey){
  const res = await fetch(GROQ_BASE + '/models', {
    headers: { 'Authorization': 'Bearer ' + apiKey },
    cache: 'no-store'
  });
  if (!res.ok){
    let d = ''; try { d = await res.text(); } catch(e){}
    throw new Error('Groq HTTP ' + res.status + (d ? ' — ' + d.slice(0, 200) : ''));
  }
  const data = await res.json();
  const ids = (data.data || []).map(m => m.id).filter(Boolean);
  // Prefer chat-capable models; filter out audio/vision-only-ish and whisper/tts
  const filtered = ids.filter(id => !/whisper|tts|guard|embed/i.test(id));
  return filtered.length ? filtered : ids;
}

/**
 * Stream a chat completion from Groq.
 * @param {object} opts { apiKey, model, messages, signal, onToken, onDone, onError }
 */
export async function streamGroqChat(opts){
  const { apiKey, model, messages, signal, onToken, onDone, onError } = opts;
  let acc = '';
  try {
    const res = await fetch(GROQ_BASE + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      signal,
      body: JSON.stringify({
        model,
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        stream: true,
        temperature: 0.7
      })
    });
    if (!res.ok){
      let detail = '';
      try { detail = await res.text(); } catch(e){}
      throw new Error('Groq HTTP ' + res.status + (detail ? ' — ' + detail.slice(0, 300) : ''));
    }
    if (!res.body) throw new Error('Streaming not supported by this browser');

    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true){
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      // SSE: split on double newline for events; but also handle line by line
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const rawLine of lines){
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        let obj;
        try { obj = JSON.parse(payload); } catch(e){ continue; }
        if (obj.error){
          const msg = obj.error.message || JSON.stringify(obj.error);
          throw new Error(msg);
        }
        const choice = obj.choices && obj.choices[0];
        if (choice && choice.delta && choice.delta.content){
          const tok = choice.delta.content;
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
