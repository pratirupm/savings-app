import { z } from 'zod'

// Avoid Zod's JIT `new Function` probe under the app's strict CSP.
z.config({ jitless: true })
import type { AppData, BackupEnvelope, Category, Entry, Goal, RecurringRule } from './types'
import { SCHEMA_VERSION, CURRENCY, LOCALE } from './types'
import { MAX_PAISE, isValidDateString, isValidMonthKey } from './dates'
import { isSplitValid } from './allocation'

const idSchema = z.string().min(1).max(160)
const dateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  .refine(isValidDateString, 'Invalid calendar date')
const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine(isValidMonthKey, 'Invalid month')
const timestampSchema = z.string().min(10).max(40)
const amountSchema = z.number().int().positive().max(MAX_PAISE)
const nonNegativePaiseSchema = z.number().int().min(0).max(MAX_PAISE)
const noteSchema = z.string().max(1000).optional()

export const splitSchema = z
  .object({
    needs: z.number().int().min(0).max(10000),
    wants: z.number().int().min(0).max(10000),
    savings: z.number().int().min(0).max(10000),
  })
  .refine(isSplitValid, 'Split percentages must add up to 100%')

export const categorySchema = z
  .object({
    id: idSchema,
    name: z.string().min(1).max(80),
    kind: z.enum(['income', 'needs', 'wants', 'savings']),
    icon: z.string().max(60),
    archived: z.boolean(),
    createdAt: timestampSchema,
  })
  .strict()

export const entrySchema = z
  .object({
    id: idSchema,
    type: z.enum(['income', 'expense', 'refund', 'saving', 'saving_adjustment']),
    amountPaise: amountSchema,
    date: dateSchema,
    categoryId: idSchema,
    goalId: idSchema.nullish(),
    note: noteSchema,
    recurring: z
      .object({
        ruleId: idSchema,
        occurrenceMonth: monthSchema,
        label: z.string().max(120),
      })
      .strict()
      .optional(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .strict()

export const monthPlanSchema = z
  .object({
    month: monthSchema,
    expectedIncomePaise: nonNegativePaiseSchema,
    splitBps: splitSchema,
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .strict()

export const recurringRuleSchema = z
  .object({
    id: idSchema,
    label: z.string().min(1).max(120),
    type: z.enum(['income', 'expense', 'saving']),
    amountPaise: amountSchema,
    categoryId: idSchema,
    goalId: idSchema.nullish(),
    dayOfMonth: z.number().int().min(1).max(31),
    startMonth: monthSchema,
    endMonth: monthSchema.nullish(),
    active: z.boolean(),
    skippedMonths: z.array(monthSchema).max(500),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .strict()

export const goalSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1).max(120),
    targetPaise: amountSchema,
    targetMonth: monthSchema.nullish(),
    openingPaise: nonNegativePaiseSchema,
    note: z.string().max(1000).optional(),
    archived: z.boolean(),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
  })
  .strict()

export const settingsSchema = z
  .object({
    defaultPlan: z
      .object({
        expectedIncomePaise: nonNegativePaiseSchema,
        splitBps: splitSchema,
      })
      .strict()
      .nullable(),
    onboardedAt: timestampSchema.nullish(),
    locale: z.literal(LOCALE),
    currency: z.literal(CURRENCY),
  })
  .strict()

export const appDataSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    settings: settingsSchema,
    categories: z.array(categorySchema).max(200),
    plans: z.record(monthSchema, monthPlanSchema),
    entries: z.array(entrySchema).max(20000),
    recurringRules: z.array(recurringRuleSchema).max(200),
    goals: z.array(goalSchema).max(200),
  })
  .strict()

export const backupEnvelopeSchema = z
  .object({
    format: z.literal('bachat-backup'),
    schemaVersion: z.number().int().min(1),
    exportedAt: z.string().min(10),
    appVersion: z.string().max(40),
    data: appDataSchema,
  })
  .strict()

function fail(message: string): never {
  throw new Error(message)
}

export function validateAppData(data: AppData): AppData {
  const parsed = appDataSchema.safeParse(data)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    fail(
      first
        ? `${first.path.join('.') || 'Data'}: ${first.message}`
        : 'The data file is invalid.',
    )
  }

  const categoryIds = new Set<string>()
  for (const category of data.categories) {
    if (categoryIds.has(category.id)) fail(`Duplicate category ID: ${category.id}`)
    categoryIds.add(category.id)
  }

  const entryIds = new Set<string>()
  for (const entry of data.entries) {
    if (entryIds.has(entry.id)) fail(`Duplicate entry ID: ${entry.id}`)
    entryIds.add(entry.id)
    const category = data.categories.find((item) => item.id === entry.categoryId)
    if (!category) fail(`Entry ${entry.id} references a missing category.`)
    if (entry.type === 'income' && category.kind !== 'income') {
      fail(`Entry ${entry.id}: income must use an income category.`)
    }
    if (
      (entry.type === 'expense' || entry.type === 'refund') &&
      category.kind !== 'needs' &&
      category.kind !== 'wants'
    ) {
      fail(`Entry ${entry.id}: expenses must use a needs or wants category.`)
    }
    if (
      (entry.type === 'saving' || entry.type === 'saving_adjustment') &&
      category.kind !== 'savings'
    ) {
      fail(`Entry ${entry.id}: savings must use a savings category.`)
    }
    if (entry.goalId) {
      if (entry.type !== 'saving' && entry.type !== 'saving_adjustment') {
        fail(`Entry ${entry.id}: only savings entries can be linked to a goal.`)
      }
      if (!data.goals.some((goal) => goal.id === entry.goalId)) {
        fail(`Entry ${entry.id} references a missing goal.`)
      }
    }
  }

  for (const rule of data.recurringRules) {
    const category = data.categories.find((item) => item.id === rule.categoryId)
    if (!category) fail(`Recurring rule ${rule.label} references a missing category.`)
    if (rule.type === 'income' && category.kind !== 'income') {
      fail(`Recurring rule ${rule.label}: income must use an income category.`)
    }
    if (rule.type === 'expense' && category.kind !== 'needs' && category.kind !== 'wants') {
      fail(`Recurring rule ${rule.label}: expenses must use a needs or wants category.`)
    }
    if (rule.type === 'saving' && category.kind !== 'savings') {
      fail(`Recurring rule ${rule.label}: savings must use a savings category.`)
    }
    if (rule.goalId && !data.goals.some((goal) => goal.id === rule.goalId)) {
      fail(`Recurring rule ${rule.label} references a missing goal.`)
    }
    if (rule.goalId && rule.type !== 'saving') {
      fail(`Recurring rule ${rule.label}: only savings rules can have a goal.`)
    }
    if (rule.endMonth && rule.endMonth < rule.startMonth) {
      fail(`Recurring rule ${rule.label}: end month is before start month.`)
    }
  }

  for (const month of Object.keys(data.plans)) {
    if (!isValidMonthKey(month)) fail(`Invalid month plan key: ${month}`)
    if (data.plans[month].month !== month) fail(`Month plan mismatch for ${month}.`)
  }
  return data
}

export function serializeBackup(data: AppData, appVersion: string): BackupEnvelope {
  return {
    format: 'bachat-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    data,
  }
}

export function backupToJson(data: AppData, appVersion: string): string {
  return JSON.stringify(serializeBackup(data, appVersion), null, 2)
}

export function parseBackupJson(
  text: string,
): { data: AppData; exportedAt: string; schemaVersion: number } {
  if (text.length > 10_000_000) fail('Backup file is larger than 10 MB.')
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    fail('This is not a valid JSON file.')
  }
  if (!raw || typeof raw !== 'object') fail('This is not a Bachat backup.')
  const envelopeCandidate = raw as Record<string, unknown>
  if (envelopeCandidate.format !== 'bachat-backup') {
    fail('This is not a Bachat backup file.')
  }
  const schemaVersion = Number(envelopeCandidate.schemaVersion)
  if (Number.isInteger(schemaVersion) && schemaVersion > SCHEMA_VERSION) {
    fail('This backup was made by a newer version of Bachat. Update the app first.')
  }
  if (schemaVersion < 1) fail('This backup has an unsupported schema version.')
  const parsed = backupEnvelopeSchema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    fail(first ? `${first.path.join('.') || 'Backup'}: ${first.message}` : 'Invalid backup.')
  }
  const data = validateAppData(parsed.data.data as AppData)
  return {
    data,
    exportedAt: parsed.data.exportedAt,
    schemaVersion: parsed.data.schemaVersion,
  }
}

export function csvCell(value: string, neutralize = true): string {
  let text = value
  if (neutralize && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`
  }
  return `"${text.replace(/"/g, '""')}"`
}

export function exportEntriesCsv(
  entries: Entry[],
  categories: Category[],
  goals: Goal[],
): string {
  const categoryMap = new Map(categories.map((category) => [category.id, category]))
  const goalMap = new Map(goals.map((goal) => [goal.id, goal]))
  const typeLabel: Record<Entry['type'], string> = {
    income: 'Income',
    expense: 'Expense',
    refund: 'Refund',
    saving: 'Saving',
    saving_adjustment: 'Savings adjustment',
  }
  const header = [
    'Date',
    'Type',
    'Bucket',
    'Category',
    'Goal',
    'Amount (INR)',
    'Note',
    'Recurring',
  ]
  const lines = entries
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((entry) => {
      const category = categoryMap.get(entry.categoryId)
      const goal = entry.goalId ? goalMap.get(entry.goalId) : undefined
      const amount = (entry.amountPaise / 100).toFixed(2)
      return [
        csvCell(entry.date),
        csvCell(typeLabel[entry.type]),
        csvCell(category?.kind ?? ''),
        csvCell(category?.name ?? 'Unknown category'),
        csvCell(goal?.name ?? ''),
        amount,
        csvCell(entry.note ?? ''),
        csvCell(entry.recurring?.label ?? ''),
      ].join(',')
    })
  return `\uFEFF${header.join(',')}\r\n${lines.join('\r\n')}\r\n`
}

export type ImportPreview = {
  incoming: AppData
  currentEntries: number
  incomingEntries: number
  lostEntries: number
  lostRules: number
  lostGoals: number
  lostCategories: number
  lostPlans: number
  incomingCategories: number
  currentCategories: number
  incomingDateRange: string | null
  currentDateRange: string | null
  exportedAt: string
}

export function buildImportPreview(
  current: AppData,
  incoming: AppData,
  exportedAt: string,
): ImportPreview {
  const incomingEntryIds = new Set(incoming.entries.map((entry) => entry.id))
  const incomingRuleIds = new Set(incoming.recurringRules.map((rule) => rule.id))
  const incomingGoalIds = new Set(incoming.goals.map((goal) => goal.id))
  const incomingCategoryIds = new Set(incoming.categories.map((category) => category.id))
  const incomingPlanMonths = new Set(Object.keys(incoming.plans))
  const lostCategories = current.categories.filter((category) => !incomingCategoryIds.has(category.id)).length
  const lostPlans = Object.keys(current.plans).filter((month) => !incomingPlanMonths.has(month)).length
  const dates = incoming.entries.map((entry) => entry.date).sort()
  const currentDates = current.entries.map((entry) => entry.date).sort()
  return {
    incoming,
    currentEntries: current.entries.length,
    incomingEntries: incoming.entries.length,
    lostEntries: current.entries.filter((entry) => !incomingEntryIds.has(entry.id)).length,
    lostRules: current.recurringRules.filter((rule) => !incomingRuleIds.has(rule.id)).length,
    lostGoals: current.goals.filter((goal) => !incomingGoalIds.has(goal.id)).length,
    lostCategories,
    lostPlans,
    incomingCategories: incoming.categories.length,
    currentCategories: current.categories.length,
    incomingDateRange:
      dates.length > 0 ? `${dates[0]} → ${dates[dates.length - 1]}` : null,
    currentDateRange:
      currentDates.length > 0
        ? `${currentDates[0]} → ${currentDates[currentDates.length - 1]}`
        : null,
    exportedAt,
  }
}

export type { AppData, BackupEnvelope, Category, Entry, Goal, RecurringRule }
