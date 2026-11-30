import { MAX_PAISE } from './dates'

const INR_WHOLE = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

export function formatINR(paise: number, options?: { whole?: boolean; signed?: boolean }): string {
  const rupees = paise / 100
  const formatter =
    options?.whole
      ? INR_WHOLE
      : new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: 'INR',
          minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
          maximumFractionDigits: 2,
        })
  const formatted = formatter.format(Math.abs(rupees))
  if (options?.signed && paise !== 0) {
    return `${paise > 0 ? '+' : '−'}${formatted}`
  }
  return paise < 0 ? `−${formatted}` : formatted
}

export function formatINRWhole(paise: number): string {
  return formatINR(paise, { whole: true })
}

export function formatPercent(value: number | null, digits = 0): string {
  if (value === null || Number.isNaN(value)) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100)
}

export function paiseToRupees(paise: number): number {
  return paise / 100
}

/**
 * Accepts "1,00,000", "100000.50", "₹ 2 50 000", ".5".
 * Returns null for invalid, negative, or too-large amounts.
 */
export function parseRupeeInput(input: string): number | null {
  const cleaned = input
    .replace(/[₹,\s]/g, '')
    .replace(/^\+/, '')
    .trim()

  if (!cleaned) return null
  if (cleaned.startsWith('-')) return null
  if (!/^\d*(\.\d{0,2})?$/.test(cleaned)) return null
  if (cleaned === '.' || cleaned === '') return null

  const [wholePart = '0', fractionPart = ''] = cleaned.split('.')
  const whole = wholePart === '' ? 0 : Number(wholePart)
  const fraction = Number((fractionPart + '00').slice(0, 2))
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(fraction)) return null

  const paise = whole * 100 + fraction
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > MAX_PAISE) return null
  return paise
}

export function parseMaybeRupeeInput(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return 0
  if (trimmed === '0' || /^0+(\.0{0,2})?$/.test(trimmed)) return 0
  return parseRupeeInput(trimmed)
}

export function paiseToInputValue(paise: number): string {
  if (!paise) return ''
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100)
}

export function splitInputValue(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10)
}
