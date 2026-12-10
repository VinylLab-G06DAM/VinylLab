import {vi} from 'vitest'
import type {DesktopApi, Order} from '../contracts'

type MockedGroup<T> = {[K in keyof T]: ReturnType<typeof vi.fn>}

export type DesktopApiMock = {
  [K in keyof DesktopApi]: MockedGroup<DesktopApi[K]>
}

export function installDesktopApiMock(): DesktopApiMock {
  const mock: DesktopApiMock = {
    session: {get: vi.fn(), login: vi.fn(), logout: vi.fn(), onEnded: vi.fn()},
    clients: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn()},
    vinyls: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn()},
    services: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), deactivate: vi.fn(), remove: vi.fn()},
    reservations: {list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn()},
    orders: {list: vi.fn(), get: vi.fn(), updateFulfillment: vi.fn(), updatePayment: vi.fn()},
  }
  vi.stubGlobal('desktopApi', mock as unknown as DesktopApi)
  return mock
}

export function runAnimationFramesImmediately() {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0)
    return 1
  })
}

export const sampleOrder: Order = {
  id: 1, client_id: 7, delivery_method: 'PICKUP', payment_method: 'IN_STORE', fulfillment_status: 'PENDING',
  payment_status: 'PENDING', subtotal: 50, shipping_cost: 0, total: 50, shipping_address: null,
  payment_expires_at: null, payment_expired_at: null, paid_at: null, refund_requested_at: null, refunded_at: null,
  refund_failed_at: null, refund_failure_reason: null, cancelled_at: null,
  created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
  lines: [{id: 1, vinyl_id: 3, vinyl_name: 'Kind of Blue', quantity: 2, unit_price: 25, line_total: 50}],
}
