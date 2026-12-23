# INNERLOOOP — MASTER PROJECT CONTEXT & COMPREHENSIVE HANDOVER

> **Document Type:** Master Architectural & Technical Context  
> **Target Audience:** Incoming AI Engineering Assistants (e.g., ChatGPT, Claude), Senior Architects, Full-Stack Developers  
> **Project Name:** Innerlooop (`innerlooop` — three 'o's)  
> **Repository Location:** `innerlooop/`  
> **Audit Date:** November 2026  
> **Author:** Antigravity Senior Software Architecture & AI Engineering Team  

---

## 1. Executive Summary & Purpose of This Document

This document serves as the single source of truth for the **Innerlooop** project. It is authored specifically to allow an incoming AI assistant or developer to take over the codebase without needing any prior conversational context or historical chat logs.

Innerlooop is an on-device, privacy-preserving conversational journaling application. Instead of asking users to type into an intimidating blank text area, it provides an empathetic, curious, and memory-retaining AI companion named **Ollie the Otter**. Innerlooop processes natural conversation turns into ongoing structured understanding, maintains semantic memory across past sessions using local vector search (FAISS), synthesizes holistic self-portraits (Introspection), and offers personalized conversation starters ("Ripples") to lower emotional and cognitive friction.

All components—frontend, backend, AI models, vector memory, and persistent storage—are architected to operate **100% locally on the user's personal machine**. No user notes, chat logs, embeddings, or emotional evaluations leave the device.

---

## 2. Product Concept & Vision

### 2.1 The Core Problem
Conventional journaling applications (e.g., Day One, Apple Journal, Notion templates) suffer from two fundamental design flaws:
1. **The Blank Page Problem:** Users facing stress, anxiety, emotional burnout, or executive dysfunction find staring at an empty cursor paralyzing.
2. **The Amnesiac Archive:** Traditional journals store entries as disconnected text blobs or tags. They do not synthesize long-term patterns, remember important people or unresolved conflicts, or support continuity. Every day starts from zero.

### 2.2 The Solution
Innerlooop inverts the journaling paradigm:
- **Conversation IS the Journal Entry:** Users talk to Ollie. Ollie listens, asks concise, focused follow-up questions, and helps the user unpack complex feelings in real time.
- **Active Memory & Background Synthesis:** After each session ends, an asynchronous background worker extracts key themes, emotional tone, mentioned individuals, locations, activities, and open threads. These are saved locally as structured summaries and vectorized into an on-device FAISS index.
- **Longitudinal Introspection:** Over multiple sessions, the app synthesizes a comprehensive psychological and lifestyle self-portrait (interests, emotional triggers, achievements, resilience markers).
- **Proactive Conversation Starters ("Ripples"):** Home and session views surface dynamic prompts derived directly from recent user themes and current emotional focus.

### 2.3 Companion Persona: Ollie the Otter
- **Character:** Ollie is an otter. Otters are social, playful, warm, and grounded.
- **Tone:** Conversational, empathetic, concise, forward-looking, and curious.
- **Communication Directives:**
  - Ollie never acts clinical, sterile, diagnostic, or dismissive.
  - Ollie validates feelings without spiraling into negative wallowing.
  - Ollie asks exactly **one** focused follow-up question per turn to avoid cognitive overload.
  - Ollie naturally incorporates tasteful, light otter puns when appropriate (e.g., *"I'm all ears—and whiskers!"*, *"Otter-ly glad you shared that"*, *"Let's dive in"*).
  - When memory context is retrieved, Ollie references past discussions naturally like a genuine friend rather than an analytical database query.

### 2.4 Target Audience
- Young adults, students, knowledge workers, and individuals experiencing anxiety, overwhelm, or procrastination.
- People who want self-reflection support but resist traditional blank-form journaling.
- Users who value absolute privacy and reject cloud-based AI storage of their intimate thoughts.

---

## 3. Technology Stack Overview

| Tier | Component / Technology | Exact Version / Implementation | Notes |
|---|---|---|---|
| **Frontend Framework** | React 19 | `^19.2.4` via Vite `8.0.4` | Single Page Application using `@vitejs/plugin-react` |
| **Frontend Routing** | React Router DOM | `^7.14.0` | Implemented via `HashRouter` (aliased as `BrowserRouter`) |
| **Frontend Styling** | Tailwind CSS 3 | `^3.4.19` | Custom "Serene Harbor" theme, glassmorphism, custom typography |
| **Markdown Rendering**| `react-markdown` | `^10.1.0` | Used in chat bubbles for Ollie's markdown responses |
| **Desktop Wrapper** | Electron | `^41.2.0` with `electron-builder ^26.8.1` | Wraps web frontend; manages production FastAPI child process |
| **Backend Framework** | FastAPI | `0.128.8` | ASGI app with CORS, `BackgroundTasks`, and Pydantic validation |
| **Server Engine** | Uvicorn / FastAPI CLI | `fastapi-cli 0.0.22` / `httptools 0.7.1` | Run via `fastapi run main.py` or `uvicorn main:app` |
| **Local LLM Engine** | Ollama | REST API on `http://localhost:11434` | Chat model: `gemma4` (configurable via `Backend/llm.py`) |
| **Embedding Engine** | Ollama Embeddings | Nomic Embed via Ollama | Model: `nomic-embed-text-v2-moe` |
| **LLM Client Layer** | `langchain-ollama` | `0.3.10` (`ChatOllama`, `OllamaEmbeddings`) | Manages prompt messages, invoke calls, and embeddings |
| **Vector Memory** | FAISS CPU | `faiss-cpu 1.13.0` | `IndexFlatL2` with L2-normalized cosine distance |
| **Data Persistence** | Flat JSON files | Python `json` + `pathlib.Path` | Local disk storage under `Backend/data/` |
| **Image Handling** | Base64 Encoded JPEG/PNG | Multimodal payload in LangChain | Drag-and-drop & file picker support in chat input |

---

## 4. High-Level Architecture & Lifecycle

```mermaid
flowchart TD
    subgraph Client ["Client Layer (Desktop / Browser)"]
        UI["React 19 SPA (Vite / Electron)"]
        Home["HomePage (Ripples)"]
        Chat["DeepDivePage (Chat Interface)"]
        Intro["IntrospectionPage (Bento Grid)"]
        APIClient["src/api.js (Fetch + AbortController)"]
    end

    subgraph BackendLayer ["Backend Layer (FastAPI)"]
        FastAPIApp["Backend/main.py"]
        RouterSessions["routers/sessions.py"]
        RouterStarters["routers/starters.py"]
        RouterProfile["routers/profile.py"]
        BGTask["FastAPI BackgroundTasks"]
    end

    subgraph LogicLayer ["Core Business & AI Logic"]
        LLMModule["Backend/llm.py (ChatOllama & OllamaEmbeddings)"]
        MemoryModule["Backend/memory.py (FAISS IndexFlatL2)"]
        SummarizerModule["Backend/summarizer.py"]
        IntrospectionModule["Backend/introspection.py"]
        StorageModule["Backend/storage.py"]
    end

    subgraph StorageLayer ["Local Storage (Backend/data/)"]
        SessionsJSON["data/sessions/{id}.json"]
        SummariesJSON["data/summaries/{id}_summary.json"]
        FAISSIndex["data/memory/index.faiss & index_meta.json"]
        ProfileJSON["data/profile.json"]
        IntrospectionJSON["data/introspection.json"]
        StartersJSON["data/starters.json"]
    end

    subgraph LocalOllama ["Local AI Engine (Ollama:11434)"]
        OllamaChat["Gemma Model (Chat)"]
        OllamaEmbed["Nomic Embed Model (Vectors)"]
    end

    UI --> APIClient
    APIClient -->|HTTP / JSON| FastAPIApp
    FastAPIApp --> RouterSessions
    FastAPIApp --> RouterStarters
    FastAPIApp --> RouterProfile

    RouterSessions --> StorageModule
    RouterSessions --> MemoryModule
    RouterSessions --> LLMModule
    RouterSessions -->|Trigger Wrap up| BGTask

    BGTask --> SummarizerModule
    SummarizerModule --> LLMModule
    SummarizerModule --> MemoryModule
    SummarizerModule --> StorageModule

    RouterStarters --> StorageModule
    RouterStarters --> LLMModule
    RouterProfile --> StorageModule
    RouterProfile --> IntrospectionModule
    IntrospectionModule --> LLMModule

    StorageModule --> SessionsJSON
    StorageModule --> SummariesJSON
    StorageModule --> ProfileJSON
    StorageModule --> IntrospectionJSON
    StorageModule --> StartersJSON
    MemoryModule --> FAISSIndex

    LLMModule -->|REST http://localhost:11434| LocalOllama
```

---

## 5. Summary of Real Codebase Audit Findings

A complete physical inspection of the repository revealed key facts, deviations from documentation, and operational nuances:

### 5.1 Real Data Already Present
The repository is **not** an empty shell. In `Backend/data/`, real session histories, summaries, and FAISS vector index files already exist from prior testing:
- Two completed sessions with summaries and vector records (`757673f7...` and `da8ae612...`).
- One empty session (`7c2d8e0e...`).
- A built FAISS index file (`index.faiss`) and metadata file (`index_meta.json`).
- `profile.json`, `introspection.json`, and `starters.json` have not yet been generated in `Backend/data/`.

### 5.2 Frontend Port Resolution (5173 vs 5174)
- `README.md` documents Vite running on `http://localhost:5173`.
- In actual operation, the frontend was observed at `http://localhost:5174`.
- **Root Cause Verified in Code:** In `Frontend/vite.config.js`, no fixed port or `strictPort: true` is configured. When port 5173 is occupied (e.g., by another dev server or background task), Vite automatically and silently increments its port to `5174`.
- **Electron Impact:** In `Frontend/electron/main.js` (lines 89 and 118), the dev URL is hardcoded to `http://localhost:5173`. When Vite falls back to 5174, Electron times out waiting for 5173 and fails to render the application.

### 5.3 Offline Error Banner ("Ollie is offline...")
- When the frontend displays:  
  `"Ollie is offline – make sure Ollama is running with Gemma pulled."`
- **Root Cause Verified in Code:**
  1. `Frontend/src/api.js` has a regex classifier (`classifyRequestError`) that catches HTTP 500/network failures and outputs this warning.
  2. In `Backend/llm.py`, when Ollama is unreachable on `http://localhost:11434`, LangChain throws a connection exception, which `llm.py` catches and re-throws as `RuntimeError("Ollama is not responding on http://localhost:11434.")`.
  3. In `Backend/routers/sessions.py`, unhandled runtime exceptions become HTTP 500 responses.
  4. At the time of this audit, Ollama was neither running nor registered in the Windows system `PATH`.

### 5.4 LLM Model Tagging Discrepancy
- `Backend/llm.py` defines `CHAT_MODEL = "gemma4"` and `EMBED_MODEL = "nomic-embed-text-v2-moe"`.
- In standard Ollama libraries, Gemma models are typically tagged as `gemma:2b`, `gemma:7b`, `gemma2:2b`, `gemma2:9b`, or `gemma2:27b`. A model named `gemma4` requires an exact custom model file or specific tag in Ollama. Attempting `ollama pull gemma4` against the standard library will fail if the tag does not exist.

### 5.5 Endpoint Coverage Discrepancies
- `POST /starters/generate` is fully implemented in the backend, but there is no corresponding UI button or frontend API trigger in `src/api.js` or `HomePage.jsx`. `README.md` claims there is a "Generate" button on the home page, but inspection of `HomePage.jsx` confirms it does not exist.
- Routes `/currents` and `/archives` exist in `Frontend/src/App.jsx` pointing to `PlaceholderPage.jsx`, but are not linked in `Navbar.jsx`.

---

## 6. Development Conventions & Guidelines for Future Agents

When continuing work on Innerlooop, any developer or AI assistant MUST adhere to the following conventions:

1. **Local-Only Guarantee:** Never add third-party cloud analytics, remote telemetry, remote LLM API providers (OpenAI, Anthropic, Gemini cloud), or remote database integrations. Privacy is the core value proposition.
2. **Do Not Redesign the Interface:** The UI follows the strict "Serene Harbor" design system documented in `Frontend/stitch/otter_serenity/DESIGN.md` (no 1px section borders, tonal layering, squircle radii, subtle gradients).
3. **Preserve Ollie's Persona:** System prompts must retain the warm, curious, single-question, otter-pun guidelines. Never make Ollie diagnostic or clinical.
4. **Resilient JSON Parsing:** LLMs frequently wrap JSON responses in markdown code blocks (````json ... ````). All LLM-facing parsers must strip backticks and whitespace before calling `json.loads()`.
5. **Cross-Platform Path & Encoding Safety:** On Windows, always use explicit `encoding="utf-8"` when invoking `Path.read_text()` and `Path.write_text()`. Never assume UTF-8 default encoding in Python on Windows.
6. **Graceful Fallbacks:** If FAISS is uninitialized or Ollama is temporarily degraded, the backend must return clean HTTP error codes and informative error payloads rather than crashing worker threads.

---

## 7. Structure of the Handover Package

The `docs/PROJECT_HANDOVER/` directory contains ten dedicated documentation artifacts:

1. `MASTER_PROJECT_CONTEXT.md` (This document) — High-level context, concept, audit findings, and directives.
2. `TECHNICAL_ARCHITECTURE.md` — Detailed component architecture, data flow, and Mermaid diagrams.
3. `API_REFERENCE.md` — Complete HTTP specification for all FastAPI endpoints.
4. `FEATURE_IMPLEMENTATION_MAP.md` — Code-level mapping of every feature to files, functions, and components.
5. `DATABASE_AND_MEMORY.md` — Schema specifications for JSON files, FAISS vector indexing, and memory retrieval.
6. `SETUP_AND_EXECUTION_GUIDE.md` — Step-by-step instructions for running on Windows 11 (Vite, FastAPI, Electron, Ollama).
7. `BUGS_AND_TEST_REPORT.md` — Comprehensive register of confirmed bugs, potential vulnerabilities, and test results.
8. `DEVELOPMENT_ROADMAP.md` — Structured 10-phase development plan for future iterations.
9. `FILE_STRUCTURE_REFERENCE.md` — Annotated catalog of every important file and directory in the workspace.
10. `AI_HANDOVER_PROMPT.md` — Copy-paste prompt for initializing ChatGPT or another assistant.
