/* global require */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Electron sandboxed preloads require CommonJS and expose only this restricted bridge.
const { contextBridge, ipcRenderer } = require("electron");
// Only fixed display preferences are exposed; there is no general IPC/file/process API.
contextBridge.exposeInMainWorld(
  "gaiaAppearance",
  Object.freeze({
    read: () => ipcRenderer.invoke("gaia:appearance:read"),
    write: value => ipcRenderer.invoke("gaia:appearance:write", value),
  })
);
contextBridge.exposeInMainWorld(
  "gaiaLanguage",
  Object.freeze({
    read: () => ipcRenderer.invoke("gaia:language:read"),
    write: value => ipcRenderer.invoke("gaia:language:write", value),
  })
);
