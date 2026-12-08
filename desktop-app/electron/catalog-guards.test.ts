import {describe, expect, it} from 'vitest'
import {isServiceInput, isVinylInput} from './catalog-guards'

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
})
