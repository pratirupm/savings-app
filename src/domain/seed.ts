import type { AppData, Category, SplitBps } from './types'
import { SCHEMA_VERSION, CURRENCY, LOCALE } from './types'
import { currentMonthKey, nowISO } from './dates'

type SeedCategory = Omit<Category, 'createdAt' | 'archived'> & { archived?: boolean }

const SEED_CATEGORIES: SeedCategory[] = [
  { id: 'cat_income_salary', name: 'Salary', kind: 'income', icon: 'Wallet' },
  { id: 'cat_income_other', name: 'Other income', kind: 'income', icon: 'PlusCircle' },
  { id: 'cat_needs_rent', name: 'Rent', kind: 'needs', icon: 'Home' },
  { id: 'cat_needs_groceries', name: 'Groceries', kind: 'needs', icon: 'ShoppingBasket' },
  { id: 'cat_needs_utilities', name: 'Utilities', kind: 'needs', icon: 'Zap' },
  { id: 'cat_needs_transport', name: 'Transport', kind: 'needs', icon: 'Bus' },
  { id: 'cat_needs_bills', name: 'Bills', kind: 'needs', icon: 'ReceiptText' },
  { id: 'cat_needs_other', name: 'Other needs', kind: 'needs', icon: 'CircleEllipsis' },
  { id: 'cat_wants_eating_out', name: 'Eating out', kind: 'wants', icon: 'UtensilsCrossed' },
  { id: 'cat_wants_shopping', name: 'Shopping', kind: 'wants', icon: 'ShoppingBag' },
  { id: 'cat_wants_entertainment', name: 'Entertainment', kind: 'wants', icon: 'Clapperboard' },
  { id: 'cat_wants_hobbies', name: 'Hobbies', kind: 'wants', icon: 'Gamepad2' },
  { id: 'cat_wants_other', name: 'Other wants', kind: 'wants', icon: 'CircleEllipsis' },
  { id: 'cat_savings_emergency', name: 'Emergency fund', kind: 'savings', icon: 'ShieldCheck' },
  { id: 'cat_savings_investments', name: 'Investments', kind: 'savings', icon: 'TrendingUp' },
  { id: 'cat_savings_longterm', name: 'Long-term goals', kind: 'savings', icon: 'Landmark' },
]

export function seedCategories(): Category[] {
  const now = nowISO()
  return SEED_CATEGORIES.map((category) => ({
    ...category,
    archived: category.archived ?? false,
    createdAt: now,
  }))
}

export function createInitialData(
  expectedIncomePaise: number,
  splitBps: SplitBps,
): AppData {
  const now = nowISO()
  const month = currentMonthKey()
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      defaultPlan: { expectedIncomePaise, splitBps },
      onboardedAt: now,
      locale: LOCALE,
      currency: CURRENCY,
    },
    categories: seedCategories(),
    plans: {
      [month]: {
        month,
        expectedIncomePaise,
        splitBps,
        createdAt: now,
        updatedAt: now,
      },
    },
    entries: [],
    recurringRules: [],
    goals: [],
  }
}

export function emptyAppData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      defaultPlan: null,
      onboardedAt: null,
      locale: LOCALE,
      currency: CURRENCY,
    },
    categories: seedCategories(),
    plans: {},
    entries: [],
    recurringRules: [],
    goals: [],
  }
}

export const SPLIT_PRESETS: { id: string; label: string; description: string; splitBps: SplitBps }[] = [
  {
    id: 'savings-first',
    label: 'Savings first',
    description: '40% needs · 20% wants · 40% savings',
    splitBps: { needs: 4000, wants: 2000, savings: 4000 },
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: '50% needs · 30% wants · 20% savings',
    splitBps: { needs: 5000, wants: 3000, savings: 2000 },
  },
  {
    id: 'lean',
    label: 'Lean month',
    description: '60% needs · 20% wants · 20% savings',
    splitBps: { needs: 6000, wants: 2000, savings: 2000 },
  },
]

export const INCOME_CATEGORY_ID = 'cat_income_salary'
