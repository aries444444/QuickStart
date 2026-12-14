const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('quickstartDesktop', {
  isDesktop: true,
  platform: process.platform,
  selectDownloadDir: (currentDir) => ipcRenderer.invoke('quickstart:select-download-dir', currentDir),
  setDownloadDir: (dir) => ipcRenderer.invoke('quickstart:set-download-dir', dir),
  openFolder: (dir) => ipcRenderer.invoke('quickstart:open-folder', dir),
  saveFile: (payload) => ipcRenderer.invoke('quickstart:save-file', payload),
})
