import { describe, expect, it } from 'vitest'
import { createInitialData } from '../seed'
import { buildMonthSummary, freezeMonthPlan, planForMonth } from '../budget'
import { currentMonthKey, todayISO } from '../dates'
import { getScheduledItems } from '../schedule'
import type { RecurringRule } from '../types'

const SPLIT = { needs: 4000, wants: 2000, savings: 4000 }

function rentRule(overrides: Partial<RecurringRule> = {}): RecurringRule {
  const now = new Date().toISOString()
  return {
    id: 'rul_rent',
    label: 'Rent',
    type: 'expense',
    amountPaise: 1_000_000,
    categoryId: 'cat_needs_rent',
    dayOfMonth: 1,
    startMonth: currentMonthKey(),
    active: true,
    skippedMonths: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('plan lifecycle and scheduled state', () => {
  it('derives new months and freezes them on demand', () => {
    const data = createInitialData(7_500_000, SPLIT)
    const next = '2099-01'
    const derived = planForMonth(data, next)
    expect(derived.derived).toBe(true)
    expect(derived.plan?.expectedIncomePaise).toBe(7_500_000)
    expect(data.plans[next]).toBeUndefined()
    const frozen = freezeMonthPlan(data, next, new Date().toISOString())
    expect(frozen.plans[next]).toBeDefined()
    expect(planForMonth(frozen, next).derived).toBe(false)
  })

  it('marks skipped items and excludes them from safe-to-spend', () => {
    const data = createInitialData(7_500_000, SPLIT)
    const month = currentMonthKey()
    const rule = rentRule({ skippedMonths: [month] })
    data.recurringRules.push(rule)
    const items = getScheduledItems(data, month)
    expect(items[0].status).toBe('skipped')
    const summary = buildMonthSummary(data, month, todayISO())
    expect(summary.scheduledExpenseDuePaise).toBe(0)
  })

  it('does not count a future month as spendable', () => {
    const data = createInitialData(7_500_000, SPLIT)
    data.recurringRules.push(rentRule())
    const future = '2099-01'
    const items = getScheduledItems(data, future)
    expect(items[0].status).toBe('preview')
  })
})
