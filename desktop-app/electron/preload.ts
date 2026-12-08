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
  },
  vinyls: {
    list: () => ipcRenderer.invoke('vinyls:list'),
  },
  services: {
    list: () => ipcRenderer.invoke('services:list'),
  },
  reservations: {
    list: () => ipcRenderer.invoke('reservations:list'),
  },
}

contextBridge.exposeInMainWorld('desktopApi', desktopApi)
