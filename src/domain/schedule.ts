import type {
  AppData,
  Entry,
  RecurringRule,
  ScheduledItem,
  ScheduledStatus,
} from './types'
import {
  addMonthsToKey,
  dateForMonthDay,
  isFutureMonth,
  isPastMonth,
  todayISO,
} from './dates'

export function ruleAppliesToMonth(rule: RecurringRule, month: string): boolean {
  if (month < rule.startMonth) return false
  if (rule.endMonth && month > rule.endMonth) return false
  return true
}

export function scheduledStatusFor(
  data: AppData,
  rule: RecurringRule,
  month: string,
  today = todayISO(),
): { status: ScheduledStatus; entry?: Entry; dueDate: string } {
  const dueDate = dateForMonthDay(month, rule.dayOfMonth)
  const entry = data.entries.find(
    (candidate) =>
      candidate.recurring?.ruleId === rule.id &&
      candidate.recurring.occurrenceMonth === month,
  )
  if (entry) return { status: 'posted', entry, dueDate }
  // Treat a manually recorded bill with the same category, amount, and month
  // as covering this occurrence so it is not reserved twice.
  const manualCoverage = data.entries.find(
    (candidate) =>
      !candidate.recurring &&
      candidate.date.slice(0, 7) === month &&
      candidate.categoryId === rule.categoryId &&
      candidate.type === rule.type &&
      candidate.amountPaise === rule.amountPaise,
  )
  if (manualCoverage) return { status: 'posted', entry: manualCoverage, dueDate }
  if (rule.skippedMonths.includes(month)) return { status: 'skipped', dueDate }
  if (isFutureMonth(month)) return { status: 'preview', dueDate }
  if (dueDate > today) return { status: 'upcoming', dueDate }
  if (isPastMonth(month)) return { status: 'postable', dueDate }
  return { status: 'postable', dueDate }
}

export function getScheduledItems(
  data: AppData,
  month: string,
  today = todayISO(),
): ScheduledItem[] {
  return data.recurringRules
    .filter((rule) => rule.active && ruleAppliesToMonth(rule, month))
    .map((rule) => {
      const { status, entry, dueDate } = scheduledStatusFor(data, rule, month, today)
      return {
        rule,
        month,
        dueDate,
        amountPaise: rule.amountPaise,
        status,
        entry,
      }
    })
    .sort((left, right) => {
      if (left.dueDate !== right.dueDate) return left.dueDate.localeCompare(right.dueDate)
      return left.rule.label.localeCompare(right.rule.label)
    })
}

export function getPostableScheduledItems(
  data: AppData,
  month: string,
  today = todayISO(),
): ScheduledItem[] {
  return getScheduledItems(data, month, today).filter((item) => item.status === 'postable')
}

export function getCurrentMonthScheduledExpenseDue(
  data: AppData,
  month: string,
  today = todayISO(),
): number {
  return getScheduledItems(data, month, today)
    .filter(
      (item) =>
        item.rule.type === 'expense' &&
        (item.status === 'postable' || item.status === 'upcoming'),
    )
    .filter((item) => {
      const category = data.categories.find((entry) => entry.id === item.rule.categoryId)
      return Boolean(category && !category.archived)
    })
    .reduce((total, item) => total + item.amountPaise, 0)
}

export function getMissedScheduledItems(
  data: AppData,
  today = todayISO(),
  monthsBack = 3,
): ScheduledItem[] {
  const currentMonth = today.slice(0, 7)
  const missed: ScheduledItem[] = []
  for (let index = monthsBack; index >= 1; index -= 1) {
    const month = addMonthsToKey(currentMonth, -index)
    missed.push(
      ...getScheduledItems(data, month, today).filter(
        (item) => item.status === 'postable',
      ),
    )
  }
  return missed
}

export function nextScheduledItem(
  data: AppData,
  month: string,
  today = todayISO(),
): ScheduledItem | null {
  const items = getScheduledItems(data, month, today)
  return (
    items.find((item) => item.status === 'postable') ??
    items.find((item) => item.status === 'upcoming') ??
    null
  )
}

export function canPostScheduledItem(data: AppData, item: ScheduledItem): boolean {
  if (item.status !== 'postable') return false
  const category = data.categories.find((category) => category.id === item.rule.categoryId)
  if (!category || category.archived) return false
  if (item.rule.goalId) {
    const goal = data.goals.find((goal) => goal.id === item.rule.goalId)
    if (!goal || goal.archived) return false
  }
  return true
}

export function createScheduledEntry(
  data: AppData,
  item: ScheduledItem,
  now = new Date().toISOString(),
): Entry {
  if (!canPostScheduledItem(data, item)) {
    throw new Error('This scheduled item cannot be posted. Check its category or goal.')
  }
  const id = `ent_sched_${item.rule.id}_${item.month}`
  if (data.entries.some((entry) => entry.id === id)) {
    throw new Error('This occurrence has already been posted.')
  }
  return {
    id,
    type: item.rule.type,
    amountPaise: item.amountPaise,
    date: item.dueDate,
    categoryId: item.rule.categoryId,
    goalId: item.rule.type === 'saving' ? item.rule.goalId ?? null : null,
    note: item.rule.label,
    recurring: {
      ruleId: item.rule.id,
      occurrenceMonth: item.month,
      label: item.rule.label,
    },
    createdAt: now,
    updatedAt: now,
  }
}
