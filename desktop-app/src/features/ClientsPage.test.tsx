// @vitest-environment jsdom

import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {ApiResult, Client, DesktopApi} from '../contracts'
import {ClientsPage} from './ClientsPage'

const client: Client = {
  id: 7,
  name: 'Ana Ruiz',
  email: 'ana@example.test',
  phone: '+34 600 000 007',
  avatar: null,
  is_active: true,
}

type ClientMocks = {
  list: ReturnType<typeof vi.fn>
  get: ReturnType<typeof vi.fn>
  create: ReturnType<typeof vi.fn>
  update: ReturnType<typeof vi.fn>
  remove: ReturnType<typeof vi.fn>
  reservations: ReturnType<typeof vi.fn>
}

function installDesktopApi(): ClientMocks {
  const mocks: ClientMocks = {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    reservations: vi.fn(),
  }
  const desktopApi = {
    session: {
      get: vi.fn(), login: vi.fn(), logout: vi.fn(), onEnded: vi.fn(),
    },
    clients: {
      list: mocks.list,
      get: mocks.get,
      create: mocks.create,
      update: mocks.update,
      remove: mocks.remove,
    },
    vinyls: {list: vi.fn()},
    services: {list: vi.fn()},
    reservations: {list: mocks.reservations},
  } as unknown as DesktopApi
  vi.stubGlobal('desktopApi', desktopApi)
  return mocks
}

function renderPage() {
  return render(<ClientsPage query="" onQueryChange={vi.fn()} />)
}

describe('ClientsPage', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 1
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('muestra el error de listado, permite reintentar y resuelve el vacío', async () => {
    const mocks = installDesktopApi()
    mocks.list
      .mockResolvedValueOnce({ok: false, error: {kind: 'network', message: 'offline'}})
      .mockResolvedValueOnce({ok: true, data: []})
    renderPage()

    expect(await screen.findByText('No se pudieron cargar los clientes')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', {name: 'Reintentar'}))
    expect(await screen.findByText('Todavía no hay clientes')).toBeTruthy()
    expect(mocks.list).toHaveBeenCalledTimes(2)
  })

  it('abre la ficha y presenta las reservas disponibles en la API', async () => {
    const mocks = installDesktopApi()
    mocks.list.mockResolvedValue({ok: true, data: [client]})
    mocks.get.mockResolvedValue({ok: true, data: client})
    mocks.reservations.mockResolvedValue({
      ok: true,
      data: [{
        id: 20,
        client_id: client.id,
        service_id: 3,
        reservation_date: '2026-12-10',
        starts_at: '10:00:00',
        ends_at: '11:00:00',
        status: 'CONFIRMED',
        notes: null,
      }],
    })
    renderPage()

    await userEvent.click(await screen.findByRole('button', {name: 'Ver ficha'}))
    expect(await screen.findByRole('heading', {name: client.name})).toBeTruthy()
    expect(screen.getByText('Servicio #3')).toBeTruthy()
    expect(mocks.get).toHaveBeenCalledWith(client.id)
    expect(mocks.reservations).toHaveBeenCalledWith({clientId: client.id})
  })

  it('conserva el alta tras un conflicto, bloquea doble envío y aplica la respuesta confirmada', async () => {
    const mocks = installDesktopApi()
    mocks.list.mockResolvedValue({ok: true, data: []})
    let resolveCreate: ((result: ApiResult<Client>) => void) | undefined
    mocks.create.mockImplementationOnce(() => new Promise<ApiResult<Client>>((resolve) => {
      resolveCreate = resolve
    }))
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: /Nuevo cliente/}))
    await user.type(screen.getByLabelText('Nombre completo'), 'Nora Díaz')
    await user.type(screen.getByLabelText('Correo electrónico'), 'nora@example.test')
    await user.type(screen.getByLabelText('Contraseña inicial'), 'abcd')
    const submit = screen.getByRole('button', {name: 'Crear cliente'})
    await user.click(submit)
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1))
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    fireEvent.submit(submit.closest('form') as HTMLFormElement)
    expect(mocks.create).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveCreate?.({ok: false, error: {kind: 'http', status: 409, message: 'Conflict'}})
    })
    expect(await screen.findByText('No se pudo guardar')).toBeTruthy()
    expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).value).toBe('nora@example.test')

    const confirmed = {...client, id: 9, name: 'Nora Díaz', email: 'nora@example.test'}
    mocks.create.mockResolvedValueOnce({ok: true, data: confirmed})
    await user.click(screen.getByRole('button', {name: 'Crear cliente'}))
    expect(await screen.findByRole('heading', {name: confirmed.name})).toBeTruthy()
  })

  it('edita con el resultado confirmado y elimina con confirmación devolviendo el foco', async () => {
    const mocks = installDesktopApi()
    mocks.list.mockResolvedValue({ok: true, data: [client]})
    const confirmed = {...client, name: 'Ana R. Martín'}
    mocks.update.mockResolvedValue({ok: true, data: confirmed})
    mocks.remove.mockResolvedValue({ok: true, data: {message: 'Client deleted', client: confirmed}})
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', {name: 'Editar'}))
    const nameInput = screen.getByLabelText('Nombre completo')
    await user.clear(nameInput)
    await user.type(nameInput, confirmed.name)
    await user.click(screen.getByRole('button', {name: 'Guardar cambios'}))
    expect(await screen.findByRole('heading', {name: confirmed.name})).toBeTruthy()
    expect(mocks.update).toHaveBeenCalledWith(client.id, expect.objectContaining({name: confirmed.name}))

    await user.click(screen.getByRole('button', {name: 'Dar de baja'}))
    await user.click(screen.getByRole('button', {name: 'Confirmar baja'}))
    expect(await screen.findByText('Todavía no hay clientes')).toBeTruthy()
    const newClientButton = screen.getByRole('button', {name: /Nuevo cliente/})
    await waitFor(() => expect(document.activeElement).toBe(newClientButton))
    expect(mocks.remove).toHaveBeenCalledWith(client.id)
  })
})
