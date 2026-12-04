"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("vinylApi", {
  listVinyls: () => electron.ipcRenderer.invoke("catalog:list-vinyls")
});
