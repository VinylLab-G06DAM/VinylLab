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
    get: (vinylId) => ipcRenderer.invoke('vinyls:get', vinylId),
    create: (input) => ipcRenderer.invoke('vinyls:create', input),
    update: (vinylId, input) => ipcRenderer.invoke('vinyls:update', vinylId, input),
    remove: (vinylId) => ipcRenderer.invoke('vinyls:remove', vinylId),
  },
  services: {
    list: () => ipcRenderer.invoke('services:list'),
    get: (serviceId) => ipcRenderer.invoke('services:get', serviceId),
    create: (input) => ipcRenderer.invoke('services:create', input),
    update: (serviceId, input) => ipcRenderer.invoke('services:update', serviceId, input),
    deactivate: (serviceId) => ipcRenderer.invoke('services:deactivate', serviceId),
    remove: (serviceId) => ipcRenderer.invoke('services:remove', serviceId),
  },
  reservations: {
    list: (filters) => ipcRenderer.invoke('reservations:list', filters),
    get: (reservationId) => ipcRenderer.invoke('reservations:get', reservationId),
    create: (input) => ipcRenderer.invoke('reservations:create', input),
    update: (reservationId, input) => ipcRenderer.invoke('reservations:update', reservationId, input),
    remove: (reservationId) => ipcRenderer.invoke('reservations:remove', reservationId),
  },
  orders: {
    list: () => ipcRenderer.invoke('orders:list'),
    get: (orderId) => ipcRenderer.invoke('orders:get', orderId),
    updateFulfillment: (orderId, status) => ipcRenderer.invoke('orders:fulfillment', orderId, status),
    updatePayment: (orderId, status) => ipcRenderer.invoke('orders:payment', orderId, status),
  },
}

contextBridge.exposeInMainWorld('desktopApi', desktopApi)
