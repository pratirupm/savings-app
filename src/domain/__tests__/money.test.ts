import { describe, expect, it } from 'vitest'
import { formatINR, formatPercent, parseRupeeInput, paiseToInputValue } from '../money'

describe('money', () => {
  it('parses Indian grouping, decimals, and whitespace', () => {
    expect(parseRupeeInput('1,00,000')).toBe(10_000_000)
    expect(parseRupeeInput('₹ 75,000.50')).toBe(7_500_050)
    expect(parseRupeeInput('100000.5')).toBe(10_000_050)
    expect(parseRupeeInput('.5')).toBe(50)
  })

  it('rejects invalid amounts', () => {
    expect(parseRupeeInput('')).toBeNull()
    expect(parseRupeeInput('-100')).toBeNull()
    expect(parseRupeeInput('10.999')).toBeNull()
    expect(parseRupeeInput('abc')).toBeNull()
    expect(parseRupeeInput('0')).toBeNull()
  })

  it('formats INR without losing precision', () => {
    expect(formatINR(10_000_000, { whole: true })).toBe('₹1,00,000')
    expect(formatINR(7_500_050)).toContain('75,000.50')
    expect(formatINR(-500_00)).toContain('−₹500')
    expect(paiseToInputValue(7_500_050)).toBe('75,000.50')
    expect(formatPercent(0.4)).toBe('40%')
    expect(formatPercent(null)).toBe('—')
  })
})
