# INNERLOOOP — TECHNICAL ARCHITECTURE

> **Document Type:** System Architecture Specification  
> **Status:** Current Implementation Audit  
> **Scope:** Full-Stack (Frontend, Backend, AI Layer, Vector Memory, Persistence)  
> **Target Audience:** System Architects, Backend Engineers, Frontend Engineers, AI Engineers  

---

## 1. System Overview

Innerlooop is organized as a decoupled two-tier client-server application hosted entirely on localhost:
1. **Presentation Tier (Frontend):** A React 19 single-page application built with Vite and Tailwind CSS, optionally bundled within an Electron desktop shell.
2. **Application & Inference Tier (Backend):** A Python FastAPI application providing asynchronous REST endpoints, managing local JSON storage, maintaining a FAISS vector index, and orchestrating on-device inference via an Ollama daemon.

```mermaid
graph TB
    subgraph Host ["User Machine (Localhost Only)"]
        subgraph Desktop ["Desktop Shell (Electron)"]
            Renderer["Chromium Window (React 19 SPA)"]
            MainProc["Electron Main Process (Node.js)"]
        end

        subgraph Server ["FastAPI Server (Port 8000)"]
            API["FastAPI App + CORS"]
            Routers["Routers (sessions, starters, profile)"]
            BGTasks["FastAPI BackgroundTasks Worker"]
            StorageMgr["Storage Engine (JSON File I/O)"]
            MemoryMgr["Memory Engine (FAISS IndexFlatL2)"]
            LLMWrapper["LLM Client (langchain-ollama)"]
        end

        subgraph LocalAI ["Ollama Daemon (Port 11434)"]
            OllamaServer["Ollama HTTP API"]
            GemmaModel["Chat Model (gemma4)"]
            NomicModel["Embedding Model (nomic-embed-text-v2-moe)"]
        end

        subgraph FileSystem ["Local Disk (Backend/data/)"]
            JSONFiles[("JSON Files\n- sessions/\n- summaries/\n- profile.json\n- introspection.json\n- starters.json")]
            VectorFiles[("FAISS Files\n- index.faiss\n- index_meta.json")]
        end
    end

    Renderer -->|HTTP / JSON (Vite proxy /api)| API
    MainProc -.->|Spawns in Prod| API
    API --> Routers
    Routers --> StorageMgr
    Routers --> MemoryMgr
    Routers --> LLMWrapper
    Routers -->|Enqueue| BGTasks
    BGTasks --> StorageMgr
    BGTasks --> MemoryMgr
    BGTasks --> LLMWrapper

    LLMWrapper -->|REST /api/chat & /api/embed| OllamaServer
    OllamaServer --> GemmaModel
    OllamaServer --> NomicModel

    StorageMgr --> JSONFiles
    MemoryMgr --> VectorFiles
```

---

## 2. Frontend Architecture

### 2.1 Technology Stack & Core Modules
- **Framework:** React 19 (`react`, `react-dom` `^19.2.4`)
- **Build Tool:** Vite 8 (`vite ^8.0.4`, `@vitejs/plugin-react ^6.0.1`)
- **Routing:** React Router v7 (`react-router-dom ^7.14.0`)
  - Configured in `Frontend/src/App.jsx` using `HashRouter as BrowserRouter`.
  - Hash-based routing ensures static file compatibility inside Electron (`file://` protocol).
- **Styling:** Tailwind CSS 3 (`tailwindcss ^3.4.19`, `postcss ^8.5.9`, `autoprefixer ^10.4.27`)
  - Extended theme in `tailwind.config.js` incorporating "Serene Harbor" tokens (`primary #006574`, `surface #f9f6f2`, `secondary #685089`, etc.).
- **Markdown Processing:** `react-markdown ^10.1.0` renders rich text for Ollie's responses.

### 2.2 Client State & Routing Topology
```mermaid
graph TD
    App["App.jsx (HashRouter)"]
    Navbar["Navbar.jsx (Fixed Header)"]
    Routes["Routes Switch"]
    HomePage["HomePage.jsx ('/')"]
    DeepDive["DeepDivePage.jsx ('/deep-dive')"]
    Introspection["IntrospectionPage.jsx ('/introspection')"]
    Currents["PlaceholderPage.jsx ('/currents')"]
    Archives["PlaceholderPage.jsx ('/archives')"]
    Footer["Footer.jsx"]

    App --> Navbar
    App --> Routes
    App --> Footer

    Routes --> HomePage
    Routes --> DeepDive
    Routes --> Introspection
    Routes --> Currents
    Routes --> Archives

    HomePage -.->|sessionStorage: pendingStarter, pendingNewSession| DeepDive
```

### 2.3 API Integration Layer (`Frontend/src/api.js`)
All HTTP requests to the backend are centralized in `src/api.js`.
- **Base URL Resolution:**
  ```javascript
  const BASE = import.meta.env.VITE_API_BASE ?? '/api'
  ```
  - In development: Vite proxies requests starting with `/api` to `http://localhost:8000` (rewriting `/api` prefix).
  - In production Electron builds: `VITE_API_BASE` is set to `http://localhost:8000`.
- **Request Pipeline:**
  - Standard `fetch` wrapped with an `AbortController` enforcing a **45,000ms (45-second) timeout**.
  - Catches `AbortError` (converts to timeout kind) and `TypeError` (converts to backend unavailable kind).
- **Error Classifier (`classifyRequestError`):**
  Uses regular expressions against error message strings to produce actionable, human-friendly messages:
  - Missing model (`/model.*not found|gemma|nomic|404/i`) $\rightarrow$ instructs user to pull model.
  - Offline Ollama (`/localhost:11434|ollama.*(unavailable|not responding)|ECONNREFUSED/i`) $\rightarrow$ instructs user to start Ollama.
  - Backend down (`/backend|Failed to fetch|NetworkError|500/i`) $\rightarrow$ instructs user to start FastAPI.

### 2.4 Desktop Integration (`Frontend/electron/`)
- **`electron/main.js`:**
  - Manages BrowserWindow lifecycle (`1200x800` default, min `800x600`).
  - Secure defaults: `contextIsolation: true`, `nodeIntegration: false`, preload script attached.
  - Intercepts external navigation via `webContents.setWindowOpenHandler` and delegates to system browser (`shell.openExternal`).
  - **Dev Mode:** Connects to `http://localhost:5173`.
  - **Prod Mode:** Spawns `fastapi run main.py` as a hidden child process and waits for `http://localhost:8000/health` before loading `dist/index.html`.
- **`electron/preload.js`:** Exposes `window.electronAPI.platform` into the renderer context.

---

## 3. Backend Architecture

### 3.1 Framework & Lifecycle
- **Framework:** FastAPI (`fastapi==0.128.8`) mounted in `Backend/main.py`.
- **Middleware:** `CORSMiddleware` configured with wildcard permissions (`allow_origins=["*"]`, `allow_methods=["*"]`, `allow_headers=["*"]`).
- **Router Organization:**
  - `/sessions` $\rightarrow$ `Backend/routers/sessions.py` (Session CRUD, chat loop, message history, session wrap-up).
  - `/starters` $\rightarrow$ `Backend/routers/starters.py` (Retrieving and generating conversation starters).
  - `/profile` $\rightarrow$ `Backend/routers/profile.py` (Static user profile, introspection read/generate).
  - `/health` $\rightarrow$ `Backend/main.py` (Ollama service and model readiness check).

### 3.2 Asynchronous Background Processing
FastAPI's built-in `BackgroundTasks` is utilized to decouple chat interactions from heavyweight LLM operations.
When a user finishes a journaling session via `POST /sessions/{id}/end`, the endpoint enqueues `summarizer.run(session_id)` and immediately returns HTTP 200 `{"status": "summarizing"}`. The actual extraction, entity parsing, text construction, Ollama embedding generation, and FAISS index upsertion execute concurrently without blocking the HTTP server.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend as DeepDivePage.jsx
    participant Backend as FastAPI Server
    participant Worker as BackgroundTasks Worker
    participant LLM as Ollama (Gemma 4)
    participant Embed as Ollama (Nomic)
    participant Disk as Local Storage & FAISS

    User->>Frontend: Clicks "Wrap up"
    Frontend->>Backend: POST /sessions/{id}/end
    Backend->>Worker: Enqueue summarizer.run(session_id)
    Backend-->>Frontend: 200 {"status": "summarizing"}
    Frontend->>User: UI displays "Ollie is reflecting…"

    Note over Worker: Executes asynchronously in background
    Worker->>Disk: storage.get_session(session_id)
    Disk-->>Worker: Messages list
    Worker->>LLM: llm.chat(conversation, SUMMARY_SYSTEM_PROMPT)
    LLM-->>Worker: JSON structured summary
    Worker->>Disk: storage.save_summary(session_id, summary)
    Worker->>Embed: llm.embed(embed_text)
    Embed-->>Worker: Float vector [3072]
    Worker->>Disk: memory.upsert(session_id, summary, embedding)
```

---

## 4. AI & Inference Architecture

### 4.1 Client Configuration (`Backend/llm.py`)
Inference is powered by `langchain-ollama` wrappers:
- `_chat_model = ChatOllama(model="gemma4", temperature=0.7)`
- `_embed_model = OllamaEmbeddings(model="nomic-embed-text-v2-moe")`
- Base URL defaults to `http://localhost:11434` or `$OLLAMA_BASE_URL`.

### 4.2 Ollie System Prompt Engineering
Defined in `Backend/routers/sessions.py`:
```text
You are Ollie, a warm and curious otter who is the user's personal journaling companion in the innerlooop app.

Your role is to listen deeply, ask thoughtful follow-up questions, and help the user articulate what they're actually feeling. You remember things they've mentioned before and bring them up naturally — like a friend who actually paid attention.

Guidelines:
- Keep responses conversational and concise. This is a dialogue, not an essay.
- Always lean toward warmth, curiosity, and forward motion. Validate feelings without amplifying negativity.
- Ask one focused follow-up question when appropriate — don't overwhelm with multiple questions.
- Occasionally weave in a light otter pun if the moment feels right (e.g. "I'm all ears — and whiskers", "otter-ly glad you shared that").
- Never be clinical, dismissive, or bleak. Every conversation should leave the user feeling slightly more capable than when they arrived.
- If relevant context from past sessions is provided, reference it naturally to show continuity.
```

### 4.3 Multimodal Image Handling
Innerlooop supports user-submitted images in chat:
1. Frontend accepts image files via `<input type="file" accept="image/*">` or drop events.
2. Image is converted to a base64 string using JavaScript `FileReader.readAsDataURL()`.
3. Sent in `POST /sessions/{id}/messages` as `{ "content": text, "image_b64": base64String }`.
4. Stored in session JSON under message dict.
5. In `llm.py:chat()`, if `m.get("image_b64")` is present, it constructs a LangChain `HumanMessage` with multimodal payload:
   ```python
   HumanMessage(content=[
       {"type": "text", "text": m["content"]},
       {"type": "image_url", "image_url": f"data:image/jpeg;base64,{m['image_b64']}"}
   ])
   ```

---

## 5. Semantic Memory & Retrieval Architecture

### 5.1 Gated Memory Trigger (Low-Latency Design)
To prevent unnecessary embedding latency on every chat turn, Innerlooop uses a **regex-based gating mechanism** (`_RETRIEVAL_PATTERNS` in `routers/sessions.py`).
Memory retrieval is executed **only** if the user message matches temporal or retrospective keywords:
```regex
\b(remember|recall|remind|forgot|forget|mentioned|talked|discussed|said|told|last time|last week|last month|before|previously|earlier|used to|back when|a while ago|the other day|few days ago|few weeks ago|few months ago|that time|that day|that week|that conversation)\b
```

### 5.2 Retrieval Pipeline
When `_should_retrieve(user_message)` returns `True`:
1. `llm.embed(user_message)` requests an embedding vector from Ollama (`nomic-embed-text-v2-moe`).
2. Vector is L2-normalized: `faiss.normalize_L2(vec)`.
3. `memory.search(embedding, k=3)` queries the FAISS `IndexFlatL2`.
4. Metadata matches are extracted from `Backend/data/memory/index_meta.json`.
5. A memory context block is synthesized:
   ```text
   Relevant context from past sessions:
   - <raw_summary>
     Themes: <themes>
     People: <people>
     Locations: <locations>
     Activities: <activities>
     Unresolved: <unresolved>
     Tone: <emotional_tone>
   ```
6. Context block is appended to `OLLIE_SYSTEM_PROMPT` before calling `llm.chat()`.

```mermaid
flowchart TD
    UserMsg["User sends message: 'Do you remember what I said about Jake?'"]
    RegexCheck{"Regex Match against\n_RETRIEVAL_PATTERNS?"}
    DirectChat["Invoke LLM with default OLLIE_SYSTEM_PROMPT"]
    EmbedQuery["Generate embedding vector via nomic-embed-text-v2-moe"]
    FAISSSearch["faiss.IndexFlatL2.search(query, k=3)"]
    MetaLookup["Lookup metadata entries in index_meta.json"]
    FormatPrompt["Inject 'Relevant context from past sessions' into System Prompt"]
    InvokeLLM["Invoke LLM (Gemma 4) with Augmented System Prompt"]

    UserMsg --> RegexCheck
    RegexCheck -- No --> DirectChat
    RegexCheck -- Yes --> EmbedQuery
    EmbedQuery --> FAISSSearch
    FAISSSearch --> MetaLookup
    MetaLookup --> FormatPrompt
    FormatPrompt --> InvokeLLM
```

---

## 6. Persistence & Data Storage Architecture

Innerlooop uses zero relational databases. All persistent data is stored as human-readable JSON files and binary FAISS index files on the local filesystem under `Backend/data/`:

```
Backend/data/
├── sessions/
│   ├── {uuid-1}.json
│   └── {uuid-2}.json
├── summaries/
│   ├── {uuid-1}_summary.json
│   └── {uuid-2}_summary.json
├── memory/
│   ├── index.faiss
│   └── index_meta.json
├── profile.json
├── introspection.json
└── starters.json
```

- **Sessions (`sessions/{uuid}.json`):** Chronological log of `{ role, content, image_b64? }` objects plus session creation timestamp.
- **Summaries (`summaries/{uuid}_summary.json`):** Structured output extracted after a session ends.
- **Vector Index (`memory/index.faiss` & `index_meta.json`):** Binary FAISS index and JSON array mapping FAISS integer IDs to session metadata.
- **Profile (`profile.json`):** User's static demographic data (`name`, `age`, `location`, `occupation`, `timezone`).
- **Introspection (`introspection.json`):** Holistic psychological synthesis generated across the last 10 session summaries.
- **Starters (`starters.json`):** Array of generated conversation prompts.

---

## 7. Application Startup Sequence & Environment Resolution

### 7.1 Development Mode Startup
1. **Ollama Service:** User starts Ollama locally (`ollama serve`). Ensures `gemma4` and `nomic-embed-text-v2-moe` models are installed.
2. **Backend Server:**
   ```powershell
   cd Backend
   fastapi run main.py
   # Listens on http://localhost:8000
   ```
3. **Frontend Server:**
   ```powershell
   cd Frontend
   npm run dev
   # Vite starts on http://localhost:5173 (or 5174 if 5173 is busy)
   # Proxies /api/* to http://localhost:8000/*
   ```

### 7.2 Electron Desktop Startup
When executing `npm run electron:dev`:
1. `concurrently` starts `npm run dev` (Vite) and `electron .`.
2. Electron's `main.js` enters `app.whenReady()`.
3. In dev mode, it polls `http://localhost:5173` via `waitForServer(30000)`.
4. Once port 5173 responds, Electron opens the BrowserWindow and navigates to `http://localhost:5173`.
5. In production mode, Electron spawns `fastapi run main.py`, polls `http://localhost:8000/health`, and loads `dist/index.html`.
