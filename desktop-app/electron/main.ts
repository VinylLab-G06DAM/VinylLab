import {app, BrowserWindow, ipcMain} from 'electron'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import type {AdminCredentials, ApiResult} from '../src/contracts'
import {DesktopApiClient} from './api-client'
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
  ipcMain.handle('vinyls:list', () => apiClient ? apiClient.listVinyls() : configurationError())
  ipcMain.handle('services:list', () => apiClient ? apiClient.listServices() : configurationError())
  ipcMain.handle('reservations:list', () => apiClient ? apiClient.listReservations() : configurationError())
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
