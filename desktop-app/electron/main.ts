import {app, BrowserWindow, ipcMain} from 'electron'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import type {AdminCredentials, ApiResult, ClientCreateInput, ClientUpdateInput} from '../src/contracts'
import {DesktopApiClient} from './api-client'
import {
  isEntityId,
  isFulfillmentTarget,
  isPaymentTarget,
  isReservationFilters,
  isReservationInput,
  isServiceInput,
  isVinylInput,
  isVinylUpdateInput,
} from './catalog-guards'
import {loadApiConfig} from './config'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.APP_ROOT = path.join(__dirname, '..')

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

const publicDirectory = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST
process.env.VITE_PUBLIC = publicDirectory

let win: BrowserWindow | null = null
let apiClient: DesktopApiClient | null = null
let configurationMessage = ''

function configurationError<T>(): ApiResult<T> {
  return {
    ok: false,
    error: {
      kind: 'configuration',
      message: configurationMessage || 'No se pudo cargar la configuración de las APIs.',
    },
  }
}

function invalidRequest<T>(message: string): ApiResult<T> {
  return {ok: false, error: {kind: 'invalid-request', message}}
}

function createApiClient(): void {
  try {
    const config = loadApiConfig(app.isPackaged)
    apiClient = new DesktopApiClient(config, (reason) => {
      win?.webContents.send('session:ended', reason)
    })
    configurationMessage = ''
  } catch (error: unknown) {
    apiClient = null
    configurationMessage = error instanceof Error ? error.message : 'La configuración de las APIs no es válida.'
  }
}

function isAdminCredentials(value: unknown): value is AdminCredentials {
  if (typeof value !== 'object' || value === null) return false
  const credentials = value as Record<string, unknown>
  return typeof credentials.username === 'string' && credentials.username.trim().length > 0 &&
    credentials.username.length <= 128 && typeof credentials.password === 'string' &&
    credentials.password.length > 0 && credentials.password.length <= 256
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isClientId(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isClientCreateInput(value: unknown): value is ClientCreateInput {
  if (!isRecord(value)) return false
  const allowed = new Set(['name', 'email', 'password', 'phone', 'avatar', 'is_active'])
  return Object.keys(value).every((key) => allowed.has(key)) &&
    typeof value.name === 'string' && value.name.trim().length > 0 && value.name.length <= 160 &&
    typeof value.email === 'string' && value.email.trim().length >= 3 && value.email.length <= 254 &&
    typeof value.password === 'string' && value.password.length >= 4 && value.password.length <= 256 &&
    isNullableString(value.phone) && isNullableString(value.avatar) && typeof value.is_active === 'boolean'
}

function isClientUpdateInput(value: unknown): value is ClientUpdateInput {
  if (!isRecord(value)) return false
  const keys = Object.keys(value)
  const allowed = new Set(['name', 'email', 'phone', 'avatar', 'is_active'])
  if (keys.length === 0 || !keys.every((key) => allowed.has(key))) return false
  if ('name' in value && (typeof value.name !== 'string' || value.name.trim().length === 0 || value.name.length > 160)) return false
  if ('email' in value && (typeof value.email !== 'string' || value.email.trim().length < 3 || value.email.length > 254)) return false
  if ('phone' in value && !isNullableString(value.phone)) return false
  if ('avatar' in value && !isNullableString(value.avatar)) return false
  if ('is_active' in value && typeof value.is_active !== 'boolean') return false
  return true
}

function registerIpcHandlers(): void {
  ipcMain.handle('session:get', () => apiClient?.getPublicSession() ?? null)
  ipcMain.handle('session:login', async (_event, credentials: unknown) => {
    if (!isAdminCredentials(credentials)) {
      return {
        ok: false,
        error: {kind: 'invalid-request', message: 'Introduce un usuario y una contraseña válidos.'},
      }
    }
    return apiClient ? apiClient.login(credentials) : configurationError()
  })
  ipcMain.handle('session:logout', () => {
    apiClient?.logout()
  })
  ipcMain.handle('clients:list', () => apiClient ? apiClient.listClients() : configurationError())
  ipcMain.handle('clients:get', (_event, clientId: unknown) => {
    if (!isClientId(clientId)) return invalidRequest('El identificador del cliente no es válido.')
    return apiClient ? apiClient.getClient(clientId) : configurationError()
  })
  ipcMain.handle('clients:create', (_event, input: unknown) => {
    if (!isClientCreateInput(input)) return invalidRequest('Los datos del cliente no son válidos.')
    return apiClient ? apiClient.createClient(input) : configurationError()
  })
  ipcMain.handle('clients:update', (_event, clientId: unknown, input: unknown) => {
    if (!isClientId(clientId) || !isClientUpdateInput(input)) {
      return invalidRequest('Los datos para actualizar el cliente no son válidos.')
    }
    return apiClient ? apiClient.updateClient(clientId, input) : configurationError()
  })
  ipcMain.handle('clients:remove', (_event, clientId: unknown) => {
    if (!isClientId(clientId)) return invalidRequest('El identificador del cliente no es válido.')
    return apiClient ? apiClient.deleteClient(clientId) : configurationError()
  })
  ipcMain.handle('vinyls:list', () => apiClient ? apiClient.listVinyls() : configurationError())
  ipcMain.handle('vinyls:get', (_event, vinylId: unknown) => {
    if (!isEntityId(vinylId)) return invalidRequest('El identificador del disco no es válido.')
    return apiClient ? apiClient.getVinyl(vinylId) : configurationError()
  })
  ipcMain.handle('vinyls:create', (_event, input: unknown) => {
    if (!isVinylInput(input)) return invalidRequest('Los datos del disco no son válidos.')
    return apiClient ? apiClient.createVinyl(input) : configurationError()
  })
  ipcMain.handle('vinyls:update', (_event, vinylId: unknown, input: unknown) => {
    if (!isEntityId(vinylId) || !isVinylUpdateInput(input)) {
      return invalidRequest('Los datos para actualizar el disco no son válidos.')
    }
    return apiClient ? apiClient.updateVinyl(vinylId, input) : configurationError()
  })
  ipcMain.handle('vinyls:remove', (_event, vinylId: unknown) => {
    if (!isEntityId(vinylId)) return invalidRequest('El identificador del disco no es válido.')
    return apiClient ? apiClient.deleteVinyl(vinylId) : configurationError()
  })
  ipcMain.handle('services:list', () => apiClient ? apiClient.listServices() : configurationError())
  ipcMain.handle('services:get', (_event, serviceId: unknown) => {
    if (!isEntityId(serviceId)) return invalidRequest('El identificador del servicio no es válido.')
    return apiClient ? apiClient.getService(serviceId) : configurationError()
  })
  ipcMain.handle('services:create', (_event, input: unknown) => {
    if (!isServiceInput(input)) return invalidRequest('Los datos del servicio no son válidos.')
    return apiClient ? apiClient.createService(input) : configurationError()
  })
  ipcMain.handle('services:update', (_event, serviceId: unknown, input: unknown) => {
    if (!isEntityId(serviceId) || !isServiceInput(input)) {
      return invalidRequest('Los datos para actualizar el servicio no son válidos.')
    }
    return apiClient ? apiClient.updateService(serviceId, input) : configurationError()
  })
  ipcMain.handle('services:deactivate', (_event, serviceId: unknown) => {
    if (!isEntityId(serviceId)) return invalidRequest('El identificador del servicio no es válido.')
    return apiClient ? apiClient.deactivateService(serviceId) : configurationError()
  })
  ipcMain.handle('services:remove', (_event, serviceId: unknown) => {
    if (!isEntityId(serviceId)) return invalidRequest('El identificador del servicio no es válido.')
    return apiClient ? apiClient.deleteService(serviceId) : configurationError()
  })
  ipcMain.handle('reservations:list', (_event, filters: unknown) => {
    if (!isReservationFilters(filters)) return invalidRequest('Los filtros de reservas no son válidos.')
    return apiClient ? apiClient.listReservations(filters) : configurationError()
  })
  ipcMain.handle('reservations:get', (_event, reservationId: unknown) => {
    if (!isEntityId(reservationId)) return invalidRequest('El identificador de la reserva no es válido.')
    return apiClient ? apiClient.getReservation(reservationId) : configurationError()
  })
  ipcMain.handle('reservations:create', (_event, input: unknown) => {
    if (!isReservationInput(input)) return invalidRequest('Los datos de la reserva no son válidos.')
    return apiClient ? apiClient.createReservation(input) : configurationError()
  })
  ipcMain.handle('reservations:update', (_event, reservationId: unknown, input: unknown) => {
    if (!isEntityId(reservationId) || !isReservationInput(input)) {
      return invalidRequest('Los datos para actualizar la reserva no son válidos.')
    }
    return apiClient ? apiClient.updateReservation(reservationId, input) : configurationError()
  })
  ipcMain.handle('reservations:remove', (_event, reservationId: unknown) => {
    if (!isEntityId(reservationId)) return invalidRequest('El identificador de la reserva no es válido.')
    return apiClient ? apiClient.deleteReservation(reservationId) : configurationError()
  })
  ipcMain.handle('orders:list', () => apiClient ? apiClient.listOrders() : configurationError())
  ipcMain.handle('orders:get', (_event, orderId: unknown) => {
    if (!isEntityId(orderId)) return invalidRequest('El identificador del pedido no es válido.')
    return apiClient ? apiClient.getOrder(orderId) : configurationError()
  })
  ipcMain.handle('orders:fulfillment', (_event, orderId: unknown, status: unknown) => {
    if (!isEntityId(orderId) || !isFulfillmentTarget(status)) return invalidRequest('El cambio de preparación no es válido.')
    return apiClient ? apiClient.updateOrderFulfillment(orderId, status) : configurationError()
  })
  ipcMain.handle('orders:payment', (_event, orderId: unknown, status: unknown) => {
    if (!isEntityId(orderId) || !isPaymentTarget(status)) return invalidRequest('El cambio de pago no es válido.')
    return apiClient ? apiClient.updateOrderPayment(orderId, status) : configurationError()
  })
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: true,
    backgroundColor: '#f4f6f9',
    icon: path.join(publicDirectory, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (VITE_DEV_SERVER_URL) {
    void win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    void win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

app.on('window-all-closed', () => {
  apiClient?.logout()
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.whenReady().then(() => {
  createApiClient()
  registerIpcHandlers()
  createWindow()
})
