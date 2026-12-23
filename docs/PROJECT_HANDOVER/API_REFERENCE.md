# INNERLOOOP — COMPLETE API REFERENCE

> **Document Type:** REST API Specification  
> **Source Verification:** Extracted directly from `Backend/main.py` and `Backend/routers/*.py`  
> **Base URL (Direct Backend):** `http://localhost:8000`  
> **Base URL (Frontend Vite Proxy):** `/api` (rewritten to `/` on backend)  
> **Target Audience:** Full-Stack Developers, Integration Engineers, AI Development Assistants  

---

## 1. Overview & Router Architecture

The FastAPI application mounts three primary APIRouters plus a root-level health endpoint:

| Prefix | Router Module | Primary Entity / Scope |
|---|---|---|
| `/health` | `Backend/main.py` | Health and Ollama service readiness |
| `/sessions` | `Backend/routers/sessions.py` | Journaling sessions, message turns, conversation history |
| `/starters` | `Backend/routers/starters.py` | Conversation starters ("Ripples") |
| `/profile` | `Backend/routers/profile.py` | Static user profile and synthesized introspection data |

All requests accept and return `application/json`. CORS is enabled globally for all origins, headers, and methods.

---

## 2. Endpoint Specifications

### 2.1 System Health Check

#### `GET /health`
- **Purpose:** Verifies backend responsiveness and queries Ollama to report model availability.
- **Backend Handler:** `main.py:health()`
- **Frontend Caller:** `src/api.js:api.health()` (available, but not polled on a recurring timer)
- **Path Parameters:** None
- **Query Parameters:** None
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  {
    "status": "ok",
    "ollama": {
      "service_available": true,
      "chat_model_available": true,
      "embed_model_available": true,
      "installed_models": ["gemma4:latest", "nomic-embed-text-v2-moe:latest"],
      "chat_model": "gemma4",
      "embed_model": "nomic-embed-text-v2-moe",
      "ollama_url": "http://localhost:11434"
    }
  }
  ```
  *Note:* `status` evaluates to `"degraded"` if Ollama is unreachable or if either required model is missing from `installed_models`.
- **Dependencies:** `Backend/llm.py:get_model_status()`

---

### 2.2 Sessions Endpoints

#### `POST /sessions/`
- **Purpose:** Initializes a new journaling session. Appends Ollie's initial opening message (either supplied via `starter` or chosen randomly from default greetings) and persists the session.
- **Backend Handler:** `routers/sessions.py:create_session()`
- **Frontend Caller:** `src/api.js:api.createSession(starter)` (called from `DeepDivePage.jsx:createNewSession`)
- **Pydantic Model:**
  ```python
  class SessionIn(BaseModel):
      starter: Optional[str] = None
  ```
- **Request Body (JSON):**
  ```json
  {
    "starter": "What's one small thing that went well today?"
  }
  ```
  *(Pass `{}` or omit `starter` to use a random default opening).*
- **Default Openings (if no starter provided):**
  - `"Hey! How are you doing today?"`
  - `"Hey there! How's your day been so far?"`
  - `"Hi! What's on your mind today?"`
  - `"Hey! How are you feeling right now?"`
- **Response Structure (200 OK):**
  ```json
  {
    "id": "757673f7-2a06-45d8-9ba9-0cdcc2b03256",
    "created_at": "2026-11-14T23:32:45.510441",
    "messages": [
      {
        "role": "assistant",
        "content": "Hi! What's on your mind today?"
      }
    ]
  }
  ```
- **Dependencies:** `Backend/storage.py:create_session()`, `append_message()`, `get_session()`

---

#### `GET /sessions/`
- **Purpose:** Returns a list of all existing session summaries ordered chronologically (newest first).
- **Backend Handler:** `routers/sessions.py:list_sessions()`
- **Frontend Caller:** `src/api.js:api.listSessions()` (called from `DeepDivePage.jsx:loadSessions`)
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  [
    {
      "id": "757673f7-2a06-45d8-9ba9-0cdcc2b03256",
      "created_at": "2026-11-14T23:32:45.510441",
      "message_count": 5
    },
    {
      "id": "da8ae612-a214-4792-b2f6-45596e2fa816",
      "created_at": "2026-11-14T23:17:52.561219",
      "message_count": 4
    }
  ]
  ```
- **Dependencies:** `Backend/storage.py:list_sessions()` (scans `Backend/data/sessions/*.json`)

---

#### `GET /sessions/{session_id}/messages`
- **Purpose:** Retrieves the full, ordered list of messages for a specific session.
- **Backend Handler:** `routers/sessions.py:get_messages()`
- **Frontend Caller:** `src/api.js:api.getMessages(sessionId)` (called from `DeepDivePage.jsx:loadMessages`)
- **Path Parameters:**
  - `session_id` (string, required): UUID identifier of the session.
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  [
    {
      "role": "assistant",
      "content": "Hi! What's on your mind today?"
    },
    {
      "role": "user",
      "content": "I am feeling a little overwhelmed with work.",
      "image_b64": null
    },
    {
      "role": "assistant",
      "content": "I hear you. Work can feel like a heavy load sometimes..."
    }
  ]
  ```
- **Error Responses:**
  - `500 Internal Server Error` (or `FileNotFoundError` unhandled) if `session_id` does not exist on disk.
- **Dependencies:** `Backend/storage.py:get_session()`

---

#### `POST /sessions/{session_id}/messages`
- **Purpose:** Appends a user message (with optional base64 image) to the session, conditionally performs semantic retrieval against FAISS, calls Ollie via the LLM, records Ollie's response, and returns it.
- **Backend Handler:** `routers/sessions.py:send_message()`
- **Frontend Caller:** `src/api.js:api.sendMessage(sessionId, content, imageB64)` (called from `DeepDivePage.jsx:handleSend`)
- **Path Parameters:**
  - `session_id` (string, required): UUID of the active session.
- **Pydantic Model:**
  ```python
  class MessageIn(BaseModel):
      content: str
      image_b64: Optional[str] = None
  ```
- **Request Body (JSON):**
  ```json
  {
    "content": "Remember what I said about my sister Mia?",
    "image_b64": null
  }
  ```
- **Execution Logic:**
  1. Appends the user message to `Backend/data/sessions/{session_id}.json`.
  2. Evaluates `_should_retrieve(content)` using `_RETRIEVAL_PATTERNS` regex.
  3. If true, generates an embedding for `content` via `llm.embed()`, performs top-3 FAISS search, formats the retrieved summaries, and appends them to `OLLIE_SYSTEM_PROMPT`.
  4. Calls `llm.chat(messages, system=system)`.
  5. Appends the assistant message to the session JSON.
  6. Returns the assistant message.
- **Response Structure (200 OK):**
  ```json
  {
    "role": "assistant",
    "content": "Yes, you mentioned earlier that Mia was helping you prepare for your move. How is she doing?"
  }
  ```
- **Error Responses:**
  - `500 Internal Server Error` with details if Ollama is unreachable, model is missing, or session file is corrupt.
- **Dependencies:** `storage.append_message()`, `storage.get_session()`, `memory.search()`, `llm.embed()`, `llm.chat()`

---

#### `POST /sessions/{session_id}/end`
- **Purpose:** Marks the session as finished and enqueues the post-session summarization and FAISS upsert pipeline as a non-blocking background task.
- **Backend Handler:** `routers/sessions.py:end_session()`
- **Frontend Caller:** `src/api.js:api.endSession(sessionId)` (called from `DeepDivePage.jsx:handleEndSession` or when switching sessions)
- **Path Parameters:**
  - `session_id` (string, required): UUID of the session to end.
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  {
    "status": "summarizing"
  }
  ```
- **Background Pipeline Triggered:** `FastAPI BackgroundTasks` $\rightarrow$ `summarizer.run(session_id)`
- **Dependencies:** `Backend/summarizer.py:run()`

---

### 2.3 Conversation Starters Endpoints

#### `GET /starters/`
- **Purpose:** Retrieves cached conversation starter prompts from disk.
- **Backend Handler:** `routers/starters.py:get_starters()`
- **Frontend Caller:** `src/api.js:api.getStarters()` (called on mount in `HomePage.jsx`)
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  {
    "starters": [
      "You mentioned feeling behind on something last time — want to pick that thread back up?",
      "What's one small thing that went well today?",
      "Is there something on your mind you haven't said out loud yet?"
    ]
  }
  ```
  *(Returns `{"starters": []}` if `Backend/data/starters.json` does not exist).*
- **Dependencies:** `Backend/storage.py:get_starters()`

---

#### `POST /starters/generate`
- **Purpose:** Uses the LLM to generate exactly 3 personalized conversation starters based on the user's current static profile and synthesized introspection data. Saves them to `starters.json` and returns them.
- **Backend Handler:** `routers/starters.py:generate_starters()`
- **Frontend Caller:** **UNUSED BY FRONTEND** (Documented in README as callable via curl or a hypothetical button; no UI trigger currently exists in `HomePage.jsx`).
- **Request Body:** None
- **Validation Checks:** Requires that `introspection.json` contains at least one of `current_focus`, `interests_hobbies`, or `emotional_themes`.
- **Response Structure (200 OK):**
  ```json
  {
    "starters": [
      "How is that project with Jake going since we last talked?",
      "Did you manage to get out for a run this morning?",
      "What feels like the biggest boulder on your path today?"
    ]
  }
  ```
- **Error Responses:**
  - `422 Unprocessable Entity`: `{"detail": "No introspection data available. Run the introspection pipeline first."}`
  - `500 Internal Server Error`: `{"detail": "LLM returned invalid response: <error>"}`
- **Dependencies:** `storage.get_profile()`, `storage.get_introspection()`, `llm.chat()`, `storage.save_starters()`

---

### 2.4 Profile & Introspection Endpoints

#### `GET /profile/`
- **Purpose:** Returns the static user profile data.
- **Backend Handler:** `routers/profile.py:get_profile()`
- **Frontend Caller:** `src/api.js:api.getProfile()` (called on `HomePage.jsx` and `IntrospectionPage.jsx`)
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  {
    "name": "John Doe",
    "age": 20,
    "location": "Brisbane, Queensland, Australia",
    "occupation": "Student",
    "timezone": "AEST"
  }
  ```
  *(Returns default empty fields if `profile.json` does not exist on disk).*
- **Dependencies:** `Backend/storage.py:get_profile()`

---

#### `GET /profile/introspection`
- **Purpose:** Returns the current synthesized self-portrait.
- **Backend Handler:** `routers/profile.py:get_introspection()`
- **Frontend Caller:** `src/api.js:api.getIntrospection()` (called on mount in `IntrospectionPage.jsx`)
- **Request Body:** None
- **Response Structure (200 OK):**
  ```json
  {
    "interests_hobbies": ["running", "music production"],
    "achievements": ["finished exam revision", "had a hard conversation with Jake"],
    "current_focus": "managing workload while dealing with internship uncertainty",
    "current_feeling": "anxious but hopeful",
    "mental_health_profile": "Recurring work anxiety, improves after exercise.",
    "people": ["Mia - sister", "Jake - manager"],
    "emotional_themes": ["exercise correlates with better mood", "Sunday evenings -> anxiety spikes"],
    "generated_at": "2026-11-14T23:45:00.000000",
    "based_on_sessions": 2
  }
  ```
  *(Returns empty lists and empty strings if `introspection.json` does not exist).*
- **Dependencies:** `Backend/storage.py:get_introspection()`

---

#### `POST /profile/introspection`
- **Purpose:** Executes the holistic introspection synthesis pipeline against the last 10 session summaries, persists the result to `data/introspection.json`, and returns it.
- **Backend Handler:** `routers/profile.py:create_introspection()`
- **Frontend Caller:** `src/api.js:api.createIntrospection()` (triggered by the "Regenerate" / "Generate" button on `IntrospectionPage.jsx`)
- **Request Body:** None
- **Validation Checks:** Requires at least 1 session summary in `Backend/data/summaries/`.
- **Response Structure (200 OK):** Identical to `GET /profile/introspection` above with refreshed fields.
- **Error Responses:**
  - `422 Unprocessable Entity`: `{"detail": "No session summaries available to generate introspection."}`
  - `500 Internal Server Error`: If Ollama inference fails or returns invalid JSON.
- **Dependencies:** `Backend/introspection.py:run()`, `Backend/storage.py:list_summaries()`, `Backend/storage.py:save_introspection()`

---

## 3. Discrepancy Matrix: Frontend vs Backend

| Endpoint Path | Method | Backend Exists? | Frontend Client Exists? | UI Integration Status |
|---|---|---|---|---|
| `/health` | `GET` | Yes | Yes (`api.health`) | Partially used (not polled in UI) |
| `/sessions/` | `POST` | Yes | Yes (`api.createSession`) | Fully integrated (`DeepDivePage.jsx`) |
| `/sessions/` | `GET` | Yes | Yes (`api.listSessions`) | Fully integrated (`DeepDivePage.jsx`) |
| `/sessions/{id}/messages` | `GET` | Yes | Yes (`api.getMessages`) | Fully integrated (`DeepDivePage.jsx`) |
| `/sessions/{id}/messages` | `POST` | Yes | Yes (`api.sendMessage`) | Fully integrated (`DeepDivePage.jsx`) |
| `/sessions/{id}/end` | `POST` | Yes | Yes (`api.endSession`) | Fully integrated (`DeepDivePage.jsx`) |
| `/starters/` | `GET` | Yes | Yes (`api.getStarters`) | Fully integrated (`HomePage.jsx`) |
| `/starters/generate` | `POST` | Yes | **No** | **Unused by UI** (backend only) |
| `/profile/` | `GET` | Yes | Yes (`api.getProfile`) | Fully integrated (`Home`, `Introspection`) |
| `/profile/introspection`| `GET` | Yes | Yes (`api.getIntrospection`) | Fully integrated (`IntrospectionPage.jsx`) |
| `/profile/introspection`| `POST` | Yes | Yes (`api.createIntrospection`) | Fully integrated (`IntrospectionPage.jsx`) |
