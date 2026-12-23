# INNERLOOOP — FEATURE IMPLEMENTATION MAP

> **Document Type:** Traceability Matrix & Feature Architecture  
> **Source Verification:** Fully cross-referenced against `Backend/` and `Frontend/` source trees  
> **Target Audience:** Developers implementing new features, fixing bugs, or auditing workflows  

---

## 1. Feature Map Overview

This document provides complete traceability from user-facing behaviors to frontend UI components, API client methods, FastAPI endpoints, business logic functions, AI prompts, and physical storage files.

```mermaid
graph LR
    UserAction["User Action in UI"] --> FrontendComponent["React Page / Component"]
    FrontendComponent --> APIClient["Frontend/src/api.js"]
    APIClient --> Endpoint["FastAPI Endpoint (Backend/routers)"]
    Endpoint --> CoreLogic["Service Logic (summarizer, memory, etc.)"]
    CoreLogic --> AIModel["Ollama (Gemma / Nomic)"]
    CoreLogic --> Storage["JSON / FAISS on Local Disk"]
```

---

## 2. Feature Traceability Matrix

### 2.1 Conversations & Session Management

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Allow users to hold conversational journaling sessions with Ollie, view past sessions, review message threads, and wrap up conversations for summarization. |
| **User Access Point** | Navigation bar "Conversations" link, Floating Action Button on Home, or clicking a "Ripple" starter card. |
| **Frontend Components** | - `Frontend/src/pages/DeepDivePage.jsx`<br>- `Frontend/src/pages/HomePage.jsx`<br>- `Frontend/src/components/Navbar.jsx` |
| **API Client Methods** | - `api.listSessions()`<br>- `api.createSession(starter)`<br>- `api.getMessages(sessionId)`<br>- `api.sendMessage(sessionId, content, imageB64)`<br>- `api.endSession(sessionId)` |
| **Backend Endpoints** | - `POST /sessions/`<br>- `GET /sessions/`<br>- `GET /sessions/{session_id}/messages`<br>- `POST /sessions/{session_id}/messages`<br>- `POST /sessions/{session_id}/end` |
| **Backend Functions** | - `Backend/routers/sessions.py:create_session()`<br>- `Backend/routers/sessions.py:list_sessions()`<br>- `Backend/routers/sessions.py:get_messages()`<br>- `Backend/routers/sessions.py:send_message()`<br>- `Backend/routers/sessions.py:end_session()`<br>- `Backend/storage.py:create_session()`<br>- `Backend/storage.py:append_message()`<br>- `Backend/storage.py:get_session()`<br>- `Backend/storage.py:list_sessions()` |
| **Storage Assets** | `Backend/data/sessions/{session_id}.json` |
| **AI Involvement** | Gemma 4 via `llm.chat()` for Ollie's opening message (if generated) and response generation. |
| **Current Status** | **Implemented & Working.** Session files persist on disk and can be retrieved, rendered, and resumed. |
| **Known Limitations** | - Sessions cannot be deleted or renamed from the UI.<br>- No pagination for long message histories.<br>- Ending a session does not prevent future messages unless UI enforces it (backend does not lock session file). |

---

### 2.2 Ollie AI Companion & Persona

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Embody a warm, curious, grounded otter companion that listens attentively, avoids clinical detachment, asks one focused question at a time, and maintains conversational safety. |
| **User Access Point** | Chat message thread on `DeepDivePage.jsx`. |
| **Frontend Components** | `DeepDivePage.jsx` (renders Markdown bubbles with `react-markdown`, shows bouncing dot typing indicator). |
| **API Client Methods** | `api.sendMessage(sessionId, content, imageB64)` |
| **Backend Endpoints** | `POST /sessions/{session_id}/messages` |
| **Backend Functions** | - `routers/sessions.py:send_message()`<br>- `routers/sessions.py:_should_retrieve()`<br>- `routers/sessions.py:_build_memory_context()`<br>- `Backend/llm.py:chat()` |
| **System Prompts** | `OLLIE_SYSTEM_PROMPT` in `routers/sessions.py:23-35` |
| **AI Involvement** | `ChatOllama(model="gemma4", temperature=0.7)` |
| **Storage Assets** | Stored within message arrays in `Backend/data/sessions/{session_id}.json`. |
| **Current Status** | **Implemented.** Fully functional when Ollama is online with the model pulled. |
| **Known Limitations** | - Model tag is hardcoded as `gemma4`.<br>- No temperature adjustment per session context.<br>- If Ollama throws an error, the error returns as a generic 500 without granular recovery steps. |

---

### 2.3 Semantic Memory & Vector Retrieval

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Automatically retrieve relevant past session context when the user asks questions referring to historical discussions, injecting that context into Ollie's system prompt. |
| **User Access Point** | Triggered automatically when user messages contain backward-looking keywords (e.g., *"Do you remember what I mentioned about work?"*). |
| **Frontend Components** | Transparent to the user; occurs during standard message sending on `DeepDivePage.jsx`. |
| **API Client Methods** | `api.sendMessage(sessionId, content, imageB64)` |
| **Backend Endpoints** | `POST /sessions/{session_id}/messages` |
| **Backend Functions** | - `routers/sessions.py:_should_retrieve()` (Regex evaluation)<br>- `routers/sessions.py:_build_memory_context()`<br>- `Backend/memory.py:search(query_embedding, k=3)`<br>- `Backend/llm.py:embed(text)` |
| **Storage Assets** | - `Backend/data/memory/index.faiss`<br>- `Backend/data/memory/index_meta.json` |
| **AI Involvement** | `OllamaEmbeddings(model="nomic-embed-text-v2-moe")` embeds the query vector. |
| **Current Status** | **Implemented & Verified.** FAISS index exists on disk with 2 stored session vectors. |
| **Known Limitations** | - Fixed regex trigger; non-keyword semantic callbacks (e.g. subtle emotional references) are ignored.<br>- Negative index vulnerability in `search()` if FAISS returns -1.<br>- `Path.read_text()` and `write_text()` in `memory.py` do not specify `encoding="utf-8"`. |

---

### 2.4 Session Summarization & Memory Upsertion

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Distill a completed conversation into structured psychological insight (`themes`, `emotional_tone`, `unresolved`, `people`, `locations`, `activities`, `raw_summary`) and upsert it into the vector store. |
| **User Access Point** | "Wrap up" button in `DeepDivePage.jsx`, or automatically when starting a new session while an existing one has messages. |
| **Frontend Components** | `DeepDivePage.jsx:handleEndSession` |
| **API Client Methods** | `api.endSession(sessionId)` |
| **Backend Endpoints** | `POST /sessions/{session_id}/end` |
| **Backend Functions** | - `routers/sessions.py:end_session()`<br>- `FastAPI BackgroundTasks.add_task(summarizer.run, session_id)`<br>- `Backend/summarizer.py:run()`<br>- `Backend/summarizer.py:_build_summary()`<br>- `Backend/summarizer.py:_build_embed_text()`<br>- `Backend/summarizer.py:_normalise_people()`<br>- `Backend/storage.py:save_summary()`<br>- `Backend/memory.py:upsert()` |
| **System Prompts** | `SUMMARY_SYSTEM_PROMPT` in `Backend/summarizer.py:15-27` |
| **AI Involvement** | Gemma 4 for structured extraction; Nomic Embed for rich entity vectorization. |
| **Storage Assets** | - `Backend/data/summaries/{session_id}_summary.json`<br>- `Backend/data/memory/index.faiss`<br>- `Backend/data/memory/index_meta.json` |
| **Current Status** | **Implemented & Verified.** Two completed summary JSONs exist on disk. |
| **Known Limitations** | - `json.loads(raw)` in `summarizer.py` will crash if the LLM wraps output in markdown code fences (` ```json `).<br>- If background task crashes, the failure is logged to stderr but no error state is reported to the user. |

---

### 2.5 Longitudinal Introspection (Self-Portrait)

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Synthesize the user's last 10 session summaries into a holistic, categorized self-portrait (Interests, Achievements, Current Focus, Current Feeling, Mental Health Profile, Key People, Emotional Themes). |
| **User Access Point** | "Introspection" tab in top Navbar; "Regenerate" / "Generate" button on Introspection page. |
| **Frontend Components** | `Frontend/src/pages/IntrospectionPage.jsx` |
| **API Client Methods** | - `api.getProfile()`<br>- `api.getIntrospection()`<br>- `api.createIntrospection()` |
| **Backend Endpoints** | - `GET /profile/`<br>- `GET /profile/introspection`<br>- `POST /profile/introspection` |
| **Backend Functions** | - `routers/profile.py:get_profile()`<br>- `routers/profile.py:get_introspection()`<br>- `routers/profile.py:create_introspection()`<br>- `Backend/introspection.py:run()`<br>- `Backend/introspection.py:_build_introspection()`<br>- `Backend/storage.py:get_introspection()`<br>- `Backend/storage.py:save_introspection()` |
| **System Prompts** | `INTROSPECTION_SYSTEM_PROMPT` in `Backend/introspection.py:13-32` |
| **AI Involvement** | Gemma 4 processes all summary blocks in a single synthesis prompt. |
| **Storage Assets** | `Backend/data/introspection.json` |
| **Current Status** | **Implemented.** Requires at least 1 completed session summary; raises 422 if no summaries exist. |
| **Known Limitations** | - `json.loads(raw)` lacks markdown code fence cleaning.<br>- Does not include `locations` in the synthesis prompt construction (omitted from `_build_introspection`). |

---

### 2.6 Conversation Starters ("Ripples")

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Display contextual prompt suggestions on the Home page to eliminate the blank-page problem. Clicking a Ripple opens a new session seeded with that starter as Ollie's opening message. |
| **User Access Point** | "Ripples" section on `HomePage.jsx`. |
| **Frontend Components** | - `Frontend/src/pages/HomePage.jsx`<br>- `Frontend/src/pages/DeepDivePage.jsx` |
| **API Client Methods** | `api.getStarters()` |
| **Backend Endpoints** | - `GET /starters/`<br>- `POST /starters/generate` (Backend only; not wired to UI) |
| **Backend Functions** | - `routers/starters.py:get_starters()`<br>- `routers/starters.py:generate_starters()`<br>- `storage.get_starters()`<br>- `storage.save_starters()` |
| **System Prompts** | `STARTERS_SYSTEM_PROMPT` in `Backend/routers/starters.py:10-25` |
| **AI Involvement** | Gemma 4 generates 3 prompts from profile + introspection data. |
| **Storage Assets** | `Backend/data/starters.json` |
| **Current Status** | **Partially Implemented.** Reading cached starters works; generation endpoint works in backend; but the frontend UI has no button to trigger generation. |
| **Known Limitations** | - Requires introspection data before generation can succeed (raises 422 otherwise).<br>- No default static fallbacks in `starters.json` when the file is absent. |

---

### 2.7 Multimodal Image Attachment

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Allow users to attach personal photos or mood images to chat turns via drag-and-drop or file upload. |
| **User Access Point** | Paperclip button or dragging an image over the chat container in `DeepDivePage.jsx`. |
| **Frontend Components** | `DeepDivePage.jsx` (file input, drag-and-drop overlay, thumbnail preview with remove button). |
| **API Client Methods** | `api.sendMessage(sessionId, content, imageB64)` |
| **Backend Endpoints** | `POST /sessions/{session_id}/messages` |
| **Backend Functions** | `Backend/routers/sessions.py:send_message()`, `Backend/llm.py:chat()` |
| **AI Involvement** | LangChain `HumanMessage` with `image_url` data URI; requires a vision-capable Ollama model to analyze visual content. |
| **Storage Assets** | Base64 string stored directly inside the session JSON message record. |
| **Current Status** | **Implemented in Code.** UI supports attachment and sends base64 payload. |
| **Known Limitations** | - Base64 strings significantly bloat session JSON files.<br>- Pure text models in Ollama (non-vision) will either ignore the image or throw an error. |

---

### 2.8 Desktop Packaging (Electron)

| Feature Dimension | Implementation Details |
|---|---|
| **Feature Purpose** | Package the entire client and server into a standalone cross-platform desktop application. |
| **User Access Point** | Launching executable via `npm run electron:dev` or built installer. |
| **Source Files** | - `Frontend/electron/main.js`<br>- `Frontend/electron/preload.js`<br>- `Frontend/electron/package.json`<br>- `Frontend/package.json` (build scripts) |
| **Core Functions** | `startBackend()`, `stopBackend()`, `waitForServer()`, `createWindow()` |
| **Current Status** | **Implemented with Windows-specific bugs.** |
| **Known Limitations** | - Dev mode hardcodes `http://localhost:5173`. Fails if Vite shifts to 5174.<br>- In production, `spawn('fastapi', ...)` fails on Windows without `shell: true` or virtualenv path resolution.<br>- `backendProcess.kill()` does not terminate descendant Uvicorn processes on Windows. |
