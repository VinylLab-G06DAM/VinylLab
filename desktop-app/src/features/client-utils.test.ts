import {describe, expect, it} from 'vitest'
import type {Client} from '../contracts'
import {
  clientErrorMessage,
  filterAndSortClients,
  initialClientFormValues,
  validateClientForm,
} from './client-utils'

const clients: Client[] = [
  {id: 1, name: 'Zoe', email: 'zoe@example.test', phone: null, avatar: null, is_active: false},
  {id: 2, name: 'Álvaro', email: 'alvaro@example.test', phone: '600 002', avatar: null, is_active: true},
]

describe('client utilities', () => {
  it('busca, filtra y ordena sin mutar el listado original', () => {
    expect(filterAndSortClients(clients, '600', 'active', 'name-asc')).toEqual([clients[1]])
    expect(filterAndSortClients(clients, '', 'all', 'newest').map(({id}) => id)).toEqual([2, 1])
    expect(clients.map(({id}) => id)).toEqual([1, 2])
  })

  it('valida alta y conserva valores editables ante errores', () => {
    const values = initialClientFormValues()
    values.email = 'correo-invalido'
    values.avatar = 'ftp://example.test/avatar.png'
    const errors = validateClientForm(values, 'create')
    expect(errors).toMatchObject({name: expect.any(String), email: expect.any(String), password: expect.any(String), avatar: expect.any(String)})
    expect(values.email).toBe('correo-invalido')
  })

  it('traduce validación, acceso denegado y conflicto a mensajes accionables', () => {
    expect(clientErrorMessage({kind: 'http', status: 400, message: 'Nombre inválido'}, 'create')).toContain('Revisa')
    expect(clientErrorMessage({kind: 'unauthorized', status: 401, message: 'Unauthorized'}, 'list')).toContain('Inicia sesión')
    expect(clientErrorMessage({kind: 'http', status: 409, message: 'Conflict'}, 'update')).toContain('correo')
  })
})
