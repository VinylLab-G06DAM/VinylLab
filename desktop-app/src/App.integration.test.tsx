// @vitest-environment jsdom

import {act, cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import App from './App'
import type {ApiError} from './contracts'
import {FAKE_ADMIN, createFakeDesktopApi, type FakeDesktopApi, type FakeScenario} from './mocks/fakeDesktopApi'

// Integrated flows: the real App, shell and pages against the in-memory API (src/mocks), with fictitious data.
const DAY = '2030-06-12'
const NOW = () => new Date(2030, 5, 12, 8, 0)

let api: FakeDesktopApi

function start(scenario: FakeScenario = {}) {
  api = createFakeDesktopApi({now: NOW, ...scenario})
  vi.stubGlobal('desktopApi', api)
  return render(<App />)
}

async function navigate(route: string, heading: string | RegExp) {
  await act(async () => {
    window.location.hash = `#/${route}`
  })
  return screen.findByRole('heading', {level: 1, name: heading})
}

const http = (status: number, message = `La API respondió con el estado ${status}.`): ApiError => ({kind: 'http', status, message})

describe('Flujos integrados del escritorio', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 1
    })
    window.sessionStorage.setItem('vinyllab.desktop.reservations', JSON.stringify({date: DAY, view: 'agenda', clientId: null}))
    window.history.replaceState(null, '', '#/configuracion')
  })

  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it('inicia sesión, rechaza credenciales inválidas y vuelve al acceso cuando la sesión caduca', async () => {
    window.history.replaceState(null, '', '#/inicio')
    start()
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Usuario'), FAKE_ADMIN.username)
    await user.type(screen.getByLabelText('Contraseña'), 'incorrecta')
    await user.click(screen.getByRole('button', {name: 'Entrar'}))
    expect(await screen.findByText('El usuario o la contraseña no son válidos.')).toBeTruthy()

    await user.type(screen.getByLabelText('Contraseña'), FAKE_ADMIN.password)
    await user.click(screen.getByRole('button', {name: 'Entrar'}))
    expect(await screen.findByRole('heading', {level: 1, name: `Hola, ${FAKE_ADMIN.username}`})).toBeTruthy()

    act(() => api.endSession('expired'))
    expect(await screen.findByText('La sesión ha caducado. Inicia sesión de nuevo para continuar.')).toBeTruthy()
    expect(screen.getByRole('heading', {name: 'Acceso del personal'})).toBeTruthy()
  })

  it('clientes: alta con conflicto 409 recuperable y aparición en el directorio', async () => {
    start({authenticated: true})
    const user = userEvent.setup()
    await navigate('clientes', 'Clientes')

    await user.click(await screen.findByRole('button', {name: /Nuevo cliente/}))
    await user.type(screen.getByLabelText('Nombre completo'), 'Nora Díaz')
    await user.type(screen.getByLabelText('Correo electrónico'), 'ana.ruiz@ejemplo.test')
    await user.type(screen.getByLabelText('Contraseña inicial'), 'abcd1234')
    await user.click(screen.getByRole('button', {name: 'Crear cliente'}))
    expect(await screen.findByText(/El correo ya está registrado/)).toBeTruthy()

    const email = screen.getByLabelText('Correo electrónico')
    await user.clear(email)
    await user.type(email, 'nora.diaz@ejemplo.test')
    await user.click(screen.getByRole('button', {name: 'Crear cliente'}))
    expect(await screen.findByRole('heading', {name: 'Nora Díaz'})).toBeTruthy()
    await user.click(screen.getByRole('button', {name: 'Cerrar ficha del cliente'}))
    expect(within(screen.getByRole('table')).getByText('nora.diaz@ejemplo.test')).toBeTruthy()
    expect(api.state.clients).toHaveLength(4)
  })

  it('discos: alta y bloqueo de eliminación de un disco con pedidos', async () => {
    start({authenticated: true})
    const user = userEvent.setup()
    await navigate('discos', 'Discos')

    await user.click(await screen.findByRole('button', {name: /Nuevo disco/}))
    await user.type(screen.getByLabelText('Título'), 'Rumours')
    await user.type(screen.getByLabelText('Artista'), 'Fleetwood Mac')
    await user.type(screen.getByLabelText('Precio (€)'), '27,5')
    await user.click(screen.getByRole('button', {name: 'Crear disco'}))
    expect(await screen.findByRole('heading', {name: 'Rumours'})).toBeTruthy()
    await user.click(screen.getByRole('button', {name: 'Cerrar ficha del disco'}))

    await user.click(screen.getByRole('button', {name: 'Eliminar Kind of Blue'}))
    await user.click(screen.getByRole('button', {name: 'Eliminar definitivamente'}))
    expect(await screen.findByRole('alertdialog', {name: 'No se puede eliminar Kind of Blue'})).toBeTruthy()
    expect(api.state.vinyls.find((vinyl) => vinyl.name === 'Rumours')?.price).toBe(27.5)
  })

  it('servicios: alta y desactivación en lugar de eliminar uno con reservas', async () => {
    start({authenticated: true})
    const user = userEvent.setup()
    await navigate('servicios', 'Servicios')

    await user.click(await screen.findByRole('button', {name: /Nuevo servicio/}))
    await user.type(screen.getByLabelText('Nombre'), 'Tasación')
    await user.type(screen.getByLabelText('Precio (€)'), '20')
    await user.type(screen.getByLabelText('Duración (minutos)'), '30')
    await user.click(screen.getByRole('button', {name: 'Crear servicio'}))
    expect(await screen.findByRole('heading', {name: 'Tasación'})).toBeTruthy()
    await user.click(screen.getByRole('button', {name: 'Cerrar ficha del servicio'}))

    await user.click(screen.getByRole('button', {name: 'Eliminar Sesión de escucha'}))
    const dialog = screen.getByRole('alertdialog', {name: 'No se puede eliminar Sesión de escucha'})
    await user.click(within(dialog).getByRole('button', {name: 'Desactivar en su lugar'}))
    await waitFor(() => expect(api.state.services.find((service) => service.id === 2)?.is_active).toBe(false))
  })

  it('reservas: conflicto 409 sin perder datos, alta en otra franja y confirmación', async () => {
    start({authenticated: true})
    const user = userEvent.setup()
    await navigate('reservas', 'Reservas')

    await user.click(await screen.findByRole('button', {name: /Nueva reserva/}))
    const form = screen.getByRole('dialog', {name: 'Nueva reserva'})
    await user.selectOptions(within(form).getByLabelText('Cliente'), '2')
    await user.selectOptions(within(form).getByLabelText('Servicio'), '1')
    await user.type(within(form).getByLabelText('Hora de inicio'), '12:30')
    await user.type(within(form).getByLabelText(/Notas/), 'Reserva ficticia')
    await user.click(within(form).getByRole('button', {name: 'Crear reserva'}))
    expect(await within(form).findByText('Franja no disponible')).toBeTruthy()
    expect((within(form).getByLabelText(/Notas/) as HTMLTextAreaElement).value).toBe('Reserva ficticia')

    const start_ = within(form).getByLabelText('Hora de inicio')
    await user.clear(start_)
    await user.type(start_, '14:00')
    await user.click(within(form).getByRole('button', {name: 'Crear reserva'}))
    const detail = await screen.findByRole('dialog', {name: 'Detalle de la reserva'})
    await user.click(within(detail).getByRole('button', {name: 'Confirmar'}))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Confirmar'}))
    await waitFor(() => expect(api.state.reservations.find((item) => item.starts_at === '14:00:00')?.status).toBe('CONFIRMED'))
    expect(api.state.reservations.filter((item) => item.starts_at === '14:00:00')).toHaveLength(1)
  })
})

describe('Matriz de estados y errores', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 1
    })
    window.sessionStorage.setItem('vinyllab.desktop.reservations', JSON.stringify({date: DAY, view: 'agenda', clientId: null}))
    window.history.replaceState(null, '', '#/configuracion')
  })

  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  const sections = [
    {route: 'clientes', title: 'Clientes', operation: 'clients.list', error: 'No se pudieron cargar los clientes', empty: 'Todavía no hay clientes'},
    {route: 'discos', title: 'Discos', operation: 'vinyls.list', error: 'No se pudieron cargar los discos', empty: 'Todavía no hay discos'},
    {route: 'servicios', title: 'Servicios', operation: 'services.list', error: 'No se pudieron cargar los servicios', empty: 'Todavía no hay servicios'},
    {route: 'reservas', title: 'Reservas', operation: 'reservations.list', error: 'No se pudo cargar la agenda', empty: 'No hay reservas'},
    {route: 'reservas-discos', title: 'Reservas de discos', operation: 'orders.list', error: 'No se pudieron cargar los pedidos', empty: 'Todavía no hay pedidos'},
  ] as const

  it.each(sections)('$title: Loading, Error 500 con reintento y Empty', async ({route, title, operation, error, empty}) => {
    start({authenticated: true, empty: true, failures: {[operation]: [http(500)]}})
    await navigate(route, title)
    expect(await screen.findByText(error)).toBeTruthy()
    await userEvent.click(screen.getAllByRole('button', {name: 'Reintentar'})[0])
    expect(await screen.findByText(empty)).toBeTruthy()
  })

  it('400: la regla de negocio del servidor se explica y el formulario se conserva', async () => {
    start({authenticated: true})
    api.failNext('reservations.create', http(400, 'La API rechazó los datos enviados. VinylLab is closed on Sundays'))
    const user = userEvent.setup()
    await navigate('reservas', 'Reservas')
    await user.click(await screen.findByRole('button', {name: /Nueva reserva/}))
    const form = screen.getByRole('dialog', {name: 'Nueva reserva'})
    await user.selectOptions(within(form).getByLabelText('Cliente'), '1')
    await user.selectOptions(within(form).getByLabelText('Servicio'), '1')
    await user.type(within(form).getByLabelText('Hora de inicio'), '15:00')
    await user.click(within(form).getByRole('button', {name: 'Crear reserva'}))
    expect(await within(form).findByText(/VinylLab cierra los domingos/)).toBeTruthy()
    expect((within(form).getByLabelText('Cliente') as HTMLSelectElement).value).toBe('1')
  })

  it('404: un registro eliminado por otra sesión se explica al abrir la ficha', async () => {
    start({authenticated: true})
    api.failNext('services.get', http(404, 'El recurso solicitado ya no existe. Service not found'))
    const user = userEvent.setup()
    await navigate('servicios', 'Servicios')
    await user.click(await screen.findByRole('button', {name: 'Ver ficha de Limpieza de vinilos'}))
    expect(await screen.findByText(/ya no existe o fue eliminado por otra sesión/)).toBeTruthy()
  })

  it('409: un pedido cambiado en otra sesión no se sobrescribe', async () => {
    start({authenticated: true})
    const user = userEvent.setup()
    await navigate('reservas-discos', 'Reservas de discos')
    await user.click(await screen.findByRole('button', {name: 'Ver pedido #11'}))
    const drawer = await screen.findByRole('dialog', {name: 'Detalle del pedido'})
    await user.click(await within(drawer).findByRole('button', {name: 'Registrar pago en tienda'}))
    api.state.orders[0].payment_status = 'PAID'
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Registrar pago en tienda'}))
    expect(await screen.findByText(/cambió en otra sesión/)).toBeTruthy()
  })

  it('401: una operación rechazada por sesión inválida devuelve al acceso con el motivo', async () => {
    start({authenticated: true})
    api.failNext('vinyls.list', {kind: 'unauthorized', status: 401, message: 'La sesión ya no es válida. Inicia sesión de nuevo.'})
    await act(async () => {
      window.location.hash = '#/discos'
    })
    expect(await screen.findByText('La API rechazó la sesión administrativa. Inicia sesión de nuevo.')).toBeTruthy()
    expect(screen.getByRole('heading', {name: 'Acceso del personal'})).toBeTruthy()
  })
})
