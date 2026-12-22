const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gadDesk", {
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  loadDB: () => ipcRenderer.invoke("db:load"),
  saveDB: (db) => ipcRenderer.invoke("db:save", db),
  copyText: (text) => ipcRenderer.invoke("clipboard:write", text),
  exportFile: (opts) => ipcRenderer.invoke("file:export", opts),
  openFile: (opts) => ipcRenderer.invoke("file:open", opts),
});
