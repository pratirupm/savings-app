import type { SplitBps } from './types'

export type AllocatedTargets = {
  needsPaise: number
  wantsPaise: number
  savingsPaise: number
  totalPaise: number
}

const ORDER = ['needs', 'wants', 'savings'] as const

export function splitTotal(split: SplitBps): number {
  return split.needs + split.wants + split.savings
}

export function isSplitValid(split: SplitBps): boolean {
  return (
    Number.isInteger(split.needs) &&
    Number.isInteger(split.wants) &&
    Number.isInteger(split.savings) &&
    split.needs >= 0 &&
    split.wants >= 0 &&
    split.savings >= 0 &&
    splitTotal(split) === 10000
  )
}

export function percentagesToBps(needs: number, wants: number, savings: number): SplitBps {
  return {
    needs: Math.round(needs * 100),
    wants: Math.round(wants * 100),
    savings: Math.round(savings * 100),
  }
}

export function bpsToPercentages(split: SplitBps): { needs: number; wants: number; savings: number } {
  return {
    needs: split.needs / 100,
    wants: split.wants / 100,
    savings: split.savings / 100,
  }
}

export function normalizeSplit(split: SplitBps): SplitBps {
  if (isSplitValid(split)) return split
  const safe = {
    needs: Math.max(0, Math.trunc(split.needs) || 0),
    wants: Math.max(0, Math.trunc(split.wants) || 0),
    savings: Math.max(0, Math.trunc(split.savings) || 0),
  }
  const total = safe.needs + safe.wants + safe.savings
  if (total === 0) return { needs: 4000, wants: 2000, savings: 4000 }
  const scaled = {
    needs: Math.round((safe.needs / total) * 10000),
    wants: Math.round((safe.wants / total) * 10000),
    savings: Math.round((safe.savings / total) * 10000),
  }
  const diff = 10000 - splitTotal(scaled)
  scaled.savings += diff
  return scaled
}

/**
 * Exact integer allocation using largest remainder.
 * Ties resolve needs → wants → savings.
 */
export function allocateTargets(
  incomePaise: number,
  split: SplitBps,
): AllocatedTargets {
  const safeIncome = Math.max(0, Math.trunc(incomePaise))
  const safeSplit = isSplitValid(split) ? split : normalizeSplit(split)
  const totalBps = 10000

  const raw = {
    needs: (safeIncome * safeSplit.needs) / totalBps,
    wants: (safeIncome * safeSplit.wants) / totalBps,
    savings: (safeIncome * safeSplit.savings) / totalBps,
  }

  const base = {
    needs: Math.floor(raw.needs),
    wants: Math.floor(raw.wants),
    savings: Math.floor(raw.savings),
  }

  let remaining = safeIncome - base.needs - base.wants - base.savings
  const ranked = ORDER.map((key) => ({
    key,
    remainder: raw[key] - base[key],
  })).sort((left, right) => {
    if (right.remainder !== left.remainder) return right.remainder - left.remainder
    return ORDER.indexOf(left.key) - ORDER.indexOf(right.key)
  })

  let index = 0
  while (remaining > 0 && ranked.length > 0) {
    base[ranked[index % ranked.length].key] += 1
    remaining -= 1
    index += 1
  }

  return {
    needsPaise: base.needs,
    wantsPaise: base.wants,
    savingsPaise: base.savings,
    totalPaise: base.needs + base.wants + base.savings,
  }
}
