import { previewApi, isPreviewMode, setPreviewMode, subscribePreviewMode } from './preview'

// In dev (Vite proxy) → '/api'. In Electron production build → 'http://localhost:8000'.
// In static hosting (e.g., Vercel) with no VITE_API_BASE, fall back cleanly to Preview Mode.
const HAS_CONFIGURED_API = Boolean(import.meta.env.VITE_API_BASE)
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const FORCE_PREVIEW = import.meta.env.PROD && !HAS_CONFIGURED_API

if (FORCE_PREVIEW) {
  setPreviewMode(true)
}

export { isPreviewMode, subscribePreviewMode }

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

function shouldFallbackToPreview(error) {
  if (!error) return false
  if (error.kind === 'backend_unavailable' || error.kind === 'non_json_response') return true
  if (error.status === 502 || error.status === 503 || error.status === 504) return true
  return false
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

    const contentType = res.headers.get('content-type') || ''

    if (!res.ok) {
      let data = null
      const text = await res.text()
      try { data = JSON.parse(text) } catch {}
      const message = data?.detail || text || `${res.status} ${res.statusText}`
      const isMissingBackend = (res.status === 404 && !contentType.includes('application/json')) || res.status >= 502
      throw Object.assign(new Error(message), {
        status: res.status,
        data,
        kind: isMissingBackend ? 'backend_unavailable' : res.status >= 500 ? 'server_error' : 'request_error',
      })
    }

    if (!contentType.includes('application/json')) {
      // Static hosts (e.g., SPA rewrite rules) return HTML instead of API JSON
      throw Object.assign(new Error('Backend API endpoint returned non-JSON content.'), {
        kind: 'non_json_response',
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

async function callWithPreview(fallbackFn, liveFn) {
  if (FORCE_PREVIEW || isPreviewMode()) {
    setPreviewMode(true)
    return fallbackFn()
  }
  try {
    return await liveFn()
  } catch (error) {
    if (shouldFallbackToPreview(error)) {
      setPreviewMode(true)
      return fallbackFn()
    }
    throw error
  }
}

export const api = {
  health: () =>
    callWithPreview(
      () => previewApi.health(),
      () => request('GET', '/health', undefined, 5000)
    ),

  // Sessions
  listSessions: () =>
    callWithPreview(
      () => previewApi.listSessions(),
      () => request('GET', '/sessions/')
    ),
  createSession: (starter) =>
    callWithPreview(
      () => previewApi.createSession(starter),
      () => request('POST', '/sessions/', { starter: starter ?? null })
    ),
  getMessages: (sessionId) =>
    callWithPreview(
      () => previewApi.getMessages(sessionId),
      () => request('GET', `/sessions/${sessionId}/messages`)
    ),
  sendMessage: (sessionId, content, imageB64 = null) =>
    callWithPreview(
      () => previewApi.sendMessage(sessionId, content, imageB64),
      () => request('POST', `/sessions/${sessionId}/messages`, {
        content,
        ...(imageB64 ? { image_b64: imageB64 } : {}),
      })
    ),
  endSession: (sessionId) =>
    callWithPreview(
      () => previewApi.endSession(sessionId),
      () => request('POST', `/sessions/${sessionId}/end`)
    ),

  // Starters
  getStarters: () =>
    callWithPreview(
      () => previewApi.getStarters(),
      () => request('GET', '/starters/')
    ),

  // Profile
  getProfile: () =>
    callWithPreview(
      () => previewApi.getProfile(),
      () => request('GET', '/profile/')
    ),
  getPeople: () =>
    callWithPreview(
      () => previewApi.getPeople(),
      () => request('GET', '/profile/people')
    ),
  getIntrospection: () =>
    callWithPreview(
      () => previewApi.getIntrospection(),
      () => request('GET', '/profile/introspection')
    ),
  // 10-minute (600,000 ms) timeout to support longitudinal multi-session LLM synthesis on local CPU
  createIntrospection: () =>
    callWithPreview(
      () => previewApi.createIntrospection(),
      () => request('POST', '/profile/introspection', null, 600000)
    ),
}
