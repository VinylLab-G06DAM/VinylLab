import {describe, expect, it} from 'vitest'
import {DesktopApiClient} from './api-client'
import {loadApiConfig} from './config'

// Smoke test against running desktop APIs (scripts/start_desktop_apis.ps1). Read-only: it never writes data.
// Run with: $env:VINYLLAB_DESKTOP_LIVE = '1'; $env:VINYLLAB_DESKTOP_ADMIN_USER = '...'; $env:VINYLLAB_DESKTOP_ADMIN_PASSWORD = '...'
//           plus the VINYLLAB_DESKTOP_*_API_URL variables, then: npx vitest run electron/live-api.test.ts
const live = process.env.VINYLLAB_DESKTOP_LIVE === '1'

describe.skipIf(!live)('APIs desktop en ejecución', () => {
  it('un login administrativo sirve en todas y sus respuestas cumplen el contrato del cliente', async () => {
    const api = new DesktopApiClient(loadApiConfig(false), () => undefined)
    const session = await api.login({
      username: process.env.VINYLLAB_DESKTOP_ADMIN_USER ?? '',
      password: process.env.VINYLLAB_DESKTOP_ADMIN_PASSWORD ?? '',
    })
    expect(session).toMatchObject({ok: true})

    const results = {
      clients: await api.listClients(),
      vinyls: await api.listVinyls(),
      services: await api.listServices(),
      reservations: await api.listReservations(),
    }
    for (const [name, result] of Object.entries(results)) expect(result, name).toMatchObject({ok: true})

    const orders = await api.listOrders()
    expect(orders.ok || orders.error.kind === 'configuration').toBe(true)
    api.logout()
  })
})
