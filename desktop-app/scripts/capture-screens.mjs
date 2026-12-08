// Captures every desktop screen at 1440×1024 with fictitious data for the visual review.
// Usage (from desktop-app/): npm run capture:screens  [-- --out <directory>]
// Starts Vite in `mock` mode, opens an Electron window whose content is exactly 1440×1024 and saves PNG files.
import {app, BrowserWindow} from 'electron'
import {createServer} from 'vite'
import {mkdir, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outArgument = process.argv.indexOf('--out')
const outDir = outArgument > -1
  ? path.resolve(process.argv[outArgument + 1])
  : path.resolve(root, '../SDD/specs/006-frontend-sprint03/evidence/desktop-1440x1024')
const WIDTH = 1440
const HEIGHT = 1024

// Runs inside the page: small helpers to drive React-controlled inputs without a test framework.
const pageHelpers = `
window.__capture = {
  async waitFor(predicate, label, timeout = 8000) {
    const started = Date.now()
    while (Date.now() - started < timeout) {
      const value = predicate()
      if (value) return value
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    throw new Error('Timeout waiting for ' + label)
  },
  byText(text, selector = '*') {
    return [...document.querySelectorAll(selector)].find((element) =>
      element.textContent.trim() === text || element.getAttribute('aria-label') === text)
  },
  waitText(text, selector) { return this.waitFor(() => this.byText(text, selector), text) },
  async click(text, selector = 'button, a') { (await this.waitText(text, selector)).click() },
  setValue(selector, value) {
    const element = document.querySelector(selector)
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype
      : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', {bubbles: true}))
  },
  blur() { document.activeElement && document.activeElement.blur() },
}
`

const shots = [
  {name: '00-login-401', query: '?escenario=login', hash: 'inicio', steps: `
    await c.waitText('Acceso del personal', 'h1')
    c.setValue('#username', 'recepcion'); c.setValue('#password', 'incorrecta')
    await c.click('Entrar'); await c.waitText('El usuario o la contraseña no son válidos.', 'span'); c.blur()`},
  {name: '01-inicio', hash: 'inicio', steps: `await c.waitText('Activos con 0 unidades', 'span')`},
  {name: '02-servicios', hash: 'servicios', steps: `await c.waitText('Catálogo de servicios', 'h2')`},
  {name: '02b-servicios-validacion', hash: 'servicios', steps: `
    await c.waitText('Catálogo de servicios', 'h2'); await c.click('＋ Nuevo servicio')
    await c.click('Crear servicio'); await c.waitText('Introduce el nombre del servicio.', 'span')`},
  {name: '03-discos', hash: 'discos', steps: `await c.waitText('Catálogo de discos', 'h2')`},
  {name: '03b-discos-no-eliminable', hash: 'discos', steps: `
    await c.waitText('Catálogo de discos', 'h2'); await c.click('Eliminar Kind of Blue')
    await c.click('Eliminar definitivamente'); await c.waitText('No se puede eliminar Kind of Blue', 'h2')`},
  {name: '04-reservas-agenda', hash: 'reservas', steps: `await c.waitFor(() => document.querySelector('[aria-label="Agenda por horas"]'), 'agenda')`},
  {name: '05-reservas-listado', hash: 'reservas', steps: `
    await c.waitFor(() => document.querySelector('[aria-label="Agenda por horas"]'), 'agenda'); await c.click('Listado')
    await c.waitFor(() => document.querySelector('table'), 'table')`},
  {name: '06-reservas-conflicto-409', hash: 'reservas', steps: `
    await c.waitFor(() => document.querySelector('[aria-label="Agenda por horas"]'), 'agenda'); await c.click('Agenda')
    await c.click('＋ Nueva reserva')
    await c.waitFor(() => document.querySelector('#reservation-create-clientId'), 'form')
    c.setValue('#reservation-create-clientId', '2'); c.setValue('#reservation-create-serviceId', '1')
    c.setValue('#reservation-create-startsAt', '12:30'); c.setValue('#reservation-create-notes', 'Cliente ficticio de prueba')
    await c.click('Crear reserva'); await c.waitText('Franja no disponible', 'strong')
    await c.waitText('12:00–13:00', 'li'); document.querySelector('.client-drawer').scrollTop = 0`},
  {name: '07-reservas-de-discos', hash: 'reservas-discos', steps: `await c.waitText('Pedidos de discos', 'h2')`},
  {name: '07b-reservas-de-discos-detalle', hash: 'reservas-discos', steps: `
    await c.waitText('Pedidos de discos', 'h2'); await c.click('Ver pedido #11'); await c.waitText('Pedido #11', 'h3')`},
  {name: '08-clientes', hash: 'clientes', steps: `await c.waitText('Directorio de clientes', 'h2')`},
  {name: '09-configuracion', hash: 'configuracion', steps: `await c.waitText('Auditoría de ajustes', 'h2')`},
  {name: '10-estado-carga', query: '?escenario=lento', hash: 'servicios', steps: `await c.waitText('Cargando servicios', 'h2')`},
  {name: '11-estado-vacio', query: '?escenario=vacio', hash: 'clientes', steps: `await c.waitText('Todavía no hay clientes', 'h2')`},
  {name: '12-estado-error-500', query: '?escenario=error', hash: 'discos', steps: `await c.waitText('No se pudieron cargar los discos', 'h2')`},
  {name: '13-pedidos-sin-configurar', query: '?escenario=sin-pedidos', hash: 'reservas-discos', steps: `await c.waitText('API de pedidos no configurada', 'h2')`},
  {name: '14-sesion-caducada', hash: 'inicio', steps: `
    await c.waitText('Activos con 0 unidades', 'span'); window.desktopApi.endSession('expired')
    await c.waitText('La sesión ha caducado. Inicia sesión de nuevo para continuar.', 'span'); c.blur()`},
]

async function capture(window, baseUrl, shot) {
  await window.loadURL(`${baseUrl}${shot.query ?? ''}#/${shot.hash}`)
  await window.webContents.executeJavaScript(`window.sessionStorage.clear(); ${pageHelpers}; true`)
  await window.webContents.executeJavaScript(`(async () => { const c = window.__capture; ${shot.steps}; return true })()`)
  await new Promise((resolve) => setTimeout(resolve, 350))
  const image = await window.webContents.capturePage()
  const size = image.getSize()
  if (size.width !== WIDTH || size.height !== HEIGHT) throw new Error(`${shot.name}: captured ${size.width}×${size.height}`)
  await writeFile(path.join(outDir, `${shot.name}.png`), image.toPNG())
  console.log(`✓ ${shot.name}.png`)
}

async function main() {
  await mkdir(outDir, {recursive: true})
  const server = await createServer({root, mode: 'mock', server: {port: 5175, strictPort: false}, logLevel: 'error'})
  await server.listen()
  const baseUrl = server.resolvedUrls.local[0]
  const window = new BrowserWindow({width: WIDTH, height: HEIGHT, useContentSize: true, show: false, webPreferences: {offscreen: true}})
  window.webContents.setZoomFactor(1)
  let failed = false
  try {
    for (const shot of shots) await capture(window, baseUrl, shot)
  } catch (error) {
    failed = true
    console.error(error)
  } finally {
    window.destroy()
    await server.close()
    app.exit(failed ? 1 : 0)
  }
}

app.whenReady().then(main)
