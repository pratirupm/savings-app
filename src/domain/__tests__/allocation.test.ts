import { describe, expect, it } from 'vitest'
import {
  allocateTargets,
  isSplitValid,
  normalizeSplit,
  percentagesToBps,
} from '../allocation'

const SPLIT = { needs: 4000, wants: 2000, savings: 4000 }

describe('allocation', () => {
  it('allocates exactly for arbitrary income', () => {
    for (const income of [75_000_00, 100_000_00, 99_999_00, 1_23_456_78, 1]) {
      const result = allocateTargets(income, SPLIT)
      expect(result.totalPaise).toBe(income)
      expect(result.needsPaise + result.wantsPaise + result.savingsPaise).toBe(income)
    }
  })

  it('handles 33/33/34 and largest remainder', () => {
    const split = percentagesToBps(33, 33, 34)
    const result = allocateTargets(99_999_00, split)
    expect(result.needsPaise + result.wantsPaise + result.savingsPaise).toBe(99_999_00)
    expect(result.savingsPaise).toBeGreaterThanOrEqual(result.needsPaise)
  })

  it('validates splits and normalizes invalid ones', () => {
    expect(isSplitValid(SPLIT)).toBe(true)
    expect(isSplitValid({ needs: 5000, wants: 2000, savings: 2000 })).toBe(false)
    const normalized = normalizeSplit({ needs: 50, wants: 30, savings: 20 })
    expect(normalized.needs + normalized.wants + normalized.savings).toBe(10000)
  })
})
