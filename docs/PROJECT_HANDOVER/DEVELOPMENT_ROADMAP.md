# INNERLOOOP — COMPREHENSIVE DEVELOPMENT ROADMAP

> **Document Type:** Strategic Technical Roadmap & Phased Execution Plan  
> **Status:** Proposed Architecture & Execution Strategy  
> **Target Audience:** Lead Architects, Full-Stack Engineers, AI Specialists  

---

## Roadmap Overview

This roadmap defines the sequential, risk-mitigated path for stabilizing, hardening, refining, and extending Innerlooop. Each phase is self-contained with explicit objectives, modified files, architectural requirements, expected outcomes, and verifiable test criteria.

```mermaid
flowchart TD
    P1["Phase 1: Environment & Startup Stability"] --> P2["Phase 2: Core Conversation Hardening"]
    P2 --> P3["Phase 3: AI Response Quality & Persona"]
    P3 --> P4["Phase 4: Semantic Memory & Context Retrieval"]
    P4 --> P5["Phase 5: Longitudinal Introspection Refinement"]
    P5 --> P6["Phase 6: Conversation Starters & Personalization"]
    P6 --> P7["Phase 7: UI/UX & Design Polish"]
    P7 --> P8["Phase 8: Performance & Storage Optimization"]
    P8 --> P9["Phase 9: Local Security & Encryption"]
    P9 --> P10["Phase 10: Desktop Packaging & Release Delivery"]
```

---

## Phase 1: Environment and Startup Stability

### Objective
Eliminate runtime ambiguities, establish predictable port bindings on Windows, resolve Electron dev-mode desynchronization, and harden process lifecycles.

### Relevant Files
- `Frontend/vite.config.js`
- `Frontend/electron/main.js`
- `Backend/llm.py`
- `Backend/main.py`

### Required Changes
1. **Strict Port Enforcement:** Update `Frontend/vite.config.js` to set `server.port = 5173` and `server.strictPort = true`.
2. **Dynamic Electron Port Detection:** In `Frontend/electron/main.js`, read the dev port from an environment variable (`VITE_PORT ?? 5173`) and implement active retry polling.
3. **Windows Process Cleanup:** Replace direct `backendProcess.kill()` with Windows `tree-kill` or `taskkill /pid <PID> /T /F` to prevent orphaned Uvicorn processes.
4. **Pass Base URL to LangChain:** Update `Backend/llm.py` so `ChatOllama` and `OllamaEmbeddings` receive `base_url=OLLAMA_BASE_URL`.

### Dependencies
- Node.js runtime, npm dependencies, Python virtual environment.

### Expected Outcome
Vite and Electron run without port mismatches. Electron windows launch reliably. Clean process termination on application quit.

### Testing Criteria
- Launch `npm run dev` with another process occupying port 5173; verify clear error message or managed port handover.
- Launch `npm run electron:dev`; verify Electron window connects immediately without 30-second timeout.
- Exit Electron; verify that no orphaned Python or Uvicorn processes remain in Windows Task Manager.

---

## Phase 2: Core Conversation Hardening

### Objective
Harden message persistence, resolve Windows character encoding vulnerabilities, and introduce session management operations (deletion, renaming).

### Relevant Files
- `Backend/storage.py`
- `Backend/routers/sessions.py`
- `Frontend/src/api.js`
- `Frontend/src/pages/DeepDivePage.jsx`

### Required Changes
1. **Explicit UTF-8 Encoding:** Audit all `Path.read_text()` and `Path.write_text()` calls in `storage.py` and enforce `encoding="utf-8"`.
2. **Session Deletion & Renaming:**
   - Add `DELETE /sessions/{session_id}` endpoint in `Backend/routers/sessions.py`.
   - Add `PATCH /sessions/{session_id}` to allow custom session titles (stored in session JSON).
3. **Session State Indicators:** Explicitly mark ended sessions in the session JSON file (`"is_ended": true`) so subsequent calls to `POST /messages` cannot accidentally mutate finalized sessions.

### Dependencies
- Phase 1 stability.

### Expected Outcome
User can send emojis and international characters without crashing the backend. Sessions can be deleted and renamed from the UI.

### Testing Criteria
- Post messages containing complex emojis (`😊`, `🦦`, `✨`) and non-Latin alphabets; verify disk files write cleanly and reload intact.
- Delete a session from the sidebar; verify file deletion from `Backend/data/sessions/` and UI updates immediately.

---

## Phase 3: AI Response Quality and Personality

### Objective
Refine Ollie's conversational pacing, ensure strict adherence to single follow-up questions, prevent tone drift, and implement resilient error recovery.

### Relevant Files
- `Backend/routers/sessions.py`
- `Backend/llm.py`
- `Frontend/src/pages/DeepDivePage.jsx`

### Required Changes
1. **System Prompt Tuning:** Refine `OLLIE_SYSTEM_PROMPT` to add few-shot conversational examples demonstrating ideal length, tone, and otter pun frequency.
2. **Context Window Windowing:** Cap conversation history sent to `llm.chat()` to the last 15-20 turns to prevent context window saturation and latency spikes on long journaling threads.
3. **Granular Model Selection:** Provide a mechanism (in `Backend/llm.py`) to fall back gracefully between models (e.g. `gemma2:9b` $\rightarrow$ `gemma2:2b`) based on local GPU capabilities.

### Dependencies
- Working Ollama service.

### Expected Outcome
Ollie maintains an empathetic, grounded tone without verbosity. Latency remains low even in lengthy sessions.

### Testing Criteria
- Conduct a 30-turn continuous conversation; verify latency does not degrade and Ollie continues asking only one question at a time.

---

## Phase 4: Semantic Memory and Contextual Awareness

### Objective
Harden FAISS indexing, fix negative index retrieval bugs, prevent JSON parsing crashes in post-session summarization, and expand memory retrieval intelligence.

### Relevant Files
- `Backend/memory.py`
- `Backend/summarizer.py`
- `Backend/routers/sessions.py`

### Required Changes
1. **Resilient JSON Cleaning:** Introduce `clean_json(raw_text)` in `summarizer.py` to strip markdown code fences (` ```json ... ``` `) before calling `json.loads()`.
2. **FAISS Boundary Checking:** Fix `memory.py:search()` to ensure `0 <= i < len(_meta)`.
3. **Hybrid Retrieval:** Supplement the keyword regex (`_RETRIEVAL_PATTERNS`) with an embedding similarity threshold check to allow implicit semantic recall.
4. **Summary Entity Expansion:** Ensure all normalized entities (`people`, `locations`, `activities`) are safely handled regardless of whether the model outputs strings or nested objects.

### Dependencies
- Phase 2 UTF-8 storage.

### Expected Outcome
Post-session summarization never crashes on markdown code fences. FAISS searches return accurate nearest neighbors without index traps.

### Testing Criteria
- Complete a session discussing specific friends and places, click "Wrap up", and verify summary JSON is written and FAISS vector count increments.
- In a new session, mention a person from the prior session without using temporal keywords; verify Ollie accurately references the context.

---

## Phase 5: Longitudinal Introspection Improvements

### Objective
Enhance the holistic self-portrait synthesis, include geographical patterns, and provide rich visual analytics in the Bento-grid UI.

### Relevant Files
- `Backend/introspection.py`
- `Backend/routers/profile.py`
- `Frontend/src/pages/IntrospectionPage.jsx`

### Required Changes
1. **Include Locations in Synthesis:** Update `Backend/introspection.py:_build_introspection()` to pass `locations` from session summaries into the prompt.
2. **Resilient JSON Parser:** Add markdown fence stripping to `introspection.py` before `json.loads()`.
3. **Profile Edit Modal:** Add an "Edit Profile" modal in `IntrospectionPage.jsx` allowing users to update `name`, `occupation`, `location`, and `timezone` directly in the UI via `PUT /profile/`.
4. **Progressive Synthesis Insights:** Display visual timeline tags showing how emotional themes evolve over time.

### Dependencies
- Phase 4 summarization stability.

### Expected Outcome
Introspection page accurately reflects all life dimensions (including geography). Users can update their profile without editing raw JSON files.

### Testing Criteria
- Click "Regenerate" on `IntrospectionPage.jsx`; verify the dashboard updates with newly synthesized cards.
- Update user profile in the UI; verify `profile.json` is modified and changes appear across all views.

---

## Phase 6: Conversation Starters and Personalization

### Objective
Connect the starter generation pipeline to the frontend UI, provide fallback static starters, and enable seamless new session seeding.

### Relevant Files
- `Backend/routers/starters.py`
- `Frontend/src/api.js`
- `Frontend/src/pages/HomePage.jsx`

### Required Changes
1. **Frontend API Binding:** Add `api.generateStarters = () => request('POST', '/starters/generate')` in `src/api.js`.
2. **Generate Button in UI:** Add a "Refresh Starters" / "Generate" button in the Ripples section of `HomePage.jsx`.
3. **Static Fallback Starters:** In `Backend/routers/starters.py:get_starters()`, if `starters.json` is missing or empty, return high-quality curated default starters rather than an empty array.

### Dependencies
- Phase 5 introspection pipeline.

### Expected Outcome
Home page never shows "No starters available". Users can generate fresh, personalized starters with one click.

### Testing Criteria
- Open `HomePage.jsx` with an empty data directory; verify default starters appear.
- Click "Refresh Starters"; verify backend generates 3 personalized prompts and updates the UI.

---

## Phase 7: UI/UX Polish and Navigation Completion

### Objective
Complete orphaned routes, adhere strictly to the "Serene Harbor" design system, and implement a persistent offline connection status indicator.

### Relevant Files
- `Frontend/src/components/Navbar.jsx`
- `Frontend/src/pages/PlaceholderPage.jsx`
- `Frontend/src/pages/DeepDivePage.jsx`
- `Frontend/stitch/otter_serenity/DESIGN.md`

### Required Changes
1. **Navbar Navigation Links:** Add links for "Currents" and "Archives" (or cleanly remove unused routes if deferred).
2. **Persistent Status Pill:** Add an unobtrusive connection status indicator in `Navbar.jsx` showing whether Ollama and the backend are active (green / amber / red).
3. **Mobile Drawer Menu:** Implement the mobile menu toggle in `DeepDivePage.jsx` (currently an unbound icon button).

### Dependencies
- Phase 1 & 6 frontend components.

### Expected Outcome
Polished navigation, clear real-time system status, fully responsive mobile and tablet views.

### Testing Criteria
- Resize browser window to mobile width (<768px); verify session sidebar drawer opens and closes cleanly.
- Shut down Ollama; verify Navbar status pill reflects offline status without needing to send a message.

---

## Phase 8: Performance and Storage Optimization

### Objective
Optimize file storage, separate binary media from JSON transcripts, and convert blocking I/O to asynchronous execution.

### Relevant Files
- `Backend/storage.py`
- `Backend/routers/*.py`
- `Frontend/src/pages/DeepDivePage.jsx`

### Required Changes
1. **Disk Storage for Media:** Stop storing raw base64 strings in `sessions/*.json`. Save images to `Backend/data/media/{uuid}.jpg` and store only the relative file path.
2. **Async Disk Operations:** Convert file reading/writing in `storage.py` to `aiofiles` or execute blocking I/O via `anyio.to_thread.run_sync()`.
3. **Vector Cache Management:** Implement singleton thread-safe FAISS index management.

### Dependencies
- Phase 2 & 4 backend pipelines.

### Expected Outcome
Session JSON files remain tiny (<50KB). Server handles concurrent requests without blocking event loop threads.

### Testing Criteria
- Attach five 5MB photos across a session; verify session JSON file size remains under 20KB and images load rapidly from disk.

---

## Phase 9: Local Security and Data Privacy

### Objective
Implement optional local encryption-at-rest for journal files, ensure complete local isolation, and sanitize all input vectors.

### Relevant Files
- `Backend/storage.py`
- `Backend/memory.py`

### Required Changes
1. **Local Encryption at Rest (Optional Passphrase):** Provide an optional AES-256-GCM encryption layer via `cryptography.fernet` for `Backend/data/` files, unlocked by a user session password.
2. **Vector Index Anonymization:** Ensure FAISS metadata stores anonymized session IDs rather than raw plaintext if encryption is active.
3. **No-Cloud Assertion Guardrails:** Add automated tests asserting that no external HTTP requests can be initiated by any backend dependency.

### Dependencies
- Phase 8 storage engine refactoring.

### Expected Outcome
User data is mathematically protected against local disk forensics if the device is lost or stolen.

### Testing Criteria
- Enable encryption, inspect files in `Backend/data/sessions/`; confirm contents are unreadable ciphertext without the user key.

---

## Phase 10: Packaging, Distribution and Final Verification

### Objective
Build, sign, package, and test standalone desktop installers for Windows 11 and macOS.

### Relevant Files
- `Frontend/electron/main.js`
- `Frontend/package.json`
- `Frontend/electron-builder.json` (or inline config)

### Required Changes
1. **PyInstaller Backend Bundling:** Package the FastAPI backend and Python runtime using PyInstaller into a standalone executable (`innerlooop-backend.exe`).
2. **Electron Builder Configuration:** Configure `electron-builder` to package the PyInstaller binary alongside the Electron frontend into an NSIS installer for Windows.
3. **First-Run Setup Wizard:** Add a first-run onboarding screen that verifies Ollama installation and offers to pull models automatically.

### Dependencies
- All prior phases completed and verified.

### Expected Outcome
A single-click installer (`.exe`) that installs Innerlooop, starts the backend automatically, and guides the user through local model preparation.

### Testing Criteria
- Install on a clean Windows 11 machine without Python or Node pre-installed; verify application installs, connects to local Ollama, and operates seamlessly.
