import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {ApiConfig} from './config'
import {DesktopApiClient} from './api-client'

const config: ApiConfig = {
  clients: new URL('https://clients.example.test/api/'),
  vinyls: new URL('https://vinyls.example.test/api/'),
  services: new URL('https://services.example.test/api/'),
  reservations: new URL('https://reservations.example.test/api/'),
}

const client = {
  id: 7,
  name: 'Ana Ruiz',
  email: 'ana@example.test',
  phone: '+34 600 000 007',
  avatar: null,
  is_active: true,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json'},
  })
}

async function login(api: DesktopApiClient, fetchMock: ReturnType<typeof vi.fn>, expiresIn = 3600) {
  fetchMock.mockResolvedValueOnce(jsonResponse({access_token: 'admin-token', token_type: 'bearer', expires_in: expiresIn}))
  const result = await api.login({username: 'admin', password: 'secret'})
  expect(result.ok).toBe(true)
}

describe('DesktopApiClient clients', () => {
  const onSessionEnded = vi.fn()
  let fetchMock: ReturnType<typeof vi.fn>
  let api: DesktopApiClient

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    onSessionEnded.mockReset()
    api = new DesktopApiClient(config, onSessionEnded)
  })

  afterEach(() => {
    api.logout()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lista clientes y acepta una lista vacía', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse([client]))
    expect(await api.listClients()).toEqual({ok: true, data: [client]})

    fetchMock.mockResolvedValueOnce(jsonResponse([]))
    expect(await api.listClients()).toEqual({ok: true, data: []})
    expect(fetchMock.mock.calls[1][0].toString()).toBe('https://clients.example.test/api/clients')
  })

  it('carga la ficha y las reservas relacionadas con client_id', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse(client))
    expect(await api.getClient(client.id)).toEqual({ok: true, data: client})

    const reservation = {
      id: 20,
      client_id: client.id,
      service_id: 3,
      reservation_date: '2026-12-10',
      starts_at: '10:00:00',
      ends_at: '11:00:00',
      status: 'confirmed',
      notes: null,
    }
    fetchMock.mockResolvedValueOnce(jsonResponse([reservation]))
    expect(await api.listReservations({clientId: client.id})).toEqual({ok: true, data: [reservation]})
    expect(fetchMock.mock.calls[2][0].toString()).toContain('client_id=7')
  })

  it('crea un cliente mediante POST y devuelve la versión confirmada', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse(client, 201))
    const input = {
      name: client.name,
      email: client.email,
      password: 'abcd',
      phone: client.phone,
      avatar: null,
      is_active: true,
    }

    expect(await api.createClient(input)).toEqual({ok: true, data: client})
    const request = fetchMock.mock.calls[1]
    expect(request[1]).toMatchObject({method: 'POST', body: JSON.stringify(input)})
    expect((request[1].headers as Headers).get('Authorization')).toBe('Bearer admin-token')
  })

  it('edita mediante PUT y expone un conflicto 409 accionable', async () => {
    await login(api, fetchMock)
    const updated = {...client, name: 'Ana R. Martín'}
    fetchMock.mockResolvedValueOnce(jsonResponse(updated))
    expect(await api.updateClient(client.id, {name: updated.name})).toEqual({ok: true, data: updated})
    expect(fetchMock.mock.calls[1][1]).toMatchObject({method: 'PUT'})

    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'Email already registered'}, 409))
    const conflict = await api.updateClient(client.id, {email: 'used@example.test'})
    expect(conflict).toMatchObject({ok: false, error: {kind: 'http', status: 409}})
    if (!conflict.ok) expect(conflict.error.message).toContain('conflicto')
  })

  it('elimina y distingue una baja concurrente 404', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse({message: 'Client deleted', client}))
    expect(await api.deleteClient(client.id)).toEqual({ok: true, data: {message: 'Client deleted', client}})
    expect(fetchMock.mock.calls[1][1]).toMatchObject({method: 'DELETE'})

    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'Client not found'}, 404))
    expect(await api.deleteClient(client.id)).toMatchObject({ok: false, error: {kind: 'http', status: 404}})
  })

  it('convierte fallos de transporte y respuestas inválidas en estados recuperables', async () => {
    await login(api, fetchMock)
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    expect(await api.listClients()).toMatchObject({ok: false, error: {kind: 'network'}})

    fetchMock.mockResolvedValueOnce(jsonResponse([{id: 'bad'}]))
    expect(await api.listClients()).toMatchObject({ok: false, error: {kind: 'invalid-response'}})
  })

  it('limpia y anuncia la sesión al recibir 401', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'Expired'}, 401))
    expect(await api.listClients()).toMatchObject({ok: false, error: {kind: 'unauthorized', status: 401}})
    expect(onSessionEnded).toHaveBeenCalledWith('unauthorized')
    expect(api.getPublicSession()).toBeNull()
  })

  it('limpia y anuncia la sesión cuando caduca', async () => {
    vi.useFakeTimers()
    await login(api, fetchMock, 1)
    await vi.advanceTimersByTimeAsync(1001)
    expect(onSessionEnded).toHaveBeenCalledWith('expired')
    expect(api.getPublicSession()).toBeNull()
  })
})
