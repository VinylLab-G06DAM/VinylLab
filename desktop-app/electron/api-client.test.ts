import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {ApiConfig} from './config'
import {DesktopApiClient} from './api-client'

const config: ApiConfig = {
  clients: new URL('https://clients.example.test/api/'),
  vinyls: new URL('https://vinyls.example.test/api/'),
  services: new URL('https://services.example.test/api/'),
  reservations: new URL('https://reservations.example.test/api/'),
  orders: new URL('https://orders.example.test/api/'),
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
      status: 'CONFIRMED',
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

  it('no llama a la API sin sesión y no expone el token en la sesión pública', async () => {
    expect(await api.listClients()).toMatchObject({ok: false, error: {kind: 'unauthorized'}})
    expect(fetchMock).not.toHaveBeenCalled()

    await login(api, fetchMock)
    const session = api.getPublicSession()
    expect(session).toMatchObject({username: 'admin'})
    expect(JSON.stringify(session)).not.toContain('admin-token')

    api.logout()
    expect(api.getPublicSession()).toBeNull()
    expect(onSessionEnded).not.toHaveBeenCalled()
  })

  it('distingue credenciales inválidas de una respuesta de login incompatible', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'Invalid credentials'}, 401))
    expect(await api.login({username: 'admin', password: 'bad'})).toMatchObject({
      ok: false, error: {kind: 'unauthorized', message: 'El usuario o la contraseña no son válidos.'},
    })
    expect(onSessionEnded).not.toHaveBeenCalled()

    fetchMock.mockResolvedValueOnce(jsonResponse({access_token: 'x', token_type: 'mac', expires_in: 60}))
    expect(await api.login({username: 'admin', password: 'secret'})).toMatchObject({ok: false, error: {kind: 'invalid-response'}})
    expect(api.getPublicSession()).toBeNull()
  })

  it('trata 500 y cuerpos no JSON como errores recuperables', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'boom'}, 500))
    expect(await api.listClients()).toMatchObject({ok: false, error: {kind: 'http', status: 500}})
    fetchMock.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', {status: 502, headers: {'Content-Type': 'text/html'}}))
    expect(await api.listClients()).toMatchObject({ok: false, error: {kind: 'invalid-response', status: 502}})
    expect(api.getPublicSession()).not.toBeNull()
  })
})

describe('DesktopApiClient catálogos', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let api: DesktopApiClient

  const vinylInput = {
    name: 'Disco', author: 'Grupo', price: 10, stock: 0, is_active: false, genre: null,
    release_year: null, cover_url: null, description: null, label: null,
    rental_price: null, rental_days: 7, rental_available: true,
  }

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    api = new DesktopApiClient(config, vi.fn())
  })

  afterEach(() => {
    api.logout()
    vi.unstubAllGlobals()
  })

  it('usa GET/POST/PUT/DELETE de vinilos y completa los valores por defecto del OpenAPI', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse([{id: 1, name: 'Disco', author: 'Grupo', price: 10}]))
    expect(await api.listVinyls()).toEqual({ok: true, data: [{...vinylInput, id: 1, is_active: true}]})

    fetchMock.mockResolvedValueOnce(jsonResponse({...vinylInput, id: 2}, 201))
    await api.createVinyl(vinylInput)
    fetchMock.mockResolvedValueOnce(jsonResponse({...vinylInput, id: 2}))
    await api.updateVinyl(2, vinylInput)
    fetchMock.mockResolvedValueOnce(jsonResponse({message: 'Vinyl deleted', vinyl: {...vinylInput, id: 2}}))
    expect(await api.deleteVinyl(2)).toMatchObject({ok: true, data: {vinyl: {id: 2}}})

    const calls = fetchMock.mock.calls.slice(2).map(([url, init]) => [init.method, url.toString()])
    expect(calls).toEqual([
      ['POST', 'https://vinyls.example.test/api/vinyls'],
      ['PUT', 'https://vinyls.example.test/api/vinyls/2'],
      ['DELETE', 'https://vinyls.example.test/api/vinyls/2'],
    ])
    expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual(vinylInput)
  })

  it('desactiva servicios con PATCH y expone el 409 de eliminación con reservas', async () => {
    await login(api, fetchMock)
    const service = {id: 4, name: 'Limpieza', description: '', price: 5, duration_minutes: 30, is_active: false}
    fetchMock.mockResolvedValueOnce(jsonResponse(service))
    expect(await api.deactivateService(4)).toEqual({ok: true, data: service})
    expect(fetchMock.mock.calls[1][1]).toMatchObject({method: 'PATCH'})
    expect(fetchMock.mock.calls[1][0].toString()).toBe('https://services.example.test/api/services/4/deactivate')

    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'Service has reservations; deactivate it instead'}, 409))
    expect(await api.deleteService(4)).toMatchObject({ok: false, error: {kind: 'http', status: 409}})
  })
})

describe('DesktopApiClient reservas', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let api: DesktopApiClient

  const input = {
    client_id: 7, service_id: 3, reservation_date: '2026-12-10', starts_at: '10:00:00',
    ends_at: '11:00:00', status: 'PENDING' as const, notes: null,
  }

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    api = new DesktopApiClient(config, vi.fn())
  })

  afterEach(() => {
    api.logout()
    vi.unstubAllGlobals()
  })

  it('filtra por fecha y cliente y usa las rutas publicadas para el CRUD', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse([{...input, id: 1}]))
    expect(await api.listReservations({date: '2026-12-10', clientId: 7})).toEqual({ok: true, data: [{...input, id: 1}]})
    fetchMock.mockResolvedValueOnce(jsonResponse({...input, id: 1}))
    await api.getReservation(1)
    fetchMock.mockResolvedValueOnce(jsonResponse({...input, id: 2}, 201))
    await api.createReservation(input)
    fetchMock.mockResolvedValueOnce(jsonResponse({...input, id: 2, status: 'CONFIRMED'}))
    await api.updateReservation(2, {...input, status: 'CONFIRMED'})
    fetchMock.mockResolvedValueOnce(jsonResponse({message: 'Reservation deleted'}))
    expect(await api.deleteReservation(2)).toEqual({ok: true, data: {message: 'Reservation deleted'}})

    const calls = fetchMock.mock.calls.slice(1).map(([url, init]) => [init.method, url.toString()])
    expect(calls).toEqual([
      ['GET', 'https://reservations.example.test/api/getreservations?client_id=7&date=2026-12-10'],
      ['GET', 'https://reservations.example.test/api/getreservations/1'],
      ['POST', 'https://reservations.example.test/api/postreservation'],
      ['PUT', 'https://reservations.example.test/api/putreservation/2'],
      ['DELETE', 'https://reservations.example.test/api/deletereservation/2'],
    ])
  })

  it('distingue solape 409, error 500 y estados fuera del contrato', async () => {
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'Slot not available'}, 409))
    const conflict = await api.createReservation(input)
    expect(conflict).toMatchObject({ok: false, error: {kind: 'http', status: 409}})
    if (!conflict.ok) expect(conflict.error.message).toContain('Slot not available')

    fetchMock.mockResolvedValueOnce(jsonResponse({detail: 'boom'}, 500))
    expect(await api.listReservations({date: '2026-12-10'})).toMatchObject({ok: false, error: {kind: 'http', status: 500}})

    fetchMock.mockResolvedValueOnce(jsonResponse([{...input, id: 1, status: 'confirmed'}]))
    expect(await api.listReservations()).toMatchObject({ok: false, error: {kind: 'invalid-response'}})
  })
})

describe('DesktopApiClient pedidos', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  const serverOrder = {
    id: 5, client_id: 7, idempotency_key: 'checkout-12345678', delivery_method: 'PICKUP', payment_method: 'IN_STORE',
    fulfillment_status: 'READY', payment_status: 'PENDING', subtotal: 25, shipping_cost: 0, total: 25,
    shipping_address: null, payment_expires_at: null, payment_expired_at: null, stripe_payment_intent_id: 'pi_secret',
    stripe_refund_id: null, paid_at: null, refund_requested_at: null, refunded_at: null, refund_failed_at: null,
    refund_failure_reason: null, stock_restored_at: null, cancelled_at: null,
    created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
    lines: [{id: 1, vinyl_id: 3, vinyl_name: 'Kind of Blue', quantity: 1, unit_price: 25, line_total: 25}],
  }

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('usa las rutas administrativas y no expone claves internas al renderer', async () => {
    const api = new DesktopApiClient(config, vi.fn())
    await login(api, fetchMock)
    fetchMock.mockResolvedValueOnce(jsonResponse([serverOrder]))
    const list = await api.listOrders()
    expect(list.ok && list.data[0]).toMatchObject({id: 5, fulfillment_status: 'READY'})
    expect(list.ok && 'idempotency_key' in list.data[0]).toBe(false)
    expect(list.ok && 'stripe_payment_intent_id' in list.data[0]).toBe(false)

    fetchMock.mockResolvedValueOnce(jsonResponse({...serverOrder, payment_status: 'PAID'}))
    await api.updateOrderPayment(5, 'PAID')
    fetchMock.mockResolvedValueOnce(jsonResponse({...serverOrder, payment_status: 'PAID', fulfillment_status: 'DELIVERED'}))
    await api.updateOrderFulfillment(5, 'DELIVERED')
    const calls = fetchMock.mock.calls.slice(1).map(([url, init]) => [init.method, url.toString(), init.body])
    expect(calls).toEqual([
      ['GET', 'https://orders.example.test/api/orders', undefined],
      ['PUT', 'https://orders.example.test/api/orders/5/payment', '{"status":"PAID"}'],
      ['PUT', 'https://orders.example.test/api/orders/5/fulfillment', '{"status":"DELIVERED"}'],
    ])
    api.logout()
  })

  it('devuelve un error de configuración sin llamar a la red si falta la URL de pedidos', async () => {
    const api = new DesktopApiClient({...config, orders: null}, vi.fn())
    await login(api, fetchMock)
    expect(await api.listOrders()).toMatchObject({ok: false, error: {kind: 'configuration'}})
    expect(fetchMock).toHaveBeenCalledTimes(1)
    api.logout()
  })
})
