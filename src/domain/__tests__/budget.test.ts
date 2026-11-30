import { describe, expect, it } from 'vitest'
import { createInitialData } from '../seed'
import { buildMonthSummary } from '../budget'
import { currentMonthKey, dateForMonthDay, todayISO } from '../dates'
import { goalProgressFor } from '../goals'
import { createScheduledEntry, getScheduledItems } from '../schedule'
import type { AppData, Entry, Goal, RecurringRule } from '../types'

const SPLIT = { needs: 4000, wants: 2000, savings: 4000 }
const INCOME = 7_500_000

function baseData(): AppData {
  const data = createInitialData(INCOME, SPLIT)
  return data
}

function addEntry(data: AppData, entry: Partial<Entry> & Pick<Entry, 'type' | 'amountPaise' | 'categoryId'>): AppData {
  const now = new Date().toISOString()
  const full: Entry = {
    id: `ent_${Math.random().toString(36).slice(2)}`,
    date: todayISO(),
    createdAt: now,
    updatedAt: now,
    ...entry,
  } as Entry
  data.entries.push(full)
  return data
}

function addIncome(data: AppData, amount = INCOME): AppData {
  return addEntry(data, { type: 'income', amountPaise: amount, categoryId: 'cat_income_salary' })
}

describe('month summary', () => {
  it('reserves savings and schedules before showing safe-to-spend', () => {
    let data = baseData()
    data = addIncome(data)
    const summary = buildMonthSummary(data, currentMonthKey())
    expect(summary.targets.savingsPaise).toBe(3_000_000)
    expect(summary.savingsDuePaise).toBe(3_000_000)
    expect(summary.safeToSpendPaise).toBe(4_500_000)
    expect(summary.paydayCtaPaise).toBe(3_000_000)
    expect(summary.annualProjectionPaise).toBe(36_000_000)
  })

  it('clamps refunds and never creates budget headroom', () => {
    let data = baseData()
    data = addIncome(data)
    data = addEntry(data, { type: 'expense', amountPaise: 1_000_000, categoryId: 'cat_needs_rent' })
    data = addEntry(data, { type: 'refund', amountPaise: 1_500_000, categoryId: 'cat_needs_rent' })
    const summary = buildMonthSummary(data, currentMonthKey())
    expect(summary.needs.spentPaise).toBe(0)
    expect(summary.needs.refundCreditPaise).toBe(500_000)
    expect(summary.safeToSpendPaise).toBe(4_500_000)
  })

  it('reserves unposted scheduled expenses', () => {
    let data = baseData()
    data = addIncome(data)
    const now = new Date().toISOString()
    const rule: RecurringRule = {
      id: 'rul_rent',
      label: 'Rent',
      type: 'expense',
      amountPaise: 1_000_000,
      categoryId: 'cat_needs_rent',
      dayOfMonth: 28,
      startMonth: currentMonthKey(),
      active: true,
      skippedMonths: [],
      createdAt: now,
      updatedAt: now,
    }
    data.recurringRules.push(rule)
    const summary = buildMonthSummary(data, currentMonthKey())
    expect(summary.scheduledExpenseDuePaise).toBe(1_000_000)
    expect(summary.safeToSpendPaise).toBe(3_500_000)
  })

  it('hides green daily guidance without income', () => {
    const data = baseData()
    const summary = buildMonthSummary(data, currentMonthKey())
    expect(summary.hasIncome).toBe(false)
    expect(summary.safeToSpendPaise).toBe(0)
    expect(summary.dailySafePaise).toBeNull()
    expect(summary.savingsProgress).toBe(0)
  })

  it('keeps zero savings targets as an em dash state', () => {
    const data = createInitialData(INCOME, { needs: 6000, wants: 4000, savings: 0 })
    const summary = buildMonthSummary(data, currentMonthKey())
    expect(summary.targets.savingsPaise).toBe(0)
    expect(summary.savingsProgress).toBeNull()
    expect(summary.paydayCtaPaise).toBe(0)
  })
})

describe('goals', () => {
  it('includes an opening balance without counting it as this month savings', () => {
    const data = baseData()
    const now = new Date().toISOString()
    const goal: Goal = {
      id: 'gol_test',
      name: 'Emergency fund',
      targetPaise: 20_000_000,
      targetMonth: null,
      openingPaise: 10_000_000,
      archived: false,
      createdAt: now,
      updatedAt: now,
    }
    data.goals.push(goal)
    addEntry(data, { type: 'saving', amountPaise: 500_000, categoryId: 'cat_savings_emergency', goalId: goal.id })
    const progress = goalProgressFor(goal, data)
    expect(progress.progressPaise).toBe(10_500_000)
    expect(progress.taggedPaise).toBe(500_000)
    expect(buildMonthSummary(data, currentMonthKey()).savingsTotalPaise).toBe(500_000)
  })

  it('handles overdue and overfunded states', () => {
    const data = baseData()
    const now = new Date().toISOString()
    const goal: Goal = {
      id: 'gol_test',
      name: 'Laptop',
      targetPaise: 100_000,
      targetMonth: '2020-01',
      openingPaise: 120_000,
      archived: false,
      createdAt: now,
      updatedAt: now,
    }
    data.goals.push(goal)
    const progress = goalProgressFor(goal, data)
    expect(progress.status).toBe('overfunded')
    expect(progress.requiredMonthlyPaise).toBe(0)
  })

  it('clamps goal progress at zero after a larger correction', () => {
    const data = baseData()
    const now = new Date().toISOString()
    const goal: Goal = {
      id: 'gol_negative',
      name: 'Small goal',
      targetPaise: 1_000_000,
      targetMonth: null,
      openingPaise: 0,
      archived: false,
      createdAt: now,
      updatedAt: now,
    }
    data.goals.push(goal)
    addEntry(data, { type: 'saving', amountPaise: 20_000, categoryId: 'cat_savings_emergency', goalId: goal.id })
    addEntry(data, { type: 'saving_adjustment', amountPaise: 50_000, categoryId: 'cat_savings_emergency', goalId: goal.id })
    const progress = goalProgressFor(goal, data)
    expect(progress.progressPaise).toBe(0)
    expect(progress.percent).toBe(0)
    expect(progress.remainingPaise).toBe(1_000_000)
  })
})

describe('scheduled entries', () => {
  it('clamps day 31 and posts with the due date, not today', () => {
    const data = baseData()
    addIncome(data)
    const now = new Date().toISOString()
    const rule: RecurringRule = {
      id: 'rul_rent',
      label: 'Rent',
      type: 'expense',
      amountPaise: 1_000_000,
      categoryId: 'cat_needs_rent',
      dayOfMonth: 31,
      startMonth: currentMonthKey(),
      active: true,
      skippedMonths: [],
      createdAt: now,
      updatedAt: now,
    }
    data.recurringRules.push(rule)
    const items = getScheduledItems(data, currentMonthKey())
    expect(items).toHaveLength(1)
    expect(items[0].dueDate).toBe(dateForMonthDay(currentMonthKey(), 31))
    expect(items[0].dueDate.endsWith('-30') || items[0].dueDate.endsWith('-31')).toBe(true)
    if (items[0].status === 'postable') {
      const entry = createScheduledEntry(data, items[0])
      expect(entry.date).toBe(items[0].dueDate)
      expect(entry.recurring?.occurrenceMonth).toBe(currentMonthKey())
    }
  })
})
