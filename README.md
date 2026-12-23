![Innerloops](image.png)

# Innerloops

A privacy-first, local AI conversational journaling app powered by Ollama, Gemma 4, and FAISS semantic memory — featuring **Ollie the Otter**, persistent personal entity memory, and longitudinal introspection.

**Live Demo:** [https://innerloops.vercel.app](https://innerloops.vercel.app)

> Everything stays on your device. No cloud APIs, no external databases, no telemetry.

---

## Live Preview Mode vs. Local Full Stack

The hosted Vercel demo runs in **Live Preview Mode** because Ollama and Gemma 4 are intentionally kept local on the user's device for privacy and zero-cost inference. Preview Mode uses `localStorage` so you can still start new conversations, chat with Ollie, browse **Past Conversations**, and explore **Introspection** without running a backend.

To run the **full local AI stack** (FastAPI + Ollama + Gemma 4 + FAISS memory):

```powershell
# 1. Pull local models
ollama pull gemma4
ollama pull nomic-embed-text-v2-moe

# 2. Start FastAPI backend (port 8000)
cd Backend
.\venv\Scripts\Activate.ps1
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# 3. Start Vite frontend (port 5173, in a second terminal)
cd Frontend
npm run dev
```

---

## Key Features

- **Conversational Journaling with Ollie:** Warm, focused dialogue with an on-device companion (Ollie the Otter) that removes blank-page friction and supports image attachments.
- **Persistent Personal Entity Memory ("People in your orbit"):** Extracts explicitly mentioned friends, family, colleagues, and acquaintances directly from conversations — including relationships, context, and mention counts — with case-insensitive deduplication, cross-session merging, and safe historical backfill (`Backend/people.py`).
- **On-Device Semantic Recall (FAISS):** Embeds post-session summaries with `nomic-embed-text-v2-moe` and indexes them locally in FAISS so Ollie naturally recalls relevant past conversations and known people.
- **Holistic Introspection Synthesis:** Combines recent session summaries, unsummarized dialogues, and persistent people memory into a structured self-portrait (current focus, mood, interests, achievements, emotional themes, mental health profile, and people cards) with robust JSON parsing and zero-loss merging.
- **Personalized Conversation Starters:** Generates tappable, context-aware prompts from your profile and introspection to eliminate empty-state friction.
- **Hardened Local CPU Reliability:** Tuned request timeouts, explicit UTF-8 persistence, decoupled timeout vs. offline error classification, duplicate-request guards, and an `/health` readiness endpoint that verifies Ollama and model availability.
- **Web & Desktop Ready:** Runs as a React + Vite web app or wrapped in Electron as a desktop application.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS 3, React Router 7, React Markdown |
| **Desktop Wrapper** | Electron 41, electron-builder |
| **Backend** | Python 3.10+, FastAPI, Uvicorn, Pydantic |
| **AI & Embeddings** | Ollama (local), Gemma 4 (`gemma4`), `nomic-embed-text-v2-moe`, LangChain (`langchain-ollama`) |
| **Memory & Storage** | FAISS (`faiss-cpu`) vector index + local JSON files (`Backend/data/`, gitignored) |
| **Background Tasks** | FastAPI `BackgroundTasks` for post-session summarization and indexing |

---

## Architecture / Folder Structure

```text
Innerloops/
├── Backend/
│   ├── main.py              # FastAPI app entry point, CORS, and /health readiness check
│   ├── llm.py               # Ollama chat & embedding client with model status checks
│   ├── memory.py            # FAISS vector index loader, upserter, and semantic search
│   ├── storage.py           # Local JSON persistence (sessions, summaries, profile, people, introspection, starters)
│   ├── people.py            # Personal entity extraction, relationship mapping, and backfill pipeline
│   ├── summarizer.py        # Post-session summary generation, entity sync, and FAISS indexing
│   ├── introspection.py     # Multi-session self-portrait synthesis and people-memory merge
│   ├── requirements.txt     # Python dependencies
│   ├── routers/
│   │   ├── sessions.py      # Session lifecycle, chat turns, memory retrieval, end-session trigger
│   │   ├── profile.py       # Profile, introspection, people memory, and backfill endpoints
│   │   └── starters.py      # Personalized conversation starter retrieval & generation
│   └── data/                # Local-only user data (auto-created, excluded from Git)
├── Frontend/
│   ├── src/
│   │   ├── api.js           # API client with CPU-friendly timeouts and error classification
│   │   ├── App.jsx          # Client-side routing
│   │   ├── components/      # Shared Navbar & Footer
│   │   └── pages/           # HomePage, DeepDivePage, IntrospectionPage
│   ├── electron/            # Electron main & preload scripts
│   ├── assets/ & public/    # App icons and Ollie artwork
│   ├── package.json
│   └── vite.config.js       # Dev server proxy (/api -> http://localhost:8000)
├── docs/
│   └── PROJECT_HANDOVER/    # Architecture, API reference, data model, setup, and roadmap docs
├── .env.example             # Sample environment variables (no real keys)
├── .gitignore
└── README.md
```

### API Overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Check Ollama service, chat model, and embedding model readiness |
| `POST` | `/sessions/` | Create a new journaling session |
| `GET` | `/sessions/` | List past sessions |
| `GET` | `/sessions/{id}/messages` | Retrieve message history for a session |
| `POST` | `/sessions/{id}/messages` | Send a message, extract people, retrieve memory, and get Ollie's reply |
| `POST` | `/sessions/{id}/end` | End a session and trigger background summarization + FAISS indexing |
| `GET` | `/profile/` | Get static user profile |
| `GET` | `/profile/people` | List persistent personal contacts ("People in your orbit") |
| `POST` | `/profile/people/backfill` | Backfill personal entities from historical session logs |
| `GET` | `/profile/introspection` | Get current introspection snapshot merged with people memory |
| `POST` | `/profile/introspection` | Regenerate holistic introspection from recent history |
| `GET` | `/starters/` | Get cached conversation starters |
| `POST` | `/starters/generate` | Generate 3 fresh personalized conversation starters |

---

## Local Setup

### Prerequisites

- [Ollama](https://ollama.com) installed and running locally
- Python 3.10+
- Node.js 18+

### 1. Environment Configuration

Copy the sample env file and adjust values only if you use non-default local URLs (no API keys are required):

```powershell
Copy-Item .env.example .env
```

Environment variables documented in `.env.example`:
- `OLLAMA_BASE_URL` (default: `http://localhost:11434`)
- `VITE_API_BASE` (unset in Vite dev mode; set to `http://localhost:8000` for Electron builds)

### 2. Pull Local Ollama Models

```powershell
ollama pull gemma4
ollama pull nomic-embed-text-v2-moe
```

### 3. Start the Backend (FastAPI)

```powershell
cd Backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn pydantic requests langchain-ollama faiss-cpu numpy
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

> **macOS / Linux:** Replace `.\venv\Scripts\Activate.ps1` with `source venv/bin/activate` and install from `requirements.txt`. On Windows, installing the packages directly avoids Unix-only `uvloop` and source-build issues on Python 3.13+.

The backend API runs at `http://localhost:8000` (interactive docs at `http://localhost:8000/docs`).

### 4. Start the Frontend (Browser)

```powershell
cd Frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:8000`.

### 5. Optional: Run as Electron Desktop App

```powershell
cd Frontend
npm run electron:dev
```

### Optional: Production Build

```powershell
cd Frontend
npm run build
```

---

## Privacy

All conversations, summaries, extracted people records, introspection snapshots, and FAISS embeddings are stored exclusively under `Backend/data/`, which is gitignored and never committed or sent to any external service.

---

Concept inspired by [neutr0nStar/innerlooop](https://github.com/neutr0nStar/innerlooop); independently implemented with additional features and enhancements.
