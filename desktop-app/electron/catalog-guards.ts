import type {ServiceInput, VinylInput} from '../src/contracts'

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

export function isServiceInput(value: unknown): value is ServiceInput {
  if (!isRecord(value) || !hasExactKeys(value, serviceKeys)) return false
  return isNonEmptyText(value.name, 150) &&
    typeof value.description === 'string' &&
    isNonNegativeNumber(value.price) &&
    isIntegerInRange(value.duration_minutes, 1, 1440) &&
    typeof value.is_active === 'boolean'
}
