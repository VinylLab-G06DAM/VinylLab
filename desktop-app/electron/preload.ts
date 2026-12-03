import { ipcRenderer, contextBridge } from 'electron'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('vinylApi', {
  listVinyls: (): Promise<unknown> =>
    ipcRenderer.invoke('catalog:list-vinyls'),
})
