const { app, BrowserWindow, shell } = require('electron')
const { spawn } = require('child_process')
const { join } = require('path')
const http = require('http')

const isDev = process.env.NODE_ENV === 'development'

let mainWindow = null
let backendProcess = null

// ---------------------------------------------------------------------------
// Backend lifecycle
// ---------------------------------------------------------------------------

function startBackend() {
  const backendDir = join(__dirname, '..', '..', 'Backend')

  backendProcess = spawn('fastapi', ['run', 'main.py'], {
    cwd: backendDir,
    // Inherit env so the system Python / virtualenv is available
    env: { ...process.env },
    // Don't create a visible console window on Windows
    windowsHide: true,
  })

  backendProcess.stdout.on('data', (d) => console.log('[backend]', d.toString().trim()))
  backendProcess.stderr.on('data', (d) => console.error('[backend]', d.toString().trim()))
  backendProcess.on('error', (err) => console.error('[backend] failed to start:', err))
}

function stopBackend() {
  if (backendProcess) {
    backendProcess.kill()
    backendProcess = null
  }
}

// Poll until the given URL responds with HTTP 200 (or timeout).
function waitForServer(url, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const start = Date.now()

    function check() {
      http
        .get(url, (res) => {
          if (res.statusCode === 200) {
            resolve()
          } else {
            retry()
          }
        })
        .on('error', retry)
    }

    function retry() {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Server at ${url} did not respond within ${timeoutMs}ms`))
        return
      }
      setTimeout(check, 500)
    }

    check()
  })
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    titleBarStyle: 'default',
    title: 'innerlooop',
    icon: join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (isDev) {
    // Point at the Vite dev server — proxy handles /api → localhost:8000
    mainWindow.loadURL('http://localhost:5173')
  } else {
    // Load the built bundle from disk
    mainWindow.loadFile(join(__dirname, '..', 'dist', 'index.html'))
  }

  // Open external links in the system browser, not inside the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(async () => {
  if (process.platform === 'darwin') {
    app.dock.setIcon(join(__dirname, '..', 'assets', 'icon.png'))
  }

  if (isDev) {
    // Wait for the Vite dev server to be ready before opening the window
    try {
      await waitForServer('http://localhost:5173', 30_000)
    } catch {
      console.warn('Vite dev server not detected — opening window anyway')
    }
  } else {
    // In production we own the backend process
    startBackend()
    try {
      await waitForServer('http://localhost:8000/health')
    } catch (err) {
      console.error('Backend failed to start in time:', err)
      // Still open the window — the UI will show its own error state
    }
  }

  createWindow()

  app.on('activate', () => {
    // Re-create the window on macOS when clicking the dock icon
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  stopBackend()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', stopBackend)
