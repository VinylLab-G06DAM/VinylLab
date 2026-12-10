import {describe, expect, it} from 'vitest'
import type {Order} from '../contracts'
import {filterOrders, isActionStillValid, orderActions, orderErrorMessage} from './order-utils'
import {sampleOrder as baseOrder} from './test-desktop-api'


const targets = (order: Order) => orderActions(order).map((action) => `${action.kind}:${action.to}${action.blockedReason ? ':blocked' : ''}`)

describe('orderActions', () => {
  it('ofrece solo las transiciones de preparación y pago que acepta la API', () => {
    expect(targets(baseOrder)).toEqual(['fulfillment:PREPARING', 'fulfillment:READY', 'payment:PAID'])
    expect(targets({...baseOrder, fulfillment_status: 'PREPARING'})).toEqual(['fulfillment:READY', 'payment:PAID'])
    expect(targets({...baseOrder, fulfillment_status: 'READY'})).toEqual(['fulfillment:DELIVERED:blocked', 'payment:PAID'])
    expect(targets({...baseOrder, fulfillment_status: 'READY', payment_status: 'PAID'})).toEqual(['fulfillment:DELIVERED'])
    expect(targets({...baseOrder, fulfillment_status: 'DELIVERED', payment_status: 'PAID'})).toEqual([])
  })

  it('no registra pagos online y permite cerrar reembolsos en tienda', () => {
    expect(targets({...baseOrder, payment_method: 'ONLINE', delivery_method: 'SHIPPING'})).toEqual(['fulfillment:PREPARING', 'fulfillment:READY'])
    expect(targets({...baseOrder, fulfillment_status: 'CANCELLED', payment_status: 'REFUND_PENDING'})).toEqual(['payment:REFUNDED'])
    expect(targets({...baseOrder, payment_method: 'ONLINE', fulfillment_status: 'CANCELLED', payment_status: 'REFUND_PENDING'})).toEqual([])
  })

  it('detecta que otra sesión invalidó la acción elegida', () => {
    const [prepare] = orderActions(baseOrder)
    expect(isActionStillValid(baseOrder, prepare)).toBe(true)
    expect(isActionStillValid({...baseOrder, fulfillment_status: 'READY'}, prepare)).toBe(false)
  })
})

describe('filterOrders', () => {
  it('filtra por estado abierto, pago, entrega y texto y ordena por fecha', () => {
    const orders = [
      baseOrder,
      {...baseOrder, id: 2, fulfillment_status: 'DELIVERED' as const, payment_status: 'PAID' as const, created_at: '2026-12-03T10:00:00Z'},
      {...baseOrder, id: 3, delivery_method: 'SHIPPING' as const, payment_method: 'ONLINE' as const, created_at: '2026-12-02T10:00:00Z',
        lines: [{...baseOrder.lines[0], vinyl_name: 'Abbey Road'}]},
    ]
    const name = (id: number) => (id === 7 ? 'Ana Ruiz' : `#${id}`)
    const ids = (list: Order[]) => list.map((order) => order.id)
    expect(ids(filterOrders(orders, {fulfillment: 'open', payment: 'all', delivery: 'all'}, '', name))).toEqual([3, 1])
    expect(ids(filterOrders(orders, {fulfillment: 'all', payment: 'PAID', delivery: 'all'}, '', name))).toEqual([2])
    expect(ids(filterOrders(orders, {fulfillment: 'all', payment: 'all', delivery: 'SHIPPING'}, '', name))).toEqual([3])
    expect(ids(filterOrders(orders, {fulfillment: 'all', payment: 'all', delivery: 'all'}, 'abbey', name))).toEqual([3])
  })
})

describe('orderErrorMessage', () => {
  it('explica los conflictos de transición del servidor', () => {
    expect(orderErrorMessage({kind: 'http', status: 409, message: 'x An order must be paid before delivery'})).toMatch(/pago antes/)
    expect(orderErrorMessage({kind: 'configuration', message: 'Define VINYLLAB_DESKTOP_ORDERS_API_URL'})).toMatch(/ORDERS_API_URL/)
  })
})
