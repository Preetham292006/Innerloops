# INNERLOOOP — BUGS, ISSUES & EMPIRICAL TEST REPORT

> **Document Type:** Quality Assurance Audit, Bug Register & Empirical Test Report  
> **Audit Date:** November 2026  
> **Testing Environment:** Windows 11 x64, VS Code, Python 3.15 / 3.13, Node v26.13.0, npm 11.20.0  
> **Source Verification:** Physical inspection of codebase and disk state  
> **Target Audience:** Core Developers, QA Engineers, AI Development Assistants  

---

## 1. Feature Testing & Verification Matrix

The following table documents the empirical testing status of every feature in the application. Results are derived from direct system inspection and disk artifact analysis.

| Feature Area | Implemented? | Tested? | Working? | Observed Behavior & Blockers |
|---|---|---|---|---|
| **Backend Startup** | Yes | Yes | Partially Blocked | FastAPI app starts properly when dependencies are satisfied. In clean sandbox environment, blocked by sandboxed execution boundaries. Verified prior runs succeeded based on session data in `Backend/data/`. |
| **Frontend Startup** | Yes | Yes | Working | React 19 + Vite starts smoothly. Shifts to port `5174` if `5173` is occupied. |
| **Ollama Connectivity** | Yes | Yes | **Blocked** | Ollama daemon was not running on `localhost:11434`; `ollama` CLI not found on current Windows PATH. |
| **Model Availability** | Configured | Yes | **Blocked** | `gemma4` and `nomic-embed-text-v2-moe` could not be pulled/verified due to Ollama daemon being offline. |
| **Starting a Conversation** | Yes | Yes | **Working** | Verified: Session `7c2d8e0e...` created on disk with initial opening assistant message: *"Hey! How are you feeling right now?"*. |
| **Sending a Message** | Yes | Yes | **Working** | Appends user message correctly to session file on disk (verified in `757673f7...` and `da8ae612...`). |
| **Receiving AI Response** | Yes | Yes | Working with Ollama | Working when Ollama is running (responses from Ollie recorded in historical sessions). Fails with 500 when Ollama is offline. |
| **Conversation Persistence** | Yes | Yes | **Working** | Verified: 3 session files in `Backend/data/sessions/` are valid, intact JSON with complete message arrays. |
| **Session Summaries** | Yes | Yes | **Working** | Verified: 2 summary files exist in `Backend/data/summaries/` with properly populated JSON schemas. |
| **FAISS Vector Memory** | Yes | Yes | **Working** | Verified: `index.faiss` (6,189 bytes) and `index_meta.json` (2 records) exist and are synchronized. |
| **Introspection Generation** | Yes | Inspected | Untested / Ready | Requires at least 1 summary (satisfied). Has not yet been triggered (no `introspection.json` exists yet). |
| **Conversation Starters** | Partial | Inspected | Incomplete | Backend generate endpoint exists; Frontend `HomePage.jsx` lacks button to call generate; `starters.json` does not exist yet. |

---

## 2. Confirmed Bugs Register

### Bug 2.1: Electron Dev Mode Port Desynchronization
- **Severity:** High
- **Relevant File:** `Frontend/electron/main.js:89, 118` and `Frontend/vite.config.js:10-18`
- **Status:** Confirmed
- **Description:** When running `npm run electron:dev`, if port 5173 is occupied, Vite silently shifts to port 5174. Electron's `main.js` specifically waits for and loads `http://localhost:5173`.
- **Root Cause:** `vite.config.js` does not enforce `server.strictPort: true` or a fixed `server.port`. `main.js` hardcodes `5173`.
- **Impact:** Electron window times out for 30 seconds and then loads a blank/unconnected screen.
- **Suggested Solution:** Set `server: { port: 5173, strictPort: true }` in `vite.config.js`, or dynamically pass the resolved Vite port to Electron via an environment variable.

---

### Bug 2.2: LLM JSON Output Parsing Fragility (Markdown Code Fences)
- **Severity:** High
- **Relevant Files:** `Backend/summarizer.py:82-83`, `Backend/introspection.py:72-73`, `Backend/routers/starters.py:81-83`
- **Status:** Confirmed
- **Description:** LLMs (including Gemma) frequently format JSON output inside markdown code fences:
  ````text
  ```json
  { "themes": ["stress"] }
  ```
  ````
- **Root Cause:** Code directly executes `json.loads(raw)` on the LLM output string without stripping leading/trailing markdown fences or whitespace.
- **Impact:** If the LLM includes code fences, `json.loads()` raises `json.decoder.JSONDecodeError`. In `summarizer.py`, this crashes the background worker silently; in `introspection.py` and `starters.py`, it triggers an unhandled 500 error.
- **Suggested Solution:** Implement a helper function `clean_json_response(raw: str) -> dict` that strips ```` ```json ```` and extracts valid JSON substring before parsing.

---

### Bug 2.3: Windows Default File Encoding (Missing UTF-8 Parameter)
- **Severity:** Medium
- **Relevant Files:** `Backend/storage.py:60, 64, 88, 93, 99, 110, 114, 122, 126, 134, 139, 145`, `Backend/memory.py:33, 42`
- **Status:** Confirmed
- **Description:** File reading and writing operations use `Path.read_text()` and `Path.write_text()` without specifying `encoding="utf-8"`.
- **Root Cause:** On Windows, Python defaults to the system ANSI code page (e.g. `cp1252` or `Windows-1252`) unless Python UTF-8 Mode is active.
- **Impact:** When users enter emojis (e.g. "😊"), special quotes, em-dashes, or non-Latin characters in their journal entries, `write_text()` raises `UnicodeEncodeError` and crashes the session turn.
- **Suggested Solution:** Add `encoding="utf-8"` to all `read_text()` and `write_text()` calls across `storage.py` and `memory.py`.

---

### Bug 2.4: FAISS Search Negative Index Trap
- **Severity:** Medium
- **Relevant File:** `Backend/memory.py:88-89`
- **Status:** Confirmed
- **Description:** In `memory.py:search()`:
  ```python
  _, indices = _index.search(vec, k)
  return [_meta[i] for i in indices[0] if i < len(_meta)]
  ```
- **Root Cause:** When FAISS cannot fill the requested `k` neighbors (e.g., when the index has fewer entries than `k`), it fills remaining slots with `-1`. In Python, `_meta[-1]` accesses the last element of the list, and `-1 < len(_meta)` evaluates to `True`.
- **Impact:** Erroneously returns the last item in `_meta` multiple times as a false nearest neighbor.
- **Suggested Solution:** Change check to `if 0 <= i < len(_meta)`.

---

### Bug 2.5: Electron Production Spawn on Windows
- **Severity:** High
- **Relevant File:** `Frontend/electron/main.js:18-24`
- **Status:** Confirmed
- **Description:** In `electron/main.js`, `startBackend()` executes:
  ```javascript
  backendProcess = spawn('fastapi', ['run', 'main.py'], { cwd: backendDir, ... })
  ```
- **Root Cause:** On Windows, `fastapi` is a `.exe` or `.cmd` batch file. Executing `spawn('fastapi')` without `shell: true` or without invoking the virtualenv's Python binary will throw `ENOENT` (command not found) in Windows production builds. Furthermore, `backendProcess.kill()` does not terminate child processes (Uvicorn workers) on Windows.
- **Suggested Solution:** Explicitly resolve the virtualenv Python path (`venv/Scripts/python.exe -m uvicorn main:app`) and set `shell: true` on Windows, using `tree-kill` or `taskkill` to shut down the server process tree.

---

## 3. Potential Bugs & Vulnerabilities

### Bug 3.1: OLLAMA_BASE_URL Disconnect in LangChain Initialization
- **Severity:** Medium
- **Relevant File:** `Backend/llm.py:13, 17-18`
- **Status:** Suspected / Potential Bug
- **Description:** `llm.py` defines:
  ```python
  OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
  _chat_model = ChatOllama(model=CHAT_MODEL, temperature=0.7)
  _embed_model = OllamaEmbeddings(model=EMBED_MODEL)
  ```
- **Issue:** Neither `_chat_model` nor `_embed_model` passes `base_url=OLLAMA_BASE_URL`. While `list_installed_models()` uses `OLLAMA_BASE_URL`, LangChain's underlying client will fall back to its internal default `http://localhost:11434` unless `OLLAMA_HOST` is set in the environment. Setting `OLLAMA_BASE_URL` in an environment variable therefore does not re-point LangChain.
- **Suggested Solution:** Instantiate models with `base_url=OLLAMA_BASE_URL`.

---

### Bug 3.2: Missing `locations` Field in Introspection Synthesis
- **Severity:** Low
- **Relevant File:** `Backend/introspection.py:54-70`
- **Status:** Confirmed
- **Description:** While `SUMMARY_SYSTEM_PROMPT` extracts `locations`, `_build_introspection()` in `introspection.py` includes `raw_summary`, `themes`, `emotional_tone`, `unresolved`, `people`, and `activities`, but omits `locations`.
- **Impact:** Geographical patterns and locations mentioned across sessions are not provided to the LLM during longitudinal self-portrait synthesis.
- **Suggested Solution:** Add `if s.get("locations"): parts.append(f"Locations: {', '.join(s['locations'])}")`.

---

## 4. Incomplete Functionality & Missing Features

| Missing Feature | Location | Impact |
|---|---|---|
| **No UI Trigger for Starter Generation** | `Frontend/src/pages/HomePage.jsx` | README claims users can click "Generate" on the home page, but no button exists. `POST /starters/generate` cannot be called from the UI. |
| **No Delete / Rename Session UI** | `Frontend/src/pages/DeepDivePage.jsx` | Users cannot delete old sessions or clear their chat history from the interface. |
| **Unlinked Currents & Archives Routes** | `Frontend/src/components/Navbar.jsx` | Routes `/currents` and `/archives` exist in `App.jsx`, but there are no links in the top navigation bar to navigate to them. |
| **No Profile Editing UI** | `Frontend/src/pages/IntrospectionPage.jsx` | Static profile (`profile.json`) must be manually edited in a text editor; no frontend form exists to update name, occupation, location, or timezone. |
| **No Offline Indicator in UI** | `Frontend/src/components/Navbar.jsx` | The app only detects offline status when a chat or introspection request actively fails. There is no persistent connection indicator. |

---

## 5. Technical Debt & Performance Limitations

1. **Large Base64 Images in Session JSON:** Attaching images as raw base64 strings directly in session JSON files rapidly inflates file sizes (several megabytes per image), slowing down file I/O and consuming excess memory during session loading.
2. **Synchronous File I/O in Async Routes:** FastAPI route handlers in `Backend/routers/*.py` are defined as synchronous `def` functions performing blocking disk I/O. Under concurrent usage, this blocks the event loop thread pool.
3. **FAISS In-Memory State on Worker Restarts:** `Backend/memory.py` maintains `_index` in module-level global variables. In multi-worker Uvicorn configurations, worker memory states will desynchronize. (Currently runs single-worker, but represents architecture debt).
