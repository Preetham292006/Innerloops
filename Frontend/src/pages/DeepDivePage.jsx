import { useState, useRef, useEffect, useCallback } from 'react'
import Markdown from 'react-markdown'
import PreviewBanner from '../components/PreviewBanner'
import { api, classifyRequestError, isPreviewMode, subscribePreviewMode } from '../api'

function formatSessionLabel(index, total) {
  if (index === 0) return 'LATEST'
  if (index === 1) return 'PREVIOUS'
  return `SESSION ${total - index}`
}

function formatSessionDate(iso) {
  if (!iso) return 'Session'
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return 'Session'
  }
}

export default function DeepDivePage() {
  const [sessions, setSessions] = useState([])
  const [activeSessionId, setActiveSessionId] = useState(null)
  const [endedSessions, setEndedSessions] = useState(new Set())
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [olliePendingSession, setOlliePendingSession] = useState(null)
  const [error, setError] = useState(null)
  const [previewMode, setPreviewMode] = useState(() => isPreviewMode())
  const [imageFile, setImageFile] = useState(null)   // File object for preview URL
  const [imageB64, setImageB64] = useState(null)     // base64 string for sending
  const [isDragging, setIsDragging] = useState(false)
  const messagesEndRef = useRef(null)
  const fileInputRef = useRef(null)
  const dragCounterRef = useRef(0)
  const didInitRef = useRef(false)

  const isSessionEnded = endedSessions.has(activeSessionId)

  useEffect(() => subscribePreviewMode(setPreviewMode), [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, olliePendingSession])

  // Load past sessions list
  const loadSessions = useCallback(async () => {
    try {
      const list = await api.listSessions()
      setSessions(list)
      return list
    } catch (e) {
      console.error('Failed to load sessions', e)
      setError(classifyRequestError(e, 'The backend is unavailable. Start FastAPI on port 8000.'))
      return []
    }
  }, [])

  // Load messages for a given session
  const loadMessages = useCallback(async (sessionId) => {
    try {
      const msgs = await api.getMessages(sessionId)
      setMessages(msgs.map((m, i) => ({ ...m, id: i })))
      setActiveSessionId(sessionId)
    } catch (e) {
      console.error('Failed to load messages', e)
    }
  }, [])

  // End the active session and kick off background summarisation
  const handleEndSession = useCallback(async () => {
    if (!activeSessionId || endedSessions.has(activeSessionId)) return
    try {
      await api.endSession(activeSessionId)
      setEndedSessions((prev) => new Set(prev).add(activeSessionId))
    } catch (e) {
      console.error('Failed to end session', e)
    }
  }, [activeSessionId, endedSessions])

  // Create a brand new session (ends the current one first if it has messages)
  const createNewSession = useCallback(async (starter) => {
    setError(null)
    try {
      if (activeSessionId && messages.some((m) => m.role === 'user') && !endedSessions.has(activeSessionId)) {
        await api.endSession(activeSessionId)
        setEndedSessions((prev) => new Set(prev).add(activeSessionId))
      }
      if (starter) {
        // Starter is Ollie's opening message — show it immediately
        setLoading(false)
        setMessages([{ id: Date.now(), role: 'assistant', content: starter }])
        const session = await api.createSession(starter)
        await loadSessions()
        await loadMessages(session.id)
      } else {
        setLoading(true)
        const session = await api.createSession()
        await loadSessions()
        await loadMessages(session.id)
        setLoading(false)
      }
    } catch (e) {
      setLoading(false)
      setError(classifyRequestError(e, 'Could not start a new session. Is the backend running?'))
    }
  }, [activeSessionId, messages, endedSessions, loadSessions, loadMessages])

  // On mount: load sessions, pick most recent or create new
  // Also handles a pending starter set by HomePage ripple buttons
  useEffect(() => {
    if (didInitRef.current) return
    didInitRef.current = true

    async function init() {
      setLoading(true)
      const pending = sessionStorage.getItem('pendingStarter')
      sessionStorage.removeItem('pendingStarter')
      const forceNew = sessionStorage.getItem('pendingNewSession')
      sessionStorage.removeItem('pendingNewSession')

      const list = await loadSessions()
      if (pending) {
        await createNewSession(pending)
      } else if (forceNew || list.length === 0) {
        await createNewSession()
      } else {
        await loadMessages(list[0].id)
      }
      setLoading(false)
    }
    init()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const toBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  const handleImageSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageFile(file)
    setImageB64(await toBase64(file))
    // Reset the input so the same file can be re-selected
    e.target.value = ''
  }

  const clearImage = () => {
    setImageFile(null)
    setImageB64(null)
  }

  const handleDragEnter = (e) => {
    e.preventDefault()
    dragCounterRef.current += 1
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    dragCounterRef.current -= 1
    if (dragCounterRef.current === 0) setIsDragging(false)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
  }

  const handleDrop = async (e) => {
    e.preventDefault()
    dragCounterRef.current = 0
    setIsDragging(false)
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'))
    if (!file) return
    setImageFile(file)
    setImageB64(await toBase64(file))
  }

  const handleSend = async () => {
    const text = input.trim()
    if ((!text && !imageB64) || olliePendingSession || !activeSessionId) return

    const sendToSession = activeSessionId
    const userMsg = { id: Date.now(), role: 'user', content: text, image_b64: imageB64 }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    clearImage()
    setOlliePendingSession(sendToSession)
    setError(null)

    try {
      const reply = await api.sendMessage(sendToSession, text, imageB64)
      setMessages((prev) => [...prev, { id: Date.now() + 1, ...reply }])
      await loadSessions()
    } catch (e) {
      setError(classifyRequestError(e, 'Ollie is offline — please check Ollama and the backend.'))
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id))
      setInput(text)
    } finally {
      setOlliePendingSession(null)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <main className="flex-grow flex pt-16 h-screen overflow-hidden">
      {/* Left Sidebar */}
      <aside className="hidden md:flex flex-col w-80 bg-surface-container-low/60 backdrop-blur-md">
        <div className="p-6 flex flex-col h-full">
          <h2 className="font-headline font-bold text-lg mb-6 text-on-surface">Past Conversations</h2>

          {sessions.length === 0 && !loading && (
            <p className="text-sm text-on-surface-variant px-1">No sessions yet.</p>
          )}

          <div className="space-y-4 overflow-y-auto flex-grow pr-2">
            {sessions.map((session, i) => (
              <div
                key={session.id}
                onClick={() => loadMessages(session.id)}
                className={`p-4 rounded-xl cursor-pointer group transition-all ${activeSessionId === session.id
                  ? 'bg-surface-container-lowest shadow-sm border-l-4 border-primary'
                  : 'bg-surface-container/40 hover:bg-surface-container-lowest'
                  }`}
              >
                <p className={`text-xs font-label font-semibold mb-1 ${activeSessionId === session.id ? 'text-primary' : 'text-outline'}`}>
                  {formatSessionLabel(i, sessions.length)}
                </p>
                <h3 className="font-headline font-semibold text-sm line-clamp-1 group-hover:text-primary">
                  {formatSessionDate(session.created_at)}
                </h3>
                <p className="text-xs text-on-surface-variant mt-1">
                  {session.message_count} {session.message_count === 1 ? 'message' : 'messages'}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-6">
            <button
              onClick={() => createNewSession()}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-primary-container text-on-primary-container font-headline font-bold rounded-xl hover:bg-primary-container/80 transition-all active:scale-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined">add_reaction</span>
              New Conversation
            </button>
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <section className="flex-grow flex flex-col relative bg-surface-bright">
        {/* Mobile header */}
        <div className="md:hidden flex items-center p-4 border-b border-surface-container">
          <button className="material-symbols-outlined text-primary mr-3">menu</button>
          <h1 className="font-headline font-bold text-on-surface">Deep Dive Session</h1>
        </div>

        {/* Preview mode banner */}
        {previewMode && <PreviewBanner className="mx-6 mt-4" />}

        {/* Error banner */}
        {error && !previewMode && (
          <div className="mx-6 mt-4 px-4 py-3 bg-error-container text-on-error-container rounded-xl text-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-base">warning</span>
            {error}
            <button onClick={() => setError(null)} className="ml-auto material-symbols-outlined text-base">close</button>
          </div>
        )}

        {/* Loading overlay */}
        {loading && (
          <div className="flex-grow flex items-center justify-center">
            <div className="flex flex-col items-center gap-4 opacity-50">
              <span className="material-symbols-outlined text-4xl text-primary animate-spin">progress_activity</span>
              <p className="text-on-surface-variant text-sm">Loading...</p>
            </div>
          </div>
        )}

        {/* Messages */}
        {!loading && (
          <div className="flex-grow overflow-y-auto px-6 md:pl-12 md:pr-24 pt-8 pb-2 space-y-8">
            {/* Welcome intro */}
            <div className="flex flex-col items-center justify-center text-center max-w-2xl mx-auto mb-16 opacity-40">
              <div className="w-20 h-20 rounded-full bg-secondary-container/30 mb-4 flex items-center justify-center">
                <img src="/ollie-icon.png" alt="Ollie" className="w-12 h-12 object-contain" />
              </div>
              <h2 className="font-headline text-2xl font-bold tracking-tight text-on-surface mb-2">
                Dive in — Ollie is listening.
              </h2>
            </div>

            {messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex flex-col max-w-4xl gap-3">
                  {msg.image_b64 && (
                    <img
                      src={`data:image/jpeg;base64,${msg.image_b64}`}
                      alt="attached"
                      className="max-w-xs max-h-64 rounded-2xl object-cover border border-outline-variant/30"
                    />
                  )}
                  {msg.content && (
                    <div className="text-on-surface leading-relaxed text-xl font-normal">{msg.content}</div>
                  )}
                </div>
              ) : (
                <div key={msg.id} className="flex flex-col max-w-4xl relative pl-6 border-l-2 border-primary/30 space-y-6">
                  <div className="text-primary leading-relaxed text-xl font-normal">
                    <Markdown>{msg.content}</Markdown>
                  </div>
                </div>
              )
            )}

            {/* Ollie typing indicator */}
            {olliePendingSession === activeSessionId && (
              <div className="flex flex-col max-w-4xl relative pl-6 border-l-2 border-primary/30">
                <div className="flex gap-1 items-center h-8">
                  <span className="w-2 h-2 bg-primary/50 rounded-full animate-bounce [animation-delay:0ms]" />
                  <span className="w-2 h-2 bg-primary/50 rounded-full animate-bounce [animation-delay:150ms]" />
                  <span className="w-2 h-2 bg-primary/50 rounded-full animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Input Area */}
        <div className="px-6 md:pl-12 md:pr-24 pb-4 pt-2">
          <div
            className={`max-w-4xl mx-auto bg-surface-container-lowest border rounded-3xl p-4 shadow-sm relative transition-colors ${isDragging ? 'border-primary bg-primary/5' : 'border-outline-variant/50'}`}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            {isDragging && (
              <div className="absolute inset-0 rounded-3xl flex items-center justify-center pointer-events-none z-10">
                <div className="flex flex-col items-center gap-2 text-primary">
                  <span className="material-symbols-outlined text-4xl">image</span>
                  <span className="text-sm font-label font-semibold">Drop image here</span>
                </div>
              </div>
            )}
            <div className={`flex flex-col gap-3 ${isDragging ? 'opacity-30 pointer-events-none' : ''}`}>
              {/* Image preview */}
              {imageFile && (
                <div className="relative w-fit">
                  <img
                    src={URL.createObjectURL(imageFile)}
                    alt="preview"
                    className="max-w-[160px] max-h-[120px] rounded-xl object-cover border border-outline-variant/40"
                  />
                  <button
                    onClick={clearImage}
                    className="absolute -top-2 -right-2 w-5 h-5 bg-surface-container text-on-surface-variant rounded-full flex items-center justify-center hover:bg-error-container hover:text-on-error-container transition-colors shadow-sm"
                  >
                    <span className="material-symbols-outlined text-xs leading-none">close</span>
                  </button>
                </div>
              )}

              <textarea
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  e.target.style.height = 'auto'
                  e.target.style.height = `${e.target.scrollHeight}px`
                }}
                onKeyDown={handleKeyDown}
                disabled={olliePendingSession || loading || !activeSessionId || isSessionEnded}
                rows={1}
                className="w-full bg-transparent border-none focus:ring-0 outline-none text-on-surface text-xl placeholder:text-outline/30 resize-none overflow-hidden px-0 disabled:opacity-50"
                placeholder={isSessionEnded ? "This session has ended." : olliePendingSession === activeSessionId ? "Ollie is typing..." : "Type your reflection..."}
              />

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {/* Hidden file input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={olliePendingSession || loading || !activeSessionId || isSessionEnded}
                    title="Attach image"
                    className="w-9 h-9 flex items-center justify-center rounded-full text-outline hover:bg-surface-container hover:text-on-surface transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-xl">attach_file</span>
                  </button>
                  {isSessionEnded ? (
                    <span className="text-xs text-primary/60 font-label flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">auto_awesome</span>
                      Ollie is reflecting…
                    </span>
                  ) : (
                    <>
                      <span className="text-xs text-outline/40 font-label">
                        {activeSessionId ? 'Session active' : 'Starting session...'}
                      </span>
                      {activeSessionId && messages.some((m) => m.role === 'user') && (
                        <button
                          onClick={handleEndSession}
                          disabled={olliePendingSession || loading}
                          title="Wrap up this session"
                          className="text-xs font-label font-semibold text-primary/70 hover:text-primary bg-primary/8 hover:bg-primary/15 border border-primary/20 hover:border-primary/40 rounded-full px-3 py-1 flex items-center gap-1 transition-all active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <span className="material-symbols-outlined text-sm">check_circle</span>
                          Wrap up
                        </button>
                      )}
                    </>
                  )}
                </div>
                <button
                  onClick={handleSend}
                  disabled={olliePendingSession || loading || !activeSessionId || (!input.trim() && !imageB64) || isSessionEnded}
                  className="w-12 h-12 bg-primary/10 text-primary flex items-center justify-center rounded-full hover:bg-primary/20 active:scale-95 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-2xl">send</span>
                </button>
              </div>
            </div>
          </div>
          <p className="text-center text-[10px] text-outline/30 mt-4">
            Innerloops • Mindful Reflection Space
          </p>
        </div>
      </section>
    </main>
  )
}
