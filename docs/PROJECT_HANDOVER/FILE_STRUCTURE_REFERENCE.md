# INNERLOOOP — REPOSITORY FILE STRUCTURE & DIRECTORY REFERENCE

> **Document Type:** File System & Source Code Topology  
> **Source Verification:** Fully indexed against real filesystem contents  
> **Target Audience:** Developers navigating the codebase, AI Development Assistants  

---

## 1. Directory Tree Overview

```
innerlooop/
├── .gitignore                          # Git exclusions
├── CLAUDE.md                           # Legacy Claude development guide
├── README.md                           # Primary user-facing documentation
├── restore_repo.py                     # Repository restoration helper script
├── image.png                           # Mascot & banner graphic
│
├── Backend/                            # Python FastAPI Application
│   ├── main.py                         # FastAPI application entrypoint & CORS
│   ├── llm.py                          # Ollama chat and embedding client wrapper
│   ├── storage.py                      # Flat-file JSON persistence engine
│   ├── memory.py                       # FAISS vector memory search & upsert
│   ├── summarizer.py                   # Post-session extraction & memory pipeline
│   ├── introspection.py                # Longitudinal self-portrait synthesis
│   ├── requirements.txt                # Python package dependencies
│   ├── routers/                        # API route controllers
│   │   ├── __init__.py                 # Router package initializer
│   │   ├── sessions.py                 # Chat turns, session lifecycle, Ollie prompt
│   │   ├── starters.py                 # Conversation starters ("Ripples")
│   │   └── profile.py                  # User profile and introspection routes
│   └── data/                           # Localhost runtime data directory
│       ├── sessions/                   # {session_id}.json conversation histories
│       ├── summaries/                  # {session_id}_summary.json structured insights
│       ├── memory/                     # index.faiss and index_meta.json
│       ├── profile.json                # User demographic details
│       ├── introspection.json          # Holistic synthesis snapshot
│       └── starters.json               # Generated conversation starters
│
├── Frontend/                           # React 19 + Vite + Tailwind SPA
│   ├── index.html                      # HTML entrypoint with typography imports
│   ├── package.json                    # Frontend dependencies & scripts
│   ├── package-lock.json               # NPM dependency lockfile
│   ├── vite.config.js                  # Vite configuration & /api proxy
│   ├── tailwind.config.js              # Custom "Serene Harbor" theme tokens
│   ├── postcss.config.js               # PostCSS Tailwind/Autoprefixer config
│   ├── eslint.config.js                # ESLint linter configuration
│   ├── README.md                       # Frontend package notes
│   ├── assets/                         # Desktop application assets (icon.png)
│   ├── public/                         # Static assets (ollie.png, icons.svg)
│   ├── electron/                       # Desktop application wrapper
│   │   ├── main.js                     # Electron main process & child process manager
│   │   ├── preload.js                  # Context bridge exposing platform info
│   │   └── package.json                # CommonJS marker for Electron
│   ├── src/                            # React application source
│   │   ├── main.jsx                    # React root DOM mounting
│   │   ├── App.jsx                     # Top-level Router & layout container
│   │   ├── api.js                      # Centralized fetch API client with timeout
│   │   ├── index.css                   # Global Tailwind imports & custom glass classes
│   │   ├── components/                 # Reusable UI widgets
│   │   │   ├── Navbar.jsx              # Fixed navigation header with glassmorphism
│   │   │   └── Footer.jsx              # Application footer
│   │   └── pages/                      # View components
│   │       ├── HomePage.jsx            # Hero section, Ollie mascot, Ripples
│   │       ├── DeepDivePage.jsx        # Conversational chat view & history sidebar
│   │       ├── IntrospectionPage.jsx   # Bento-grid self-portrait dashboard
│   │       └── PlaceholderPage.jsx     # Fallback view for unbuilt routes
│   └── stitch/                         # Design system prototypes & mockups
│       ├── otter_serenity/DESIGN.md    # Design manifesto & styling rules
│       ├── conversation_minimalist_style/
│       ├── homepage_otter_serenity_simplified/
│       └── introspection_otter_serenity/
│
└── docs/                               # Project Documentation
    ├── idea.md                         # Original product vision & concept notes
    └── PROJECT_HANDOVER/               # Comprehensive Handover Package (10 docs)
        ├── MASTER_PROJECT_CONTEXT.md
        ├── TECHNICAL_ARCHITECTURE.md
        ├── API_REFERENCE.md
        ├── FEATURE_IMPLEMENTATION_MAP.md
        ├── DATABASE_AND_MEMORY.md
        ├── SETUP_AND_EXECUTION_GUIDE.md
        ├── BUGS_AND_TEST_REPORT.md
        ├── DEVELOPMENT_ROADMAP.md
        ├── FILE_STRUCTURE_REFERENCE.md
        └── AI_HANDOVER_PROMPT.md
```

---

## 2. Detailed File Index & Responsibilities

### 2.1 Root Files

| File Name | Purpose & Contents | Key Dependencies |
|---|---|---|
| `CLAUDE.md` | Developer instructions and architecture summary written for earlier development turns. Contains concise API and schema outlines. | None |
| `README.md` | Primary user-facing README explaining product philosophy, local installation, and usage instructions. | None |
| `restore_repo.py` | Python utility script that uses `git ls-tree` and `git show` to unpack repository files while skipping Windows `:Zone.Identifier` metadata artifacts. | Python `subprocess`, `pathlib` |
| `.gitignore` | Ignores Python `venv/`, `__pycache__/`, Node `node_modules/`, `dist/`, release bundles, and `.DS_Store`. | Git |

---

### 2.2 Backend Files (`Backend/`)

| File Name | Primary Function / Scope | Key Functions & Classes |
|---|---|---|
| `Backend/main.py` | Initializes FastAPI app, configures CORS, mounts routers, and serves `/health` endpoint. | `health()` |
| `Backend/llm.py` | Interfaces with Ollama daemon. Manages chat invocations and embedding queries via `langchain-ollama`. | `chat()`, `embed()`, `list_installed_models()`, `get_model_status()` |
| `Backend/storage.py` | Central flat-file JSON I/O manager. Handles atomic writes and queries for sessions, summaries, profiles, and starters. | `create_session()`, `get_session()`, `list_sessions()`, `append_message()`, `save_summary()`, `get_profile()`, `get_introspection()` |
| `Backend/memory.py` | Encapsulates FAISS CPU vector index. Normalizes vectors, persists `index.faiss` to disk, and executes nearest-neighbor searches. | `load()`, `save()`, `upsert()`, `search()` |
| `Backend/summarizer.py` | Post-session extraction pipeline. Formats conversation, calls LLM with `SUMMARY_SYSTEM_PROMPT`, extracts entities, and upserts to FAISS. | `run()`, `_build_summary()`, `_build_embed_text()`, `_normalise_people()` |
| `Backend/introspection.py` | Weekly / on-demand synthesis pipeline. Combines the last 10 session summaries and calls LLM to generate holistic self-portrait. | `run()`, `_build_introspection()` |
| `Backend/requirements.txt` | Explicit list of pinned Python dependencies (FastAPI, FAISS, LangChain, Pydantic, etc.). | pip |
| `Backend/routers/sessions.py` | Primary controller for journaling sessions, message sending, memory keyword detection, and session wrap-up. | `create_session()`, `list_sessions()`, `get_messages()`, `send_message()`, `end_session()` |
| `Backend/routers/starters.py` | Controller for retrieving and generating personalized conversation starters. | `get_starters()`, `generate_starters()` |
| `Backend/routers/profile.py` | Controller for reading user profile and generating/reading introspection data. | `get_profile()`, `get_introspection()`, `create_introspection()` |

---

### 2.3 Frontend Files (`Frontend/`)

| File Name | Primary Function / Scope | Key Components & Exports |
|---|---|---|
| `Frontend/vite.config.js` | Vite bundler config. Implements React plugin, relative asset URLs, and `/api` proxy target `http://localhost:8000`. | Vite configuration |
| `Frontend/tailwind.config.js` | Tailwind CSS configuration defining the "Serene Harbor" theme palette, font families, and container radiuses. | Tailwind config |
| `Frontend/index.html` | HTML template loading Google Fonts (*Plus Jakarta Sans*, *Be Vietnam Pro*, *Material Symbols Outlined*) and mounting React root. | Root HTML document |
| `Frontend/src/main.jsx` | React application entrypoint. Mounts `<App />` into `#root` within `<StrictMode>`. | Entrypoint |
| `Frontend/src/App.jsx` | Top-level routing component. Configures `HashRouter`, mounts `<Navbar />`, `<Footer />`, and page routes. | `App()` |
| `Frontend/src/api.js` | Unified HTTP fetch client. Handles base URL resolution, 45s request timeouts, and error message classification. | `api`, `classifyRequestError()` |
| `Frontend/src/index.css` | Global styling rules, Tailwind directives, custom scrollbars, and glassmorphic backdrop filters. | CSS stylesheet |
| `Frontend/src/components/Navbar.jsx` | Persistent top navigation bar displaying Ollie logo, app title, and links to Conversations and Introspection. | `Navbar()` |
| `Frontend/src/components/Footer.jsx` | Footer component showing copyright, tagline, and navigation links. | `Footer()` |
| `Frontend/src/pages/HomePage.jsx` | Landing view featuring personalized greeting, animated Ollie mascot illustration, Ripples sidebar, and New Conversation FAB. | `HomePage()` |
| `Frontend/src/pages/DeepDivePage.jsx` | Main conversational journaling interface. Left sidebar displays past sessions; right pane contains chat thread, image preview, and input toolbar. | `DeepDivePage()` |
| `Frontend/src/pages/IntrospectionPage.jsx` | Bento-grid analytics dashboard visualizing the synthesized self-portrait (mood, focus, mental health patterns, people, achievements). | `IntrospectionPage()` |
| `Frontend/src/pages/PlaceholderPage.jsx` | Minimal placeholder view for unbuilt routes (`/currents` and `/archives`). | `PlaceholderPage()` |
| `Frontend/electron/main.js` | Electron desktop wrapper. Handles window management, external URL interception, and production backend child process spawning. | `createWindow()`, `startBackend()` |
| `Frontend/electron/preload.js` | Secure preload script exposing platform details to the renderer context. | `window.electronAPI` |
| `Frontend/stitch/otter_serenity/DESIGN.md` | Design specification outlining the "Serene Harbor" aesthetic, "No-Line" rule, and tonal elevation principles. | Design reference |
