// @vitest-environment jsdom

import {act, cleanup, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {ApiResult, Client, Reservation, Service} from '../contracts'
import {ReservationsPage} from './ReservationsPage'
import {installDesktopApiMock, runAnimationFramesImmediately, type DesktopApiMock} from './test-desktop-api'

const DAY = '2030-06-12'

const clients: Client[] = [
  {id: 7, name: 'Ana Ruiz', email: 'ana@example.test', phone: null, avatar: null, is_active: true},
  {id: 8, name: 'Luis Gil', email: 'luis@example.test', phone: null, avatar: null, is_active: true},
]

const services: Service[] = [
  {id: 3, name: 'Limpieza', description: '', price: 10, duration_minutes: 45, is_active: true},
  {id: 4, name: 'Audición', description: '', price: 0, duration_minutes: 60, is_active: true},
]

const pending: Reservation = {
  id: 1, client_id: 7, service_id: 3, reservation_date: DAY, starts_at: '10:00:00',
  ends_at: '10:45:00', status: 'PENDING', notes: 'Trae sus discos',
}
const cancelled: Reservation = {...pending, id: 2, client_id: 8, service_id: 4, starts_at: '12:00:00', ends_at: '13:00:00', status: 'CANCELLED', notes: null}

function setup(reservations: Reservation[] = [pending, cancelled]): DesktopApiMock {
  const api = installDesktopApiMock()
  api.clients.list.mockResolvedValue({ok: true, data: clients})
  api.services.list.mockResolvedValue({ok: true, data: services})
  api.reservations.list.mockResolvedValue({ok: true, data: reservations})
  return api
}

function formDialog() {
  return screen.getByRole('dialog', {name: /^(Nueva reserva|Editar o reasignar reserva)$/})
}

function renderPage() {
  return render(<ReservationsPage query="" onQueryChange={vi.fn()} />)
}

describe('ReservationsPage', () => {
  beforeEach(() => {
    runAnimationFramesImmediately()
    window.sessionStorage.setItem('vinyllab.desktop.reservations', JSON.stringify({date: DAY, view: 'agenda', clientId: null}))
  })

  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it('consulta la agenda por fecha y cliente en el servidor y conserva el día al refrescar', async () => {
    const api = setup()
    renderPage()
    const user = userEvent.setup()

    const agenda = await screen.findByRole('list', {name: 'Agenda por horas'})
    expect(within(agenda).getByText('Limpieza')).toBeTruthy()
    expect(within(agenda).getByText(/Ana Ruiz/)).toBeTruthy()
    expect(api.reservations.list).toHaveBeenLastCalledWith({date: DAY})

    await user.selectOptions(screen.getByLabelText('Filtrar por cliente'), '7')
    await waitFor(() => expect(api.reservations.list).toHaveBeenLastCalledWith({date: DAY, clientId: 7}))
    await user.click(screen.getByRole('button', {name: 'Actualizar'}))
    await waitFor(() => expect(api.reservations.list).toHaveBeenLastCalledWith({date: DAY, clientId: 7}))

    await user.click(screen.getByRole('button', {name: 'Día siguiente'}))
    await waitFor(() => expect(api.reservations.list).toHaveBeenLastCalledWith({date: '2030-06-13', clientId: 7}))
    expect(JSON.parse(window.sessionStorage.getItem('vinyllab.desktop.reservations') ?? '{}'))
      .toEqual({date: '2030-06-13', view: 'agenda', clientId: 7})
  })

  it('filtra por servicio y estado en local y cambia a la vista de listado', async () => {
    setup()
    renderPage()
    const user = userEvent.setup()

    await screen.findByRole('list', {name: 'Agenda por horas'})
    await user.click(screen.getByRole('button', {name: 'Listado'}))
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)

    await user.selectOptions(screen.getByLabelText('Filtrar por estado'), 'active')
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    await user.selectOptions(screen.getByLabelText('Filtrar por estado'), 'all')
    await user.selectOptions(screen.getByLabelText('Filtrar por servicio'), '4')
    expect(within(screen.getByRole('table')).getByText('Cancelada')).toBeTruthy()
    expect(within(screen.getByRole('table')).queryByText('Pendiente')).toBeNull()
  })

  it('muestra vacío, error con reintento y sesión caducada', async () => {
    const api = setup([])
    api.reservations.list
      .mockResolvedValueOnce({ok: false, error: {kind: 'unauthorized', status: 401, message: 'x'}})
      .mockResolvedValueOnce({ok: false, error: {kind: 'http', status: 500, message: 'x'}})
      .mockResolvedValueOnce({ok: true, data: []})
    renderPage()
    const user = userEvent.setup()

    expect(await screen.findByText(/sesión administrativa ha caducado/)).toBeTruthy()
    await user.click(screen.getByRole('button', {name: 'Reintentar'}))
    expect(await screen.findByText(/servidor de reservas falló/)).toBeTruthy()
    await user.click(screen.getByRole('button', {name: 'Reintentar'}))
    expect(await screen.findByText('No hay reservas')).toBeTruthy()
  })

  it('conserva el formulario ante un 409, muestra franjas ocupadas y crea la reserva sin duplicados', async () => {
    const api = setup([pending])
    let resolveConflict: ((value: ApiResult<Reservation>) => void) | undefined
    const created: Reservation = {...pending, id: 9, client_id: 8, starts_at: '11:00:00', ends_at: '11:45:00', notes: 'Primera visita'}
    api.reservations.create
      .mockImplementationOnce(() => new Promise<ApiResult<Reservation>>((resolve) => { resolveConflict = resolve }))
      .mockResolvedValueOnce({ok: true, data: created})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: /Nueva reserva/}))
    await user.selectOptions(within(formDialog()).getByLabelText('Cliente'), '8')
    await user.selectOptions(within(formDialog()).getByLabelText('Servicio'), '3')
    await user.type(within(formDialog()).getByLabelText('Hora de inicio'), '10:15')
    await user.type(within(formDialog()).getByLabelText(/Notas/), 'Primera visita')
    await user.click(screen.getByRole('button', {name: 'Crear reserva'}))
    await user.click(screen.getByRole('button', {name: 'Guardando…'}))
    expect(api.reservations.create).toHaveBeenCalledTimes(1)
    expect(api.reservations.create).toHaveBeenCalledWith({
      client_id: 8, service_id: 3, reservation_date: DAY, starts_at: '10:15:00', ends_at: '11:00:00', status: 'PENDING', notes: 'Primera visita',
    })

    await act(async () => resolveConflict?.({ok: false, error: {kind: 'http', status: 409, message: 'Slot not available'}}))
    expect(await screen.findByText('Franja no disponible')).toBeTruthy()
    expect(await within(screen.getByRole('dialog', {name: 'Nueva reserva'})).findByText('10:00–10:45')).toBeTruthy()
    expect((within(formDialog()).getByLabelText(/Notas/) as HTMLTextAreaElement).value).toBe('Primera visita')
    expect((within(formDialog()).getByLabelText('Cliente') as HTMLSelectElement).value).toBe('8')

    const start = within(formDialog()).getByLabelText('Hora de inicio')
    await user.clear(start)
    await user.type(start, '11:00')
    await user.click(screen.getByRole('button', {name: 'Crear reserva'}))
    expect(await screen.findByRole('heading', {name: 'Detalle de la reserva'})).toBeTruthy()
    await user.click(screen.getByRole('button', {name: 'Cerrar ficha de la reserva'}))
    const agenda = screen.getByRole('list', {name: 'Agenda por horas'})
    expect(within(agenda).getAllByRole('button')).toHaveLength(2)
  })

  it('confirma desde la ficha con la copia vigente y no ofrece acciones sobre reservas canceladas', async () => {
    const api = setup()
    api.reservations.get.mockImplementation((id: number) => Promise.resolve({ok: true, data: id === 1 ? pending : cancelled}))
    api.reservations.update.mockResolvedValue({ok: true, data: {...pending, status: 'CONFIRMED'}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: /10:00–10:45/}))
    await user.click(await screen.findByRole('button', {name: 'Confirmar'}))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Confirmar'}))
    await waitFor(() => expect(api.reservations.update).toHaveBeenCalledWith(1, {
      client_id: 7, service_id: 3, reservation_date: DAY, starts_at: '10:00:00', ends_at: '10:45:00', status: 'CONFIRMED', notes: 'Trae sus discos',
    }))
    const drawer = await screen.findByRole('dialog', {name: 'Detalle de la reserva'})
    expect(within(drawer).getAllByText('Confirmada').length).toBeGreaterThan(0)
    expect(within(drawer).getByRole('button', {name: 'Marcar completada'})).toBeTruthy()
    await user.click(within(drawer).getByRole('button', {name: 'Cerrar ficha de la reserva'}))

    await user.click(screen.getByRole('button', {name: /12:00–13:00/}))
    const cancelledDrawer = await screen.findByRole('dialog', {name: 'Detalle de la reserva'})
    await within(cancelledDrawer).findByText(/son definitivas/)
    expect(within(cancelledDrawer).queryByRole('button', {name: 'Confirmar'})).toBeNull()
    expect(within(cancelledDrawer).queryByRole('button', {name: 'Editar o reasignar'})).toBeNull()
  })

  it('reasigna el cliente y elimina la reserva', async () => {
    const api = setup([pending])
    api.reservations.get.mockResolvedValue({ok: true, data: pending})
    api.reservations.update.mockResolvedValue({ok: true, data: {...pending, client_id: 8}})
    api.reservations.remove.mockResolvedValue({ok: true, data: {message: 'Reservation deleted'}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: /10:00–10:45/}))
    await user.click(await screen.findByRole('button', {name: 'Editar o reasignar'}))
    await user.selectOptions(within(formDialog()).getByLabelText('Cliente'), '8')
    await user.click(screen.getByRole('button', {name: 'Guardar cambios'}))
    await waitFor(() => expect(api.reservations.update).toHaveBeenCalledWith(1, expect.objectContaining({client_id: 8, starts_at: '10:00:00'})))
    const drawer = await screen.findByRole('dialog', {name: 'Detalle de la reserva'})
    expect(within(drawer).getAllByText(/Luis Gil/).length).toBeGreaterThan(0)

    await user.click(within(drawer).getByRole('button', {name: 'Eliminar'}))
    await user.click(screen.getByRole('button', {name: 'Eliminar definitivamente'}))
    expect(await screen.findByText('No hay reservas')).toBeTruthy()
    expect(api.reservations.remove).toHaveBeenCalledWith(1)
  })
})
