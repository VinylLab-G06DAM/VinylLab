import {contextBridge, ipcRenderer} from 'electron'
import type {DesktopApi, SessionEndReason} from '../src/contracts'

const desktopApi: DesktopApi = {
  session: {
    get: () => ipcRenderer.invoke('session:get'),
    login: (credentials) => ipcRenderer.invoke('session:login', credentials),
    logout: () => ipcRenderer.invoke('session:logout'),
    onEnded: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, reason: SessionEndReason) => listener(reason)
      ipcRenderer.on('session:ended', handler)
      return () => ipcRenderer.removeListener('session:ended', handler)
    },
  },
  clients: {
    list: () => ipcRenderer.invoke('clients:list'),
    get: (clientId) => ipcRenderer.invoke('clients:get', clientId),
    create: (input) => ipcRenderer.invoke('clients:create', input),
    update: (clientId, input) => ipcRenderer.invoke('clients:update', clientId, input),
    remove: (clientId) => ipcRenderer.invoke('clients:remove', clientId),
  },
  vinyls: {
    list: () => ipcRenderer.invoke('vinyls:list'),
  },
  services: {
    list: () => ipcRenderer.invoke('services:list'),
  },
  reservations: {
    list: (filters) => ipcRenderer.invoke('reservations:list', filters),
  },
}

contextBridge.exposeInMainWorld('desktopApi', desktopApi)
