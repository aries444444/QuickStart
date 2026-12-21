const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('quickstartDesktop', {
  isDesktop: true,
  platform: process.platform,
  selectDownloadDir: (currentDir) => ipcRenderer.invoke('quickstart:select-download-dir', currentDir),
  setDownloadDir: (dir) => ipcRenderer.invoke('quickstart:set-download-dir', dir),
  openFolder: (dir) => ipcRenderer.invoke('quickstart:open-folder', dir),
  saveFile: (payload) => ipcRenderer.invoke('quickstart:save-file', payload),
  convertOfficeToPdf: (payload) => ipcRenderer.invoke('quickstart:convert-office-to-pdf', payload),
  renderHtmlToPdf: (payload) => ipcRenderer.invoke('quickstart:render-html-to-pdf', payload),
  ragStatus: () => ipcRenderer.invoke('quickstart:rag-status'),
  ragSearch: (payload) => ipcRenderer.invoke('quickstart:rag-search', payload),
  mcpGetConfig: () => ipcRenderer.invoke('quickstart:mcp-get-config'),
  mcpSaveConfig: (config) => ipcRenderer.invoke('quickstart:mcp-save-config', config),
  mcpListTools: () => ipcRenderer.invoke('quickstart:mcp-list-tools'),
  mcpCallTool: (namespacedName, args) =>
    ipcRenderer.invoke('quickstart:mcp-call-tool', { namespacedName, args }),
  mcpStatuses: () => ipcRenderer.invoke('quickstart:mcp-statuses'),
  ttsSynthesize: (payload) => ipcRenderer.invoke('quickstart:tts-synthesize', payload),
  setTheme: (theme) => ipcRenderer.invoke('quickstart:set-theme', theme),
  setCloseToTray: (enabled) => ipcRenderer.invoke('quickstart:set-close-to-tray', enabled),
  fetchUrlText: (url) => ipcRenderer.invoke('quickstart:fetch-url-text', url),
  fetchUrlBase64: (url) => ipcRenderer.invoke('quickstart:fetch-url-base64', url),
  connectorArxivSearch: (payload) => ipcRenderer.invoke('quickstart:connector-arxiv-search', payload),
  connectorWikiLookup: (payload) => ipcRenderer.invoke('quickstart:connector-wiki-lookup', payload),
  connectorObsidianSelect: (currentDir) =>
    ipcRenderer.invoke('quickstart:connector-obsidian-select', currentDir),
  connectorObsidianSearch: (payload) =>
    ipcRenderer.invoke('quickstart:connector-obsidian-search', payload),
  connectorObsidianExport: (payload) =>
    ipcRenderer.invoke('quickstart:connector-obsidian-export', payload),
  connectorAnkiStatus: (endpoint) => ipcRenderer.invoke('quickstart:connector-anki-status', endpoint),
  connectorAnkiAdd: (payload) => ipcRenderer.invoke('quickstart:connector-anki-add', payload),
})
