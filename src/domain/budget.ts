import type {
  AppData,
  BucketTotals,
  Category,
  CategoryKind,
  Entry,
  MonthPlan,
  MonthSummary,
  MonthTargets,
  SplitBps,
} from './types'
import { allocateTargets } from './allocation'
import {
  daysLeftInMonth,
  isCurrentMonth,
  isFutureMonth,
  isPastMonth,
  todayISO,
} from './dates'
import { getCurrentMonthScheduledExpenseDue } from './schedule'

export type PlanLookup = {
  plan: MonthPlan | null
  derived: boolean
}

export function planForMonth(data: AppData, month: string): PlanLookup {
  const stored = data.plans[month]
  if (stored) return { plan: stored, derived: false }
  const defaults = data.settings.defaultPlan
  if (!defaults) return { plan: null, derived: false }
  return {
    plan: {
      month,
      expectedIncomePaise: defaults.expectedIncomePaise,
      splitBps: defaults.splitBps,
      createdAt: '',
      updatedAt: '',
    },
    derived: true,
  }
}

export function planIsFrozen(data: AppData, month: string): boolean {
  return Boolean(data.plans[month])
}

export function monthHasEntries(data: AppData, month: string): boolean {
  return data.entries.some((entry) => entry.date.slice(0, 7) === month)
}

export function freezeMonthPlan(data: AppData, month: string, now: string): AppData {
  if (data.plans[month]) return data
  const lookup = planForMonth(data, month)
  if (!lookup.plan) return data
  return {
    ...data,
    plans: {
      ...data.plans,
      [month]: {
        ...lookup.plan,
        createdAt: now,
        updatedAt: now,
      },
    },
  }
}

export function categoryFor(data: AppData, entry: Entry): Category | undefined {
  return data.categories.find((category) => category.id === entry.categoryId)
}

export function entriesForMonth(data: AppData, month: string): Entry[] {
  return data.entries
    .filter((entry) => entry.date.slice(0, 7) === month)
    .sort((left, right) => {
      if (left.date !== right.date) return right.date.localeCompare(left.date)
      return right.createdAt.localeCompare(left.createdAt)
    })
}

export function monthEntriesTotal(data: AppData, month: string): number {
  return data.entries.filter((entry) => entry.date.slice(0, 7) === month).length
}

type BucketAccumulator = {
  spent: number
  credit: number
}

const emptyBucket = (): BucketAccumulator => ({ spent: 0, credit: 0 })

function bucketKind(category: Category | undefined): CategoryKind | null {
  return category?.kind ?? null
}

function bucketForKind(
  kind: CategoryKind | null,
  buckets: Record<'needs' | 'wants', BucketAccumulator>,
): BucketAccumulator | null {
  if (kind === 'needs') return buckets.needs
  if (kind === 'wants') return buckets.wants
  return null
}

export function buildMonthSummary(
  data: AppData,
  month: string,
  today = todayISO(),
): MonthSummary {
  const lookup = planForMonth(data, month)
  const plan = lookup.plan
  const split: SplitBps = plan?.splitBps ?? { needs: 0, wants: 0, savings: 0 }
  const targets = plan
    ? allocateTargets(plan.expectedIncomePaise, split)
    : { needsPaise: 0, wantsPaise: 0, savingsPaise: 0, totalPaise: 0 }

  const entries = entriesForMonth(data, month)
  const categories = new Map(data.categories.map((category) => [category.id, category]))
  const buckets: Record<'needs' | 'wants', BucketAccumulator> = {
    needs: emptyBucket(),
    wants: emptyBucket(),
  }

  let incomePaise = 0
  let expenseGrossPaise = 0
  let refundGrossPaise = 0
  let savingsTotalPaise = 0

  const netByCategory = new Map<string, number>()

  for (const entry of entries) {
    const category = categories.get(entry.categoryId)
    const kind = bucketKind(category)

    if (entry.type === 'income') {
      incomePaise += entry.amountPaise
      continue
    }
    if (entry.type === 'saving') {
      savingsTotalPaise += entry.amountPaise
      continue
    }
    if (entry.type === 'saving_adjustment') {
      savingsTotalPaise -= entry.amountPaise
      continue
    }
    if (entry.type === 'expense') {
      expenseGrossPaise += entry.amountPaise
      netByCategory.set(
        entry.categoryId,
        (netByCategory.get(entry.categoryId) ?? 0) + entry.amountPaise,
      )
    } else if (entry.type === 'refund') {
      refundGrossPaise += entry.amountPaise
      netByCategory.set(
        entry.categoryId,
        (netByCategory.get(entry.categoryId) ?? 0) - entry.amountPaise,
      )
    }

    if (kind === 'needs' || kind === 'wants') {
      const bucket = bucketForKind(kind, buckets)
      if (bucket) {
        const net = netByCategory.get(entry.categoryId) ?? 0
        // spent/credit are recomputed below from the net map
        bucket.spent = net
      }
    }
  }

  // Recompute category buckets from net values so a refund never creates headroom.
  buckets.needs = emptyBucket()
  buckets.wants = emptyBucket()
  let refundCreditPaise = 0
  for (const [categoryId, net] of netByCategory) {
    const category = categories.get(categoryId)
    if (category?.kind !== 'needs' && category?.kind !== 'wants') continue
    const bucket = buckets[category.kind]
    bucket.spent += Math.max(0, net)
    bucket.credit += Math.max(0, -net)
    refundCreditPaise += Math.max(0, -net)
  }

  const needsSpent = buckets.needs.spent
  const wantsSpent = buckets.wants.spent
  const budgetHeadroomPaise =
    targets.needsPaise + targets.wantsPaise - needsSpent - wantsSpent

  const savingsTarget = targets.savingsPaise
  const savingsDuePaise = Math.max(0, savingsTarget - savingsTotalPaise)

  const current = isCurrentMonth(month)
  const past = isPastMonth(month)
  const future = isFutureMonth(month)
  const scheduledExpenseDuePaise = current
    ? getCurrentMonthScheduledExpenseDue(data, month, today)
    : 0

  const cashPaise =
    incomePaise - expenseGrossPaise + refundGrossPaise - savingsTotalPaise

  const rawSafe =
    incomePaise > 0
      ? Math.max(
          0,
          Math.min(
            budgetHeadroomPaise,
            cashPaise - savingsDuePaise - scheduledExpenseDuePaise,
          ),
        )
      : 0

  const safeToSpendPaise = future ? 0 : rawSafe
  const days = current ? daysLeftInMonth(month, today) : 0
  const dailySafePaise =
    current && incomePaise > 0 && safeToSpendPaise > 0 && days > 0
      ? Math.floor(safeToSpendPaise / days)
      : null

  const paydayCtaPaise =
    current && incomePaise > 0 && savingsDuePaise > 0 && cashPaise > 0
      ? Math.min(savingsDuePaise, cashPaise)
      : 0

  const needs: BucketTotals = {
    targetPaise: targets.needsPaise,
    spentPaise: needsSpent,
    remainingPaise: targets.needsPaise - needsSpent,
    overspendPaise: Math.max(0, needsSpent - targets.needsPaise),
    refundCreditPaise: buckets.needs.credit,
  }

  const wants: BucketTotals = {
    targetPaise: targets.wantsPaise,
    spentPaise: wantsSpent,
    remainingPaise: targets.wantsPaise - wantsSpent,
    overspendPaise: Math.max(0, wantsSpent - targets.wantsPaise),
    refundCreditPaise: buckets.wants.credit,
  }

  const savings: BucketTotals = {
    targetPaise: savingsTarget,
    spentPaise: savingsTotalPaise,
    remainingPaise: Math.max(0, savingsTarget - savingsTotalPaise),
    overspendPaise: 0,
    refundCreditPaise: 0,
  }

  const targetsWithSplit: MonthTargets = {
    needsPaise: targets.needsPaise,
    wantsPaise: targets.wantsPaise,
    savingsPaise: targets.savingsPaise,
    totalPaise: targets.totalPaise,
    splitBps: split,
  }

  return {
    month,
    plan,
    planIsDerived: lookup.derived,
    targets: targetsWithSplit,
    incomePaise,
    expenseGrossPaise,
    refundGrossPaise,
    refundCreditPaise,
    needs,
    wants,
    savings,
    savingsTotalPaise,
    savingsDuePaise,
    savingsRate: incomePaise > 0 ? savingsTotalPaise / incomePaise : null,
    savingsProgress: savingsTarget > 0 ? savingsTotalPaise / savingsTarget : null,
    cashPaise,
    budgetHeadroomPaise,
    scheduledExpenseDuePaise,
    safeToSpendPaise,
    dailySafePaise,
    daysLeftInMonth: current ? days : 0,
    paydayCtaPaise,
    isCurrentMonth: current,
    isPastMonth: past,
    isFutureMonth: future,
    hasIncome: incomePaise > 0,
    annualProjectionPaise: savingsTarget * 12,
    fiveYearProjectionPaise: savingsTarget * 60,
  }
}

export function monthSummary(data: AppData, month: string): MonthSummary {
  return buildMonthSummary(data, month)
}
