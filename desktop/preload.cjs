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

// Restricted desktop-only release metadata. No arbitrary IPC, filesystem or URL.
contextBridge.exposeInMainWorld(
  "gaiaUpdates",
  Object.freeze({
    check: () => ipcRenderer.invoke("gaia:update:check"),
    onAvailable: callback => {
      if(typeof callback !== "function")return () => {};
      const handler = (_event, payload) => {
        if(payload && payload.status==="available" &&
           /^\d+\.\d+\.\d+$/.test(payload.version??""))
          callback({status:"available",version:payload.version,notes:payload.notes??""});
      };
      ipcRenderer.on("gaia:update:available",handler);
      return () => ipcRenderer.removeListener("gaia:update:available",handler);
    }
  })
);

// Fixed-purpose secure purchase session. Only a rotating Supabase anonymous
// refresh token is accepted by the main-process DPAPI vault; no generic IPC.
contextBridge.exposeInMainWorld(
  "gaiaGuestWallet",
  Object.freeze({
    read: () => ipcRenderer.invoke("gaia:guest-wallet:read"),
    write: token => ipcRenderer.invoke("gaia:guest-wallet:write",token),
    clear: () => ipcRenderer.invoke("gaia:guest-wallet:clear"),
    openCheckout: url => ipcRenderer.invoke("gaia:guest-wallet:open-checkout",url)
  })
);
