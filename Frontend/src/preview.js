// LocalStorage-backed interactive Preview Mode for static hosting (e.g., Vercel)
// or whenever the local FastAPI + Ollama backend is unreachable.

const SESSIONS_KEY = 'innerloops_preview_sessions_v1'
const PEOPLE_KEY = 'innerloops_preview_people_v1'

const listeners = new Set()
let previewActive = false

export function isPreviewMode() {
  return previewActive
}

export function setPreviewMode(active) {
  if (previewActive === active) return
  previewActive = active
  listeners.forEach((fn) => {
    try { fn(active) } catch { /* ignore listener errors */ }
  })
}

export function subscribePreviewMode(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const PREVIEW_STARTERS = [
  "What's one small win from this week that deserves a quiet moment of credit?",
  "Is there a thought that keeps looping in the background today?",
  "Who brought a little extra calm or energy into your orbit lately?",
  "If you could set down one pressure for the rest of today, what would it be?",
]

const OPENING_MESSAGES = [
  "Hey! How are you feeling right now?",
  "Hey there! What's on your mind today?",
  "Hi! I'm all ears — and whiskers. How has your day been unfolding?",
  "Welcome back. Want to unpack something on your mind, or just check in?",
]

const DEFAULT_PEOPLE = [
  {
    name: 'Maya',
    relationship: 'Friend',
    context: 'Shared coffee after a long week and helped bring perspective on an upcoming project.',
    mentions: 2,
  },
  {
    name: 'Arjun',
    relationship: 'Classmate',
    context: 'Collaborated on late-night study sessions before midterms.',
    mentions: 1,
  },
]

function makeSeedSessions() {
  const now = Date.now()
  return [
    {
      id: 'preview-seed-1',
      created_at: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
      messages: [
        {
          role: 'assistant',
          content: "Hey there! How's your week been flowing so far?",
        },
        {
          role: 'user',
          content: 'Honestly a bit busy with deadlines, though grabbing coffee with my friend Maya helped me reset.',
        },
        {
          role: 'assistant',
          content:
            "It sounds like you're balancing a full plate right now, and I'm otter-ly glad you carved out time to reset with Maya.\n\nWhen things get noisy, what part of your routine helps you feel most grounded again?",
        },
      ],
    },
  ]
}

function readSessions() {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch { /* fallback to seed */ }
  const seeded = makeSeedSessions()
  writeSessions(seeded)
  return seeded
}

function writeSessions(sessions) {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions))
  } catch { /* ignore storage quota errors */ }
}

function readPeople() {
  try {
    const raw = localStorage.getItem(PEOPLE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    }
  } catch { /* fallback to default */ }
  writePeople(DEFAULT_PEOPLE)
  return DEFAULT_PEOPLE
}

function writePeople(people) {
  try {
    localStorage.setItem(PEOPLE_KEY, JSON.stringify(people))
  } catch { /* ignore storage quota errors */ }
}

function capturePreviewPeople(text) {
  if (!text) return
  const pattern = /\bmy\s+(friend|best friend|brother|sister|classmate|colleague|mom|dad|mentor)\s+([A-Z][a-z]{1,24})\b/i
  const match = text.match(pattern)
  if (!match) return

  const relRaw = match[1].toLowerCase()
  const relMap = {
    friend: 'Friend',
    'best friend': 'Friend',
    brother: 'Brother',
    sister: 'Sister',
    classmate: 'Classmate',
    colleague: 'Colleague',
    mom: 'Mother',
    dad: 'Father',
    mentor: 'Mentor',
  }
  const relationship = relMap[relRaw] || relRaw.charAt(0).toUpperCase() + relRaw.slice(1)
  const rawName = match[2]
  const name = rawName.charAt(0).toUpperCase() + rawName.slice(1)

  const skip = new Set(['And', 'The', 'Who', 'Was', 'Is', 'Are', 'Today', 'Yesterday', 'Helped'])
  if (skip.has(name)) return

  const people = readPeople()
  const existing = people.find((p) => p.name.toLowerCase() === name.toLowerCase())
  if (existing) {
    existing.mentions = (existing.mentions || 1) + 1
    if (!existing.relationship) existing.relationship = relationship
  } else {
    people.push({
      name,
      relationship,
      context: 'Mentioned during your interactive preview conversation with Ollie.',
      mentions: 1,
    })
  }
  writePeople(people)
}

function generateOllieReply(userText, history) {
  const text = (userText || '').toLowerCase()
  const userTurnCount = history.filter((m) => m.role === 'user').length

  if (/\b(stress|stressed|overwhelm|anxious|anxiety|pressure|deadline|busy|panic)\b/.test(text)) {
    return "That sounds like a lot to carry all at once, and it makes complete sense to feel stretched thin right now.\n\nTaking one small breath with you — if we zoomed in on just one thing that's weighing on you most, which piece would feel lightest to untangle first?"
  }

  if (/\b(happy|great|excited|proud|good|awesome|won|passed|exam|scored|celebrat)\b/.test(text)) {
    return "I'm otter-ly glad to hear that! Moments like this deserve a proper pause instead of rushing right past them.\n\nWhat do you think helped make that happen — effort you put in, a mindset shift, or someone cheering you on?"
  }

  if (/\b(sad|low|down|hurt|lonely|heavy|cry|upset|hard day|tough)\b/.test(text)) {
    return "Thank you for trusting this space with something heavy. You don't have to force a silver lining right away — I'm all ears and whiskers right here with you.\n\nDid something specific spark this feeling today, or has it been quietly building up?"
  }

  if (/\b(tired|exhaust|burnout|burnt|sleep|drained|fatigue)\b/.test(text)) {
    return "It really sounds like your battery has been running close to empty. Rest isn't a detour from progress — it's what keeps the current moving.\n\nWhat would a gentle, guilt-free break look like for you later today?"
  }

  if (/\b(friend|friends|family|brother|sister|mom|dad|partner|colleague|orbit|team|maya|arjun)\b/.test(text)) {
    return "The people in our orbit shape so much of how we weather busy seasons — it's lovely that you're noticing those connections.\n\nWhat is it about that relationship that feels most grounding or energizing to you lately?"
  }

  if (/\b(stuck|confused|decision|decide|overthink|unsure|doubt|torn)\b/.test(text)) {
    return "Overthinking usually just means you care deeply about where you're headed. Sometimes saying both options out loud takes away half the fog.\n\nIf you weren't worried about getting it perfectly right, which direction feels a little more like *you*?"
  }

  if (/\b(hi|hello|hey|good morning|good evening)\b/.test(text) && userText.trim().length < 24) {
    return "Hey! I'm otter-ly glad you stopped by. Take your time — there's no blank page pressure here.\n\nHow is your mind feeling as you check in right now: calm, crowded, or somewhere in between?"
  }

  const fallbacks = [
    "Thanks for putting that into words — getting thoughts out of your head and onto the page often makes them much clearer to look at.\n\nAs you sit with that for a second, what part stands out as most important to you?",
    "I hear you, and I appreciate how honestly you're reflecting on this. Even noticing a pattern is a real step forward.\n\nWhat small shift or next step feels doable from right here?",
    "That's a really thoughtful thing to explore. I'm all ears — and whiskers — if you want to pull on that thread a bit more.\n\nHow does it feel looking back at how you handled it?",
  ]

  return fallbacks[(userTurnCount - 1) % fallbacks.length]
}

function buildPreviewIntrospection() {
  const sessions = readSessions()
  const people = readPeople()
  const userMessageCount = sessions.reduce(
    (sum, s) => sum + (s.messages || []).filter((m) => m.role === 'user').length,
    0
  )

  return {
    generated_at: new Date().toISOString(),
    based_on_sessions: sessions.length,
    current_feeling: 'Reflective and grounded',
    current_focus: 'Balancing busy deadlines with intentional check-ins and supportive relationships.',
    interests_hobbies: ['Mindful reflection', 'Meaningful conversations', 'Steady personal growth'],
    achievements: [
      `Checked in across ${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} (${userMessageCount} journal ${userMessageCount === 1 ? 'reflection' : 'reflections'})`,
      'Made space to pause and recharge alongside trusted friends',
    ],
    people,
    emotional_themes: [
      'Busy schedules → seeking brief resets with friends',
      'Saying thoughts aloud → greater clarity and calm',
      'Steady awareness of personal energy and limits',
    ],
    mental_health_profile:
      'In this interactive preview portrait, Innerloops highlights how brief conversational check-ins surface recurring stressors alongside the people and habits that restore balance. When running locally with FastAPI and Ollama (Gemma 4 + FAISS), this card synthesizes up to 10 real on-device session summaries.',
  }
}

export const previewApi = {
  health: async () => ({
    status: 'preview',
    ollama: { service_available: false, chat_model_available: false, embed_model_available: false },
  }),

  listSessions: async () => {
    const sessions = readSessions()
    return [...sessions]
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .map((s) => ({
        id: s.id,
        created_at: s.created_at,
        message_count: (s.messages || []).length,
      }))
  },

  createSession: async (starter) => {
    const opening = starter || OPENING_MESSAGES[Math.floor(Math.random() * OPENING_MESSAGES.length)]
    const session = {
      id: `preview-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      messages: [{ role: 'assistant', content: opening }],
    }
    const sessions = readSessions()
    sessions.unshift(session)
    writeSessions(sessions)
    return session
  },

  getMessages: async (sessionId) => {
    const session = readSessions().find((s) => s.id === sessionId)
    return session ? session.messages : []
  },

  sendMessage: async (sessionId, content, imageB64 = null) => {
    const sessions = readSessions()
    const session = sessions.find((s) => s.id === sessionId)
    if (!session) throw new Error('Preview session not found.')

    const userMsg = { role: 'user', content }
    if (imageB64) userMsg.image_b64 = imageB64
    session.messages.push(userMsg)
    capturePreviewPeople(content)

    const replyContent = generateOllieReply(content, session.messages)
    await new Promise((resolve) => setTimeout(resolve, 600))

    const assistantMsg = { role: 'assistant', content: replyContent }
    session.messages.push(assistantMsg)
    writeSessions(sessions)
    return assistantMsg
  },

  endSession: async () => ({ status: 'summarized_preview' }),

  getStarters: async () => ({ starters: PREVIEW_STARTERS }),

  getProfile: async () => ({
    name: '',
    occupation: 'Interactive Preview',
    location: 'Browser Local Storage',
    timezone: 'On-Device',
  }),

  getPeople: async () => readPeople(),

  getIntrospection: async () => buildPreviewIntrospection(),

  createIntrospection: async () => {
    await new Promise((resolve) => setTimeout(resolve, 650))
    return buildPreviewIntrospection()
  },
}
