import type {ApiError, Client, ClientCreateInput, ClientUpdateInput} from '../contracts'

export type ClientFilter = 'all' | 'active' | 'inactive'
export type ClientSort = 'name-asc' | 'name-desc' | 'newest'
export type ClientFormMode = 'create' | 'edit'

export type ClientFormValues = {
  name: string
  email: string
  password: string
  phone: string
  avatar: string
  isActive: boolean
}

export type ClientFormErrors = Partial<Record<keyof ClientFormValues, string>>

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function filterAndSortClients(
  clients: Client[],
  query: string,
  filter: ClientFilter,
  sort: ClientSort,
): Client[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('es')
  return clients
    .filter((client) => {
      if (filter === 'active' && !client.is_active) return false
      if (filter === 'inactive' && client.is_active) return false
      if (!normalizedQuery) return true
      return [client.name, client.email, client.phone ?? '', String(client.id)]
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(normalizedQuery)
    })
    .sort((left, right) => {
      if (sort === 'newest') return right.id - left.id
      const comparison = left.name.localeCompare(right.name, 'es', {sensitivity: 'base'})
      return sort === 'name-desc' ? -comparison : comparison
    })
}

export function initialClientFormValues(client?: Client): ClientFormValues {
  return {
    name: client?.name ?? '',
    email: client?.email ?? '',
    password: '',
    phone: client?.phone ?? '',
    avatar: client?.avatar ?? '',
    isActive: client?.is_active ?? true,
  }
}

export function validateClientForm(values: ClientFormValues, mode: ClientFormMode): ClientFormErrors {
  const errors: ClientFormErrors = {}
  if (!values.name.trim()) errors.name = 'Introduce el nombre del cliente.'
  if (!values.email.trim()) {
    errors.email = 'Introduce el correo electrónico.'
  } else if (!emailPattern.test(values.email.trim())) {
    errors.email = 'Introduce un correo con un formato válido.'
  }
  if (mode === 'create' && values.password.length < 4) {
    errors.password = 'La contraseña debe tener al menos 4 caracteres.'
  }
  if (values.avatar.trim()) {
    try {
      const url = new URL(values.avatar.trim())
      if (!['http:', 'https:'].includes(url.protocol)) errors.avatar = 'Usa una URL HTTP o HTTPS.'
    } catch {
      errors.avatar = 'Introduce una URL de imagen válida.'
    }
  }
  return errors
}

export function toClientCreateInput(values: ClientFormValues): ClientCreateInput {
  return {
    name: values.name.trim(),
    email: values.email.trim().toLocaleLowerCase('es'),
    password: values.password,
    phone: values.phone.trim() || null,
    avatar: values.avatar.trim() || null,
    is_active: values.isActive,
  }
}

export function toClientUpdateInput(values: ClientFormValues): ClientUpdateInput {
  return {
    name: values.name.trim(),
    email: values.email.trim().toLocaleLowerCase('es'),
    phone: values.phone.trim() || null,
    avatar: values.avatar.trim() || null,
    is_active: values.isActive,
  }
}

export function clientErrorMessage(error: ApiError, operation: 'list' | 'detail' | 'create' | 'update' | 'delete' | 'relations'): string {
  if (error.kind === 'network') {
    return 'No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo sin perder los datos introducidos.'
  }
  if (error.kind === 'invalid-response') {
    return 'La API devolvió datos incompatibles con el contrato. Actualiza la vista o inténtalo de nuevo.'
  }
  if (error.kind === 'configuration') return error.message
  if (error.status === 401 || error.kind === 'unauthorized') {
    return 'La sesión administrativa ya no es válida. Inicia sesión de nuevo para continuar.'
  }
  if (error.status === 400 || error.status === 422) {
    return `Revisa los campos enviados. ${error.message}`
  }
  if (error.status === 404) {
    return operation === 'delete'
      ? 'El cliente ya no existe. Actualiza el listado para continuar.'
      : 'El cliente ya no existe o fue modificado por otra sesión. Actualiza el listado.'
  }
  if (error.status === 409) {
    return operation === 'delete'
      ? 'No se puede eliminar el cliente porque sus datos o relaciones han cambiado. Actualiza la ficha y vuelve a intentarlo.'
      : 'El correo ya está registrado o los datos han cambiado. Revisa la información y vuelve a intentarlo.'
  }
  return error.message
}
