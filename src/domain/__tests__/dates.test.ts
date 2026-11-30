import { describe, expect, it } from 'vitest'
import {
  clampDayToMonth,
  dateForMonthDay,
  daysInMonthKey,
  isValidDateString,
  isValidMonthKey,
} from '../dates'

describe('dates', () => {
  it('clamps days to the real month length', () => {
    expect(daysInMonthKey('2024-02')).toBe(29)
    expect(daysInMonthKey('2026-02')).toBe(28)
    expect(clampDayToMonth('2026-04', 31)).toBe(30)
    expect(dateForMonthDay('2024-02', 31)).toBe('2024-02-29')
    expect(dateForMonthDay('2026-04', 31)).toBe('2026-04-30')
  })

  it('rejects invalid dates and months', () => {
    expect(isValidDateString('2026-02-28')).toBe(true)
    expect(isValidDateString('2026-02-30')).toBe(false)
    expect(isValidDateString('2026-13-01')).toBe(false)
    expect(isValidMonthKey('2026-11')).toBe(true)
    expect(isValidMonthKey('2026-13')).toBe(false)
  })
})
