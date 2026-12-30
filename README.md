# J.A.R.V.I.S. — Command Interface

A cinematic, fully interactive AI assistant interface: futuristic motherboard background, 3D glass command panel, holographic emblem, animated modules, conversation history, and streaming chat via **Ollama (local)** or **Groq (free cloud API)**.

## Run locally

1. Install [Ollama](https://ollama.com) and pull a model:
   ```
   ollama pull qwen2.5:7b
   ```
2. Double-click `start.bat` (Windows). It serves this folder on http://localhost:5500/ and opens the browser.
3. Or manually:
   ```
   python -m http.server 5500
   ```
   then open http://localhost:5500/.

## Use Groq (free, stronger models)

1. Get a free API key at https://console.groq.com/keys
2. Open the UI, click **⚙**, choose **Groq (cloud)**, paste the key, click **Load models**, pick a model (e.g. `llama-3.3-70b-versatile`), and **Save**.

The key is stored only in your browser's localStorage.

## Publish on GitHub Pages

1. Upload the contents of this folder to the root of a public GitHub repository (not the folder itself).
2. Repository **Settings → Pages → Deploy from a branch → main → / (root) → Save**.
3. Wait for the **Actions** workflow `pages build and deployment` to turn green.
4. Open `https://<username>.github.io/<repo>/`.

Note: Ollama runs on your own machine and is not available to visitors of a public site. Visitors should use Groq with their own key (⚙ → Groq).

## Features

- **AI states**: IDLE / LISTENING / THINKING / RESPONDING / ERROR
- **Voice**: microphone input (Web Speech API, Persian) + spoken replies (speechSynthesis)
- **Chat**: streaming, typewriter effect, new conversation, history, search, rename, pin, archive, delete
- **Modules**: system monitor waveform, energy core, global network globe, weather (Open-Meteo) + clock
- **Background**: animated PCB traces with traveling pulses, particles, parallax
- **Accessibility**: keyboard shortcuts, reduced-motion support, responsive layout

## Keyboard shortcuts

- `Enter` — send
- `Shift+Enter` — new line
- `Ctrl+N` — new conversation
- `Ctrl+H` — history
- `Esc` — close drawer / stop generation
