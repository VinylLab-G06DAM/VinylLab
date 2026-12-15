import type {FulfillmentTarget, PaymentTarget, ReservationFilters, ReservationInput, ServiceInput, VinylInput, VinylUpdateInput} from '../src/contracts'
import {reservationStatuses} from '../src/contracts'

// Structural checks mirroring VinylCreate/ServiceCreate in docs/openapi plus the SQL column limits;
// the API remains the final authority.

type JsonRecord = Record<string, unknown>

const vinylKeys = [
  'name', 'author', 'price', 'stock', 'is_active', 'genre', 'release_year', 'cover_url',
  'description', 'label', 'rental_price', 'rental_days', 'rental_available',
] as const

const serviceKeys = ['name', 'description', 'price', 'duration_minutes', 'is_active'] as const

const FIRST_LP_YEAR = 1948

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasExactKeys(value: JsonRecord, keys: readonly string[]): boolean {
  const actual = Object.keys(value)
  return actual.length === keys.length && keys.every((key) => key in value)
}

const isNonEmptyText = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max

const isOptionalText = (value: unknown, max: number) =>
  value === null || (typeof value === 'string' && value.length <= max)

const isNonNegativeNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

const isIntegerInRange = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max

export function isEntityId(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0
}

export function isVinylInput(value: unknown, currentYear = new Date().getFullYear()): value is VinylInput {
  if (!isRecord(value) || !hasExactKeys(value, vinylKeys)) return false
  return isNonEmptyText(value.name, 200) &&
    isNonEmptyText(value.author, 200) &&
    isNonNegativeNumber(value.price) &&
    isIntegerInRange(value.stock, 0, Number.MAX_SAFE_INTEGER) &&
    typeof value.is_active === 'boolean' &&
    isOptionalText(value.genre, 100) &&
    (value.release_year === null || isIntegerInRange(value.release_year, FIRST_LP_YEAR, currentYear)) &&
    (value.cover_url === null || (typeof value.cover_url === 'string' && /^https?:\/\//.test(value.cover_url))) &&
    isOptionalText(value.description, 2000) &&
    isOptionalText(value.label, 100) &&
    (value.rental_price === null || isNonNegativeNumber(value.rental_price)) &&
    isIntegerInRange(value.rental_days, 1, 30) &&
    typeof value.rental_available === 'boolean'
}

export function isVinylUpdateInput(value: unknown): value is VinylUpdateInput {
  if (!isRecord(value)) return false
  const {expected_stock, ...vinyl} = value
  return (expected_stock === undefined || isIntegerInRange(expected_stock, 0, Number.MAX_SAFE_INTEGER)) && isVinylInput(vinyl)
}

export function isServiceInput(value: unknown): value is ServiceInput {
  if (!isRecord(value) || !hasExactKeys(value, serviceKeys)) return false
  return isNonEmptyText(value.name, 150) &&
    typeof value.description === 'string' &&
    isNonNegativeNumber(value.price) &&
    isIntegerInRange(value.duration_minutes, 1, 1440) &&
    typeof value.is_active === 'boolean'
}

const reservationKeys = ['client_id', 'service_id', 'reservation_date', 'starts_at', 'ends_at', 'status', 'notes'] as const

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
}

const isTime = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)

export function isReservationInput(value: unknown): value is ReservationInput {
  if (!isRecord(value) || !hasExactKeys(value, reservationKeys)) return false
  return isEntityId(value.client_id) &&
    isEntityId(value.service_id) &&
    isIsoDate(value.reservation_date) &&
    isTime(value.starts_at) &&
    isTime(value.ends_at) &&
    typeof value.status === 'string' && (reservationStatuses as readonly string[]).includes(value.status) &&
    (value.notes === null || typeof value.notes === 'string')
}

export function isReservationFilters(value: unknown): value is ReservationFilters | undefined {
  if (value === undefined) return true
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => ['clientId', 'date'].includes(key))) return false
  if ('clientId' in value && !isEntityId(value.clientId)) return false
  if ('date' in value && !isIsoDate(value.date)) return false
  return true
}
export function isFulfillmentTarget(value: unknown): value is FulfillmentTarget {
  return value === 'PREPARING' || value === 'READY' || value === 'DELIVERED'
}

export function isPaymentTarget(value: unknown): value is PaymentTarget {
  return value === 'PAID' || value === 'REFUNDED'
}
