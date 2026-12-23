# INNERLOOOP — SETUP & EXECUTION GUIDE (WINDOWS 11 / VS CODE)

> **Document Type:** Operational Deployment & Developer Environment Runbook  
> **Target Environment:** Windows 11 (x64), PowerShell 7 / Windows PowerShell, VS Code  
> **Source Verification:** Tested and audited against current system state  
> **Target Audience:** Developers, QA Engineers, AI Development Assistants  

---

## 1. System Prerequisites

Before launching Innerlooop on Windows 11, ensure the following core runtimes are installed:

| Tool | Minimum Version | Recommended / Verified | Purpose |
|---|---|---|---|
| **Python** | `3.10+` | `3.11` – `3.13` (or `3.15`) | Runs the FastAPI backend server |
| **Node.js** | `18.0+` | `v20.x` or `v26.x` | Runs Vite dev server and Electron |
| **npm** | `9.0+` | `10.x` or `11.x` | Node package manager |
| **Ollama** | Latest | Official Windows installer | On-device LLM inference engine |
| **Git** | `2.30+` | Latest for Windows | Version control |

---

## 2. Step-by-Step Installation

### Step 2.1: Ollama Setup & Model Pulling
1. Download and install Ollama from [https://ollama.com/download/windows](https://ollama.com/download/windows).
2. Ensure the Ollama daemon is running. You should see the Ollama llama icon in the Windows system tray.
3. Open a new PowerShell terminal and verify connectivity:
   ```powershell
   ollama --version
   ```
4. Pull the required models:
   ```powershell
   # Chat model
   ollama pull gemma4
   # Note: If 'gemma4' is not in the Ollama library, use your configured model (e.g. gemma2:9b or gemma2:2b)

   # Embedding model
   ollama pull nomic-embed-text-v2-moe
   # Note: Standard Ollama library embed model is nomic-embed-text
   ```
5. Test that the Ollama REST API is responding:
   ```powershell
   curl http://localhost:11434/api/tags
   ```

---

### Step 2.2: Backend Virtual Environment & Dependencies
1. Navigate to the `Backend` directory:
   ```powershell
   cd <repo-root>\Backend
   ```
2. Create a clean Python virtual environment:
   ```powershell
   python -m venv venv
   ```
3. Activate the virtual environment:
   ```powershell
   .\venv\Scripts\Activate.ps1
   ```
   *(If PowerShell displays an `ExecutionPolicy` error, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` and re-run the activation script).*
4. Upgrade pip and install required packages:
   ```powershell
   python -m pip install --upgrade pip
   pip install -r requirements.txt
   ```
5. Verify key backend packages are installed:
   ```powershell
   python -c "import fastapi, faiss, langchain_ollama; print('Backend dependencies OK!')"
   ```

---

### Step 2.3: Frontend Dependencies
1. Open a new terminal and navigate to the `Frontend` directory:
   ```powershell
   cd <repo-root>\Frontend
   ```
2. Install npm dependencies:
   ```powershell
   npm install
   ```

---

## 3. Running the Application

### Option A: Standard Web Development Mode (Recommended for Daily Dev)

#### Terminal 1: Start Backend
```powershell
cd <repo-root>\Backend
.\venv\Scripts\Activate.ps1
fastapi run main.py
# Alternatively:
# uvicorn main:app --reload --port 8000
```
- API will be accessible at: `http://localhost:8000`
- Interactive Swagger docs at: `http://localhost:8000/docs`
- Health status check at: `http://localhost:8000/health`

#### Terminal 2: Start Frontend (Vite)
```powershell
cd <repo-root>\Frontend
npm run dev
```
- Vite starts the local development server.
- Open your browser to the displayed URL (typically `http://localhost:5173` or `http://localhost:5174`).
- Vite's proxy automatically routes `/api/*` requests to `http://localhost:8000/*`.

---

### Option B: Electron Desktop Mode

To launch the desktop application wrapper:
```powershell
cd <repo-root>\Frontend
npm run electron:dev
```
- Uses `concurrently` to start Vite and launch Electron simultaneously.
- Electron connects to Vite and loads the UI inside a native desktop frame.

---

## 4. Port Conflict Investigation: 5173 vs 5174

### The Problem
During development, users have observed the frontend opening on `http://localhost:5174` instead of the documented `http://localhost:5173`.

### Root Cause Analysis
In `Frontend/vite.config.js`:
```javascript
export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? './' : '/',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
}))
```
Notice:
1. `server.port` is not explicitly set (defaults to `5173`).
2. `server.strictPort` is not enabled (`false` by default).
3. If port `5173` is occupied by any background process, another Vite instance, or an unclosed Electron session, Vite silently shifts to port `5174`.

### Impact on Electron
In `Frontend/electron/main.js` (lines 89 and 118):
```javascript
// main.js line 118:
await waitForServer('http://localhost:5173', 30_000)

// main.js line 89:
mainWindow.loadURL('http://localhost:5173')
```
Electron strictly looks for `5173`. If Vite has shifted to `5174`:
- Electron waits 30 seconds and logs: `Vite dev server not detected — opening window anyway`.
- The Electron window opens to a blank screen or connection error.

### How to Fix / Stabilize
To guarantee port predictability, update `Frontend/vite.config.js` to enforce a strict port:
```javascript
server: {
  port: 5173,
  strictPort: true, // Fails explicitly instead of silently shifting to 5174
  proxy: { ... }
}
```
Or kill any orphaned Node processes occupying 5173:
```powershell
Get-NetTCPConnection -LocalPort 5173 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

---

## 5. Investigating "Ollie is offline" Error

### The Problem
The frontend display banner states:  
`"Ollie is offline – make sure Ollama is running with Gemma pulled."`

### Step-by-Step Diagnostic Tree

```mermaid
flowchart TD
    Banner["Frontend displays: 'Ollie is offline'"] --> CheckBackend{"Is FastAPI running\non port 8000?"}
    CheckBackend -- No --> StartBackend["Start backend: fastapi run main.py"]
    CheckBackend -- Yes --> CheckHealth["Query: http://localhost:8000/health"]

    CheckHealth --> ParseHealth{"Examine 'ollama' in response"}
    ParseHealth -- "service_available: false" --> CheckOllamaDaemon{"Is Ollama daemon running\non port 11434?"}
    ParseHealth -- "chat_model_available: false" --> CheckChatModel["Configured chat model missing from Ollama"]
    ParseHealth -- "embed_model_available: false" --> CheckEmbedModel["Configured embed model missing from Ollama"]

    CheckOllamaDaemon -- No --> LaunchOllama["Start Ollama app from Start Menu or 'ollama serve'"]
    CheckOllamaDaemon -- Yes --> CheckFirewall["Check Windows Firewall or port binding"]

    CheckChatModel --> PullChat["Run: ollama pull gemma4 (or match name in llm.py)"]
    CheckEmbedModel --> PullEmbed["Run: ollama pull nomic-embed-text-v2-moe"]
```

### Exact Verification Commands
1. **Check Ollama Process & API:**
   ```powershell
   Get-Process *ollama* -ErrorAction SilentlyContinue
   Invoke-RestMethod -Uri "http://localhost:11434/api/tags"
   ```
   If connection is refused, Ollama is not running. Launch it from the Start menu.

2. **Check Model Names Installed:**
   ```powershell
   (Invoke-RestMethod -Uri "http://localhost:11434/api/tags").models.name
   ```
   Verify that the output contains the exact string matching `CHAT_MODEL` (`gemma4`) and `EMBED_MODEL` (`nomic-embed-text-v2-moe`) defined in `Backend/llm.py`.

3. **Check Backend Health Endpoint:**
   ```powershell
   Invoke-RestMethod -Uri "http://localhost:8000/health"
   ```
   Expected healthy output:
   ```json
   {
     "status": "ok",
     "ollama": {
       "service_available": true,
       "chat_model_available": true,
       "embed_model_available": true
     }
   }
   ```

---

## 6. Windows-Specific Troubleshooting

| Issue / Symptom | Root Cause | Solution |
|---|---|---|
| `Execution of scripts is disabled on this system` | PowerShell default execution policy | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` |
| `python : The term 'python' is not recognized` | Python not added to System PATH | Rerun Python installer and check "Add python.exe to PATH" |
| `WindowsApps/python.exe: The file cannot be accessed` | Microsoft Store App Execution Alias permission issue | Disable App Execution Aliases in Windows Settings or use standalone Python from `python.org` |
| `PermissionDenied: faiss_cpu.libs... dll is denied` | A running Python process or VS Code language server has locked the DLL | Close running Python terminals or reboot terminal session |
| `UnicodeEncodeError: 'charmap' codec can't encode character` | Windows default code page (`cp1252`) used for file writing | Ensure `PYTHONUTF8=1` environment variable is set |
