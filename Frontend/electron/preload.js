// Preload runs in the renderer before web content loads.
// Keep it minimal — only expose what the renderer truly needs from Node/Electron.
// Currently nothing extra is needed; the app talks to the FastAPI backend over HTTP.
const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
})
