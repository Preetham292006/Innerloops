# innerlooop — CLAUDE.md

## Project overview

innerlooop is a conversational journaling app powered by an on-device LLM (Gemma 4 via Ollama). The companion character is **Ollie the Otter**. No data leaves the device — all LLM inference, memory, and storage runs locally.

---

## Backend

### Stack

| Layer | Technology |
|---|---|
| Framework | FastAPI |
| LLM inference | Ollama (Gemma 4 for chat, `nomic-embed-text-v2-moe` for embeddings) |
| LLM client | `langchain-ollama` |
| Semantic memory | FAISS (`faiss-cpu`) |
| Storage | JSON files on disk |
| Background jobs | FastAPI `BackgroundTasks` |

### Running the server

```bash
cd Backend
fastapi run main.py
```

Ollama must be running locally with the required models pulled:

```bash
ollama pull gemma4
ollama pull nomic-embed-text-v2-moe
```

### Architecture

```
Backend/
├── main.py            # FastAPI app, CORS middleware, router registration
├── llm.py             # Ollama chat + embedding wrappers
├── storage.py         # JSON file I/O for sessions, summaries, profile, introspection
├── memory.py          # FAISS-backed semantic memory (load/upsert/search)
├── summarizer.py      # Post-session LLM pipeline (summary + FAISS upsert)
├── introspection.py   # Holistic synthesis pipeline (reads last 10 summaries)
├── routers/
│   ├── sessions.py    # Session CRUD + message handling + Ollie chat (image support)
│   ├── starters.py    # LLM-generated conversation starters
│   └── profile.py     # User profile + introspection read/generate endpoints
└── data/              # Runtime data (gitignored)
    ├── sessions/      # {session_id}.json — chat message history per session
    ├── summaries/     # {session_id}_summary.json — post-session summaries
    ├── memory/        # FAISS index + metadata (index.faiss, index_meta.json)
    ├── profile.json   # Static user profile (name, age, location, etc.)
    ├── introspection.json  # Holistic self-portrait synthesised from recent sessions
    └── starters.json  # LLM-generated conversation starters
```

### API endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/sessions` | Start a new session (optional `starter` in body) |
| GET | `/sessions` | List all past sessions |
| GET | `/sessions/{id}/messages` | Full message history for a session |
| POST | `/sessions/{id}/messages` | Send a user message (optional `image_b64`); returns Ollie's response |
| POST | `/sessions/{id}/end` | End session, kick off background summarization |
| GET | `/starters` | Get cached conversation starters |
| POST | `/starters/generate` | Generate 3 personalised starters via LLM (requires introspection data) |
| GET | `/profile` | Return the current static user profile |
| GET | `/profile/introspection` | Return the current introspection (synthesised self-portrait) |
| POST | `/profile/introspection` | Run the introspection pipeline and return the fresh result |

### Data flow

1. **Chat turn** — `POST /sessions/{id}/messages` appends the user message, conditionally retrieves FAISS memories (triggered by backward-looking keywords), calls `llm.chat()` with Ollie's system prompt (plus memory context if retrieved), appends the assistant response, returns it. Messages may include an `image_b64` field.
2. **Session end** — `POST /sessions/{id}/end` enqueues `summarizer.run()` as a background task.
3. **Summarizer** (background) — one LLM call:
   - **Summary** — extracts `themes`, `unresolved`, `emotional_tone`, `people`, `locations`, `activities`, `raw_summary` → saved as `data/summaries/{session_id}_summary.json`.
   - Builds a rich embed text (summary + entities) and upserts it into the FAISS index.
4. **Introspection** (on-demand) — `POST /profile/introspection` reads the last 10 session summaries, calls one LLM synthesis pass, saves the result to `data/introspection.json`.
5. **Starter generation** — `POST /starters/generate` calls the LLM with the current profile + introspection to produce 3 personalised starters; saves to `starters.json`.
6. **Semantic memory retrieval** — triggered only when the user message contains backward-looking keywords (remember, last time, mentioned, etc.). Embeds the message, searches FAISS top-3, injects results into the system prompt.

### Key modules

#### `llm.py`
- `chat(messages, system)` — takes `[{role, content}]` list, returns response string.
- `embed(text)` — returns a float vector via the Nomic embedding model.

#### `storage.py`
- All state lives under `Backend/data/`. Created automatically at startup.
- Sessions: `data/sessions/{uuid}.json` → `{id, created_at, messages: [{role, content, image_b64?}]}`
- Summaries: `data/summaries/{uuid}_summary.json`
- Profile: `data/profile.json` — static user context (name, age, location, occupation, timezone).
- Introspection: `data/introspection.json` — holistic self-portrait synthesised from sessions.
- Starters: `data/starters.json` — list of `{id, text, category}` objects; LLM-generated.

#### `memory.py`
- FAISS `IndexFlatL2` with L2-normalised vectors (cosine similarity).
- `EMBED_DIM = 3072` — must match the Ollama embedding model output dimension.
- `upsert(session_id, summary, embedding)` — adds a new vector + metadata entry.
- `search(query_embedding, k=3)` — returns top-k relevant past session summaries.

#### `summarizer.py`
- `run(session_id)` — entry point called by `BackgroundTasks` after session end.
- One LLM call with `SUMMARY_SYSTEM_PROMPT`. Normalises the `people` field (handles dict or string entries from the LLM).
- Builds a rich embed text (summary + people + locations + activities + themes) and upserts into FAISS.

#### `introspection.py`
- `run()` — loads the last 10 summaries, calls the LLM, saves and returns the introspection.
- Raises `ValueError` if no summaries are available (surfaces as a 422 from the router).
- `INTROSPECTION_SYSTEM_PROMPT` — asks the LLM to synthesise patterns across all sessions, not just the most recent one. Returns only valid JSON, no markdown.

### Ollie system prompt

Lives in `routers/sessions.py`. Key directives: warm tone, one follow-up question at a time, occasional otter puns, never clinical or bleak, always forward-looking. References past session context naturally when memory retrieval injects it.

### Memory retrieval

`sessions.py` uses `_RETRIEVAL_PATTERNS` — a regex that matches backward-looking keywords (remember, recall, last time, mentioned, used to, etc.). Retrieval is only triggered when the user message matches, keeping latency low for normal conversation turns.

### Summary schema

`data/summaries/{session_id}_summary.json`

```json
{
  "session_id": "...",
  "created_at": "2026-04-11T14:32:01.123456",
  "themes": ["procrastination", "work anxiety"],
  "unresolved": "Still unsure how to approach the conversation with their manager.",
  "emotional_tone": "anxious but slightly relieved by end of session",
  "people": ["Mia - sister", "Dr. Patel - therapist"],
  "locations": ["Brisbane", "the gym"],
  "activities": ["job interview", "exam revision"],
  "raw_summary": "3-4 sentence plain-English summary weaving in key people, locations, and activities."
}
```

### Introspection schema

`data/introspection.json`

```json
{
  "interests_hobbies": ["running", "music production"],
  "achievements": ["finished exam revision", "had a hard conversation with Jake"],
  "current_focus": "managing workload while dealing with internship uncertainty",
  "current_feeling": "anxious but hopeful",
  "mental_health_profile": "Recurring work anxiety, improves after exercise. Sundays tend to be low points.",
  "people": ["Mia - sister", "Jake - manager"],
  "emotional_themes": ["exercise correlates with better mood", "Sunday evenings → anxiety spikes"],
  "generated_at": "2026-04-11T14:32:01.123456",
  "based_on_sessions": 7
}
```

### Profile schema

`data/profile.json`

```json
{
  "name": "John Doe",
  "age": 20,
  "location": "Brisbane, Queensland, Australia",
  "occupation": "Student",
  "timezone": "AEST"
}
```

This is static user context provided at setup. It gives Ollie basic facts about the user to personalise responses from the first session. The evolving understanding lives in `introspection.json`, not here.

---

## Frontend

### Stack

| Layer | Technology |
|---|---|
| Framework | React (Vite) |
| Routing | React Router (HashRouter) |
| Styling | Tailwind CSS |
| Desktop wrapper | Electron |

### Running the frontend

```bash
cd Frontend
npm install
npm run dev
```

### Pages and routes

| Route | Component | Description |
|---|---|---|
| `/` | `HomePage` | Hero section with Ollie mascot + Ripples (conversation starters) |
| `/deep-dive` | `DeepDivePage` | Main chat interface with session sidebar |
| `/introspection` | `IntrospectionPage` | Bento-grid dashboard of the synthesised self-portrait |
| `/currents` | `PlaceholderPage` | Placeholder |
| `/archives` | `PlaceholderPage` | Placeholder |

### Key frontend details

- **API client** — `src/api.js`. In dev, Vite proxies `/api` to the backend. In Electron production builds, `VITE_API_BASE` is set to `http://localhost:8000`.
- **Conversation starters** — displayed as "Ripples" on the home page. Clicking one stores the text in `sessionStorage` and navigates to `/deep-dive`, where it seeds a new session.
- **Image attachment** — the chat input supports file picker and drag-and-drop. Images are base64-encoded before sending and rendered inline in the message thread.
- **Introspection page** — calls `GET /profile` and `GET /profile/introspection` on mount. The "Regenerate" button calls `POST /profile/introspection` and updates the UI with the fresh result.
- **DeepDivePage** — auto-creates a new session on first visit; loads the most recent session otherwise. Sidebar lists all past sessions by date. A **"Wrap up"** button appears in the input toolbar once the user has sent at least one message; clicking it calls `POST /sessions/{id}/end`, disables the input, and shows an "Ollie is reflecting…" status while background summarisation runs. Starting a new session also implicitly ends the active one (same condition: at least one user message, not already ended).
