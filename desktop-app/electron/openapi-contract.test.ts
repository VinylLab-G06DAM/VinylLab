import {readFileSync} from 'node:fs'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import type {ApiResult} from '../src/contracts'
import {DesktopApiClient} from './api-client'
import type {ApiConfig, ApiService} from './config'

// Contract tests against the versioned OpenAPI documents in docs/openapi.
// They fail when the desktop client accepts a response the contract forbids, rejects one it allows,
// or calls a path, method or body that the contract does not publish.

type Schema = {
  $ref?: string
  type?: string
  format?: string
  pattern?: string
  enum?: unknown[]
  anyOf?: Schema[]
  items?: Schema
  properties?: Record<string, Schema>
  required?: string[]
  minimum?: number
  exclusiveMinimum?: number
  default?: unknown
}

type OpenApi = {
  paths: Record<string, Record<string, {requestBody?: {content: {'application/json': {schema: Schema}}}}>>
  components: {schemas: Record<string, Schema>}
}

const specs: Record<ApiService, OpenApi> = {
  clients: load('desktop_clients'),
  vinyls: load('desktop_vinyls'),
  services: load('desktop_services'),
  reservations: load('desktop_reservations'),
  orders: load('desktop_orders'),
}

function load(name: string): OpenApi {
  return JSON.parse(readFileSync(new URL(`../../docs/openapi/${name}.openapi.json`, import.meta.url), 'utf-8')) as OpenApi
}

const config: ApiConfig = {
  clients: new URL('https://clients.test/'),
  vinyls: new URL('https://vinyls.test/'),
  services: new URL('https://services.test/'),
  reservations: new URL('https://reservations.test/'),
  orders: new URL('https://orders.test/'),
}

function resolve(spec: OpenApi, schema: Schema): Schema {
  let current = schema
  while (current.$ref) current = spec.components.schemas[current.$ref.split('/').pop() as string]
  return current
}

function nonNull(spec: OpenApi, schema: Schema): Schema {
  const resolved = resolve(spec, schema)
  return resolved.anyOf ? resolve(spec, resolved.anyOf.find((option) => option.type !== 'null') as Schema) : resolved
}

/** Builds a value that satisfies the schema, using every documented property. */
function sample(spec: OpenApi, schema: Schema): unknown {
  const declared = resolve(spec, schema)
  if (declared.default !== undefined && declared.default !== null) return declared.default
  const resolved = nonNull(spec, schema)
  if (resolved.enum) return resolved.enum[0]
  switch (resolved.type) {
    case 'string':
      if (resolved.format === 'date') return '2030-06-12'
      if (resolved.format === 'time') return '10:00:00'
      if (resolved.format === 'date-time') return '2030-06-12T10:00:00Z'
      if (resolved.pattern === '^https?://') return 'https://example.test/cover.jpg'
      if (resolved.pattern === '^[0-9]{5}$') return '28001'
      if (resolved.pattern === '^ES$') return 'ES'
      return 'Texto de ejemplo'
    case 'integer':
      return resolved.minimum ?? (resolved.exclusiveMinimum !== undefined ? resolved.exclusiveMinimum + 1 : 1)
    case 'number':
      return resolved.minimum ?? 10
    case 'boolean':
      return true
    case 'array':
      return [sample(spec, resolved.items as Schema)]
    default:
      return Object.fromEntries(Object.entries(resolved.properties ?? {}).map(([key, value]) => [key, sample(spec, value)]))
  }
}

function wrongValue(spec: OpenApi, schema: Schema): unknown {
  const type = nonNull(spec, schema).type
  return type === 'string' ? 42 : type === 'array' ? 'not-a-list' : 'not-valid'
}

type ResponseCase = {
  service: ApiService
  schema: string
  call: (api: DesktopApiClient) => Promise<ApiResult<unknown>>
  wrap?: (item: unknown) => unknown
  /** Required by OpenAPI but intentionally not consumed (never forwarded to the renderer). */
  ignored?: string[]
}

const responseCases: ResponseCase[] = [
  {service: 'clients', schema: 'UserPublic', call: (api) => api.getClient(1)},
  {service: 'vinyls', schema: 'Vinyl', call: (api) => api.getVinyl(1)},
  {service: 'services', schema: 'Service', call: (api) => api.getService(1)},
  {service: 'reservations', schema: 'Reservation', call: (api) => api.getReservation(1)},
  {service: 'orders', schema: 'Order', call: (api) => api.getOrder(1),
    ignored: ['idempotency_key', 'stripe_payment_intent_id', 'stripe_refund_id', 'stock_restored_at']},
  {service: 'clients', schema: 'UserPublic', call: (api) => api.listClients(), wrap: (item) => [item]},
]

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}})
}

describe('Contrato OpenAPI de las respuestas', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let api: DesktopApiClient

  beforeEach(async () => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    api = new DesktopApiClient(config, vi.fn())
    fetchMock.mockResolvedValueOnce(json(sample(specs.clients, {$ref: '#/components/schemas/AdminLoginResponse'})))
    expect((await api.login({username: 'admin', password: 'secret'})).ok).toBe(true)
  })

  afterEach(() => {
    api.logout()
    vi.unstubAllGlobals()
  })

  async function run(testCase: ResponseCase, item: unknown) {
    fetchMock.mockResolvedValueOnce(json(testCase.wrap ? testCase.wrap(item) : item))
    return testCase.call(api)
  }

  it.each(responseCases)('$service · $schema: acepta una respuesta conforme', async (testCase) => {
    const spec = specs[testCase.service]
    expect(await run(testCase, sample(spec, {$ref: `#/components/schemas/${testCase.schema}`}))).toMatchObject({ok: true})
  })

  it.each(responseCases)('$service · $schema: rechaza campos requeridos ausentes, tipos y enums incompatibles', async (testCase) => {
    const spec = specs[testCase.service]
    const schema = resolve(spec, {$ref: `#/components/schemas/${testCase.schema}`})
    const valid = sample(spec, schema) as Record<string, unknown>
    const consumed = (key: string) => !testCase.ignored?.includes(key)

    for (const key of (schema.required ?? []).filter(consumed)) {
      const broken = {...valid}
      delete broken[key]
      expect(await run(testCase, broken), `sin ${key}`).toMatchObject({ok: false, error: {kind: 'invalid-response'}})
    }
    for (const [key, property] of Object.entries(schema.properties ?? {}).filter(([key]) => consumed(key))) {
      expect(await run(testCase, {...valid, [key]: wrongValue(spec, property)}), `${key} con tipo incorrecto`)
        .toMatchObject({ok: false, error: {kind: 'invalid-response'}})
      const values = nonNull(spec, property).enum
      if (values) {
        for (const value of values) expect(await run(testCase, {...valid, [key]: value}), `${key}=${String(value)}`).toMatchObject({ok: true})
        expect(await run(testCase, {...valid, [key]: 'NO_PUBLICADO'}), `${key} fuera del enum`).toMatchObject({ok: false})
      }
    }
  })

  it('rechaza un login sin access_token', async () => {
    const fresh = new DesktopApiClient(config, vi.fn())
    fetchMock.mockResolvedValueOnce(json({token_type: 'bearer', expires_in: 60}))
    expect(await fresh.login({username: 'admin', password: 'secret'})).toMatchObject({ok: false, error: {kind: 'invalid-response'}})
  })
})

type RequestCase = {service: ApiService; call: (api: DesktopApiClient) => Promise<unknown>}

const vinyl = {name: 'Disco', author: 'Grupo', price: 10, stock: 0, is_active: true, genre: null, release_year: null, cover_url: null,
  description: null, label: null, rental_price: null, rental_days: 7, rental_available: true}
const service = {name: 'Limpieza', description: '', price: 5, duration_minutes: 30, is_active: true}
const reservation = {client_id: 1, service_id: 1, reservation_date: '2030-06-12', starts_at: '10:00:00', ends_at: '10:30:00', status: 'PENDING' as const, notes: null}

const requestCases: RequestCase[] = [
  {service: 'clients', call: (api) => api.listClients()},
  {service: 'clients', call: (api) => api.getClient(1)},
  {service: 'clients', call: (api) => api.createClient({name: 'Ana', email: 'ana@example.test', password: 'abcd', phone: null, avatar: null, is_active: true})},
  {service: 'clients', call: (api) => api.updateClient(1, {name: 'Ana'})},
  {service: 'clients', call: (api) => api.deleteClient(1)},
  {service: 'vinyls', call: (api) => api.listVinyls()},
  {service: 'vinyls', call: (api) => api.getVinyl(1)},
  {service: 'vinyls', call: (api) => api.createVinyl(vinyl)},
  {service: 'vinyls', call: (api) => api.updateVinyl(1, vinyl)},
  {service: 'vinyls', call: (api) => api.deleteVinyl(1)},
  {service: 'services', call: (api) => api.listServices()},
  {service: 'services', call: (api) => api.getService(1)},
  {service: 'services', call: (api) => api.createService(service)},
  {service: 'services', call: (api) => api.updateService(1, service)},
  {service: 'services', call: (api) => api.deactivateService(1)},
  {service: 'services', call: (api) => api.deleteService(1)},
  {service: 'reservations', call: (api) => api.listReservations({date: '2030-06-12', clientId: 1})},
  {service: 'reservations', call: (api) => api.getReservation(1)},
  {service: 'reservations', call: (api) => api.createReservation(reservation)},
  {service: 'reservations', call: (api) => api.updateReservation(1, reservation)},
  {service: 'reservations', call: (api) => api.deleteReservation(1)},
  {service: 'orders', call: (api) => api.listOrders()},
  {service: 'orders', call: (api) => api.getOrder(1)},
  {service: 'orders', call: (api) => api.updateOrderFulfillment(1, 'READY')},
  {service: 'orders', call: (api) => api.updateOrderPayment(1, 'PAID')},
]

function matchPath(spec: OpenApi, pathname: string, method: string) {
  return Object.entries(spec.paths).find(([template, operations]) => {
    const pattern = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`)
    return pattern.test(pathname) && method in operations
  })
}

describe('Contrato OpenAPI de las peticiones', () => {
  it.each(requestCases)('$service: cada llamada usa una ruta, método y cuerpo publicados', async ({service: name, call}) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const api = new DesktopApiClient(config, vi.fn())
    fetchMock.mockResolvedValueOnce(json({access_token: 'token', token_type: 'bearer', expires_in: 60}))
    await api.login({username: 'admin', password: 'secret'})
    fetchMock.mockResolvedValueOnce(json({}))
    await call(api)

    const [url, init] = fetchMock.mock.calls[1] as [URL, RequestInit]
    const spec = specs[name]
    const method = (init.method ?? 'GET').toLowerCase()
    const match = matchPath(spec, url.pathname, method)
    expect(match, `${method.toUpperCase()} ${url.pathname}`).toBeDefined()
    for (const key of url.searchParams.keys()) {
      const parameters = (match?.[1][method] as {parameters?: Array<{name: string; in: string}>}).parameters ?? []
      expect(parameters.some((parameter) => parameter.in === 'query' && parameter.name === key), `query ${key}`).toBe(true)
    }
    const bodySchema = match?.[1][method].requestBody?.content['application/json'].schema
    if (init.body) {
      expect(bodySchema, 'el contrato no publica cuerpo').toBeDefined()
      const resolved = resolve(spec, bodySchema as Schema)
      const body = JSON.parse(String(init.body)) as Record<string, unknown>
      expect(Object.keys(body).filter((key) => !(key in (resolved.properties ?? {}))), 'campos no publicados').toEqual([])
      expect((resolved.required ?? []).filter((key) => !(key in body)), 'campos requeridos ausentes').toEqual([])
    }
    api.logout()
    vi.unstubAllGlobals()
  })
})
