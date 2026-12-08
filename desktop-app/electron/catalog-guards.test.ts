import {describe, expect, it} from 'vitest'
import {isFulfillmentTarget, isPaymentTarget, isReservationFilters, isReservationInput, isServiceInput, isVinylInput} from './catalog-guards'

const vinyl = {
  name: 'Disco', author: 'Grupo', price: 10, stock: 0, is_active: true, genre: null,
  release_year: 1990, cover_url: 'https://example.test/c.jpg', description: null, label: null,
  rental_price: null, rental_days: 7, rental_available: true,
}

const service = {name: 'Limpieza', description: '', price: 5, duration_minutes: 30, is_active: true}

describe('catalog IPC guards', () => {
  it('acepta solo el DTO VinylCreate completo y válido', () => {
    expect(isVinylInput(vinyl, 2026)).toBe(true)
    expect(isVinylInput({...vinyl, id: 3}, 2026)).toBe(false)
    expect(isVinylInput({...vinyl, stock: -1}, 2026)).toBe(false)
    expect(isVinylInput({...vinyl, stock: 1.5}, 2026)).toBe(false)
    expect(isVinylInput({...vinyl, release_year: 2027}, 2026)).toBe(false)
    expect(isVinylInput({...vinyl, cover_url: 'javascript:alert(1)'}, 2026)).toBe(false)
    expect(isVinylInput({...vinyl, rental_days: 0}, 2026)).toBe(false)
  })

  it('acepta solo el DTO ServiceCreate completo y válido', () => {
    expect(isServiceInput(service)).toBe(true)
    expect(isServiceInput({...service, duration_minutes: 1441})).toBe(false)
    expect(isServiceInput({...service, description: null})).toBe(false)
    const withoutStatus: Record<string, unknown> = {...service}
    delete withoutStatus.is_active
    expect(isServiceInput(withoutStatus)).toBe(false)
  })

  it('acepta solo reservas con fechas, horas y estados del contrato', () => {
    const reservation = {
      client_id: 1, service_id: 2, reservation_date: '2026-12-10', starts_at: '10:00:00',
      ends_at: '11:00:00', status: 'PENDING', notes: null,
    }
    expect(isReservationInput(reservation)).toBe(true)
    expect(isReservationInput({...reservation, status: 'pending'})).toBe(false)
    expect(isReservationInput({...reservation, reservation_date: '2026-02-30'})).toBe(false)
    expect(isReservationInput({...reservation, starts_at: '25:00'})).toBe(false)
    expect(isReservationInput({...reservation, id: 4})).toBe(false)
    expect(isReservationFilters({date: '2026-12-10', clientId: 3})).toBe(true)
    expect(isReservationFilters({date: '10/12/2026'})).toBe(false)
  })

  it('solo acepta los destinos de preparación y pago publicados', () => {
    expect(['PREPARING', 'READY', 'DELIVERED'].every(isFulfillmentTarget)).toBe(true)
    expect(isFulfillmentTarget('CANCELLED')).toBe(false)
    expect(isPaymentTarget('PAID') && isPaymentTarget('REFUNDED')).toBe(true)
    expect(isPaymentTarget('REFUND_PENDING')).toBe(false)
  })
})
