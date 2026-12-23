// In dev (Vite proxy) → '/api'. In Electron production build → 'http://localhost:8000'.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'

export function classifyRequestError(error, fallback = 'Ollie is offline — please check the backend and local AI service.') {
  const raw = String(error?.message ?? error ?? '')
  if (/timed out|timeout|AbortError/i.test(raw)) {
    return 'Ollie is taking a little while to reflect. Running inference on CPU can take a couple of minutes.'
  }
  if (/model.*not found|could not find model|not found.*gemma|not found.*nomic|404/i.test(raw)) {
    return 'Gemma is missing from Ollama. Pull the model with `ollama pull gemma4`.'
  }
  if (/localhost:11434|ollama.*(unavailable|not responding)|failed to fetch|fetch failed|ECONNREFUSED|connection refused/i.test(raw)) {
    return 'Ollie is offline because Ollama is not responding. Start Ollama and confirm the local model is available.'
  }
  if (/backend|Failed to fetch|NetworkError|TypeError|500|Internal Server Error/i.test(raw)) {
    return 'The backend is unavailable right now. Start the FastAPI server and try again.'
  }
  return fallback
}

async function request(method, path, body, timeoutMs = 300000) {
  const controller = new AbortController()
  // Default to 5 minutes, can be extended for long synthesis operations
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })

    if (!res.ok) {
      let data = null
      const text = await res.text()
      try { data = JSON.parse(text) } catch {}
      const message = data?.detail || text || `${res.status} ${res.statusText}`
      throw Object.assign(new Error(message), {
        status: res.status,
        data,
        kind: res.status >= 500 ? 'server_error' : 'request_error',
      })
    }

    return res.json()
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw Object.assign(new Error('Request timed out while waiting for Ollie.'), { kind: 'timeout' })
    }
    if (error instanceof TypeError) {
      throw Object.assign(new Error('Backend request failed. Is the server running?'), { kind: 'backend_unavailable' })
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
  }
}

export const api = {
  health: () => request('GET', '/health'),

  // Sessions
  listSessions: () => request('GET', '/sessions/'),
  createSession: (starter) => request('POST', '/sessions/', { starter: starter ?? null }),
  getMessages: (sessionId) => request('GET', `/sessions/${sessionId}/messages`),
  sendMessage: (sessionId, content, imageB64 = null) =>
    request('POST', `/sessions/${sessionId}/messages`, {
      content,
      ...(imageB64 ? { image_b64: imageB64 } : {}),
    }),
  endSession: (sessionId) => request('POST', `/sessions/${sessionId}/end`),

  // Starters
  getStarters: () => request('GET', '/starters/'),

  // Profile
  getProfile: () => request('GET', '/profile/'),
  getPeople: () => request('GET', '/profile/people'),
  getIntrospection: () => request('GET', '/profile/introspection'),
  // 10-minute (600,000 ms) timeout to support longitudinal multi-session LLM synthesis on local CPU
  createIntrospection: () => request('POST', '/profile/introspection', null, 600000),
}
