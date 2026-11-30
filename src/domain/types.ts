export const SCHEMA_VERSION = 1 as const
export const CURRENCY = 'INR' as const
export const LOCALE = 'en-IN' as const

export type CategoryKind = 'income' | 'needs' | 'wants' | 'savings'
export type EntryType = 'income' | 'expense' | 'refund' | 'saving' | 'saving_adjustment'
export type RuleType = 'income' | 'expense' | 'saving'

export type SplitBps = {
  needs: number
  wants: number
  savings: number
}

export type Category = {
  id: string
  name: string
  kind: CategoryKind
  icon: string
  archived: boolean
  createdAt: string
}

export type RecurringSource = {
  ruleId: string
  occurrenceMonth: string
  label: string
}

export type Entry = {
  id: string
  type: EntryType
  amountPaise: number
  date: string // local YYYY-MM-DD
  categoryId: string
  goalId?: string | null
  note?: string
  recurring?: RecurringSource
  createdAt: string
  updatedAt: string
}

export type MonthPlan = {
  month: string // YYYY-MM
  expectedIncomePaise: number
  splitBps: SplitBps
  createdAt: string
  updatedAt: string
}

export type RecurringRule = {
  id: string
  label: string
  type: RuleType
  amountPaise: number
  categoryId: string
  goalId?: string | null
  dayOfMonth: number
  startMonth: string
  endMonth?: string | null
  active: boolean
  skippedMonths: string[]
  createdAt: string
  updatedAt: string
}

export type Goal = {
  id: string
  name: string
  targetPaise: number
  targetMonth?: string | null
  openingPaise: number
  note?: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export type DefaultPlan = {
  expectedIncomePaise: number
  splitBps: SplitBps
}

export type Settings = {
  defaultPlan: DefaultPlan | null
  onboardedAt?: string | null
  locale: typeof LOCALE
  currency: typeof CURRENCY
}

export type AppData = {
  schemaVersion: typeof SCHEMA_VERSION
  settings: Settings
  categories: Category[]
  plans: Record<string, MonthPlan>
  entries: Entry[]
  recurringRules: RecurringRule[]
  goals: Goal[]
}

export type BackupEnvelope = {
  format: 'bachat-backup'
  schemaVersion: number
  exportedAt: string
  appVersion: string
  data: AppData
}

export type ScheduledStatus = 'postable' | 'upcoming' | 'posted' | 'skipped' | 'preview'

export type ScheduledItem = {
  rule: RecurringRule
  month: string
  dueDate: string
  amountPaise: number
  status: ScheduledStatus
  entry?: Entry
}

export type GoalProgress = {
  goal: Goal
  taggedPaise: number
  progressPaise: number
  remainingPaise: number
  percent: number | null
  requiredMonthlyPaise: number | null
  status: 'on-track' | 'overdue' | 'funded' | 'overfunded'
}

export type BucketTotals = {
  targetPaise: number
  spentPaise: number
  remainingPaise: number
  overspendPaise: number
  refundCreditPaise: number
}

export type MonthTargets = {
  needsPaise: number
  wantsPaise: number
  savingsPaise: number
  totalPaise: number
  splitBps: SplitBps
}

export type MonthSummary = {
  month: string
  plan: MonthPlan | null
  planIsDerived: boolean
  targets: MonthTargets
  incomePaise: number
  expenseGrossPaise: number
  refundGrossPaise: number
  refundCreditPaise: number
  needs: BucketTotals
  wants: BucketTotals
  savings: BucketTotals
  savingsTotalPaise: number
  savingsDuePaise: number
  savingsRate: number | null
  savingsProgress: number | null
  cashPaise: number
  budgetHeadroomPaise: number
  scheduledExpenseDuePaise: number
  safeToSpendPaise: number
  dailySafePaise: number | null
  daysLeftInMonth: number
  paydayCtaPaise: number
  isCurrentMonth: boolean
  isPastMonth: boolean
  isFutureMonth: boolean
  hasIncome: boolean
  annualProjectionPaise: number
  fiveYearProjectionPaise: number
}
