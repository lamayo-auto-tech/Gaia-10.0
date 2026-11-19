"use strict";
// Narrow, audited native bridge: exporting a local backup is the only exposed action.
// The renderer never receives filesystem paths, Node.js, payment or shell access.
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("gaiaMac",Object.freeze({
  saveBackup:json=>ipcRenderer.invoke("gaia:backup:save",json)
}));
