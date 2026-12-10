import {describe, expect, it} from 'vitest'
import type {Service, Vinyl} from '../contracts'
import {
  catalogErrorMessage,
  filterAndSortServices,
  filterAndSortVinyls,
  initialVinylFormValues,
  toVinylInput,
  validateServiceForm,
  validateVinylForm,
  vinylToInput,
} from './catalog-utils'

const baseVinyl: Vinyl = {
  id: 1, name: 'Kind of Blue', author: 'Miles Davis', price: 25, stock: 3, is_active: true,
  genre: 'Jazz', release_year: 1959, cover_url: null, description: null, label: 'Columbia',
  rental_price: null, rental_days: 7, rental_available: true,
}

const vinyls: Vinyl[] = [
  baseVinyl,
  {...baseVinyl, id: 2, name: 'Abbey Road', author: 'The Beatles', genre: 'Rock', stock: 0, price: 30},
  {...baseVinyl, id: 3, name: 'Blue Train', author: 'John Coltrane', stock: 1, is_active: false, price: 20},
]

describe('filterAndSortVinyls', () => {
  it('combina búsqueda, estado, stock y género sin alterar los datos', () => {
    expect(filterAndSortVinyls(vinyls, 'blue', 'all', 'all', '', 'name-asc').map((v) => v.id)).toEqual([3, 1])
    expect(filterAndSortVinyls(vinyls, '', 'active', 'all', '', 'name-asc').map((v) => v.id)).toEqual([2, 1])
    expect(filterAndSortVinyls(vinyls, '', 'all', 'out-of-stock', '', 'name-asc').map((v) => v.id)).toEqual([2])
    expect(filterAndSortVinyls(vinyls, '', 'all', 'in-stock', 'Jazz', 'price-desc').map((v) => v.id)).toEqual([1, 3])
  })
})

describe('validateVinylForm', () => {
  const valid = {...initialVinylFormValues(), name: 'Disco', author: 'Grupo', price: '12,50'}

  it('aplica las reglas del contrato de stock, año, portada y alquiler', () => {
    expect(validateVinylForm(valid, 2026)).toEqual({})
    const errors = validateVinylForm({
      ...valid, stock: '-1', releaseYear: '1947', coverUrl: 'ftp://x', rentalDays: '31', price: 'abc',
    }, 2026)
    expect(Object.keys(errors).sort()).toEqual(['coverUrl', 'price', 'releaseYear', 'rentalDays', 'stock'])
    expect(validateVinylForm({...valid, stock: '1.5'}, 2026).stock).toBeDefined()
    expect(validateVinylForm({...valid, releaseYear: '2027'}, 2026).releaseYear).toContain('2026')
  })

  it('convierte el formulario al DTO VinylCreate completo', () => {
    expect(toVinylInput({...valid, genre: '  ', rentalPrice: '3,5'})).toEqual({
      name: 'Disco', author: 'Grupo', price: 12.5, stock: 0, is_active: true, genre: null,
      release_year: null, cover_url: null, description: null, label: null, rental_price: 3.5,
      rental_days: 7, rental_available: true,
    })
  })

  it('conserva todos los campos al cambiar solo el estado activo', () => {
    const expected: Record<string, unknown> = {...baseVinyl, is_active: false}
    delete expected.id
    expect(vinylToInput(baseVinyl, {is_active: false})).toEqual(expected)
  })
})

describe('servicios', () => {
  const services: Service[] = [
    {id: 1, name: 'Limpieza', description: 'Lavado de discos', price: 10, duration_minutes: 30, is_active: true},
    {id: 2, name: 'Audición', description: '', price: 0, duration_minutes: 60, is_active: false},
  ]

  it('filtra por estado y ordena por duración', () => {
    expect(filterAndSortServices(services, '', 'inactive', 'name-asc').map((s) => s.id)).toEqual([2])
    expect(filterAndSortServices(services, 'lavado', 'all', 'name-asc').map((s) => s.id)).toEqual([1])
    expect(filterAndSortServices(services, '', 'all', 'duration-asc').map((s) => s.id)).toEqual([1, 2])
  })

  it('exige una duración entera entre 1 y 1440 minutos', () => {
    const valid = {name: 'Servicio', description: '', price: '0', durationMinutes: '45', isActive: true}
    expect(validateServiceForm(valid)).toEqual({})
    expect(validateServiceForm({...valid, durationMinutes: '0'}).durationMinutes).toBeDefined()
    expect(validateServiceForm({...valid, durationMinutes: '1441'}).durationMinutes).toBeDefined()
    expect(validateServiceForm({...valid, name: ' '}).name).toBeDefined()
  })
})

describe('catalogErrorMessage', () => {
  it('explica que se debe desactivar cuando la eliminación devuelve 409', () => {
    const conflict = {kind: 'http' as const, status: 409, message: 'Conflict'}
    expect(catalogErrorMessage(conflict, 'service', 'delete')).toMatch(/reservas.*Desactívalo/)
    expect(catalogErrorMessage(conflict, 'vinyl', 'delete')).toMatch(/Desactívalo/)
    expect(catalogErrorMessage({kind: 'network', message: 'offline'}, 'vinyl', 'create')).toMatch(/se conservan/)
  })
})
