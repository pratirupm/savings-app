import { create } from 'zustand'
import type {
  AppData,
  Category,
  CategoryKind,
  Entry,
  Goal,
  MonthPlan,
  RecurringRule,
  ScheduledItem,
  SplitBps,
} from '@/domain/types'
import { createInitialData, emptyAppData } from '@/domain/seed'
import { planForMonth } from '@/domain/budget'
import { createScheduledEntry } from '@/domain/schedule'
import { todayISO } from '@/domain/dates'
import { validateAppData } from '@/domain/schemas'
import {
  commitDocument,
  getLastExport,
  clearLastExport,
  getSnapshot,
  getStorageEstimate,
  loadDocument,
  markExported,
  replaceDocument,
  requestPersistence,
  seedDocument,
  setVersionChangeHandler,
  type DocMeta,
  type LastExport,
  type StoredDoc,
} from './db'

export type AppStatus =
  | 'loading'
  | 'onboarding'
  | 'ready'
  | 'conflict'
  | 'readonly'
  | 'error'

export type NewEntryInput = {
  type: Entry['type']
  amountPaise: number
  date: string
  categoryId: string
  goalId?: string | null
  note?: string
}

export type GoalInput = {
  name: string
  targetPaise: number
  targetMonth?: string | null
  openingPaise: number
  note?: string
}

export type RuleInput = {
  label: string
  type: RecurringRule['type']
  amountPaise: number
  categoryId: string
  goalId?: string | null
  dayOfMonth: number
  startMonth: string
  endMonth?: string | null
  active: boolean
}

type StorageInfo = {
  usage: number
  quota: number
  persisted: boolean
} | null

type AppState = {
  status: AppStatus
  data: AppData | null
  meta: DocMeta | null
  lastExport: LastExport | null
  storage: StorageInfo
  error: string | null
  dirty: boolean
  hydrate: () => Promise<void>
  completeOnboarding: (
    expectedIncomePaise: number,
    splitBps: SplitBps,
    opening?: { needsPaise?: number; wantsPaise?: number },
  ) => Promise<void>
  updatePlan: (month: string, expectedIncomePaise: number, splitBps: SplitBps) => void
  updateDefaultPlan: (expectedIncomePaise: number, splitBps: SplitBps) => void
  addEntry: (input: NewEntryInput) => void
  updateEntry: (id: string, input: NewEntryInput) => void
  deleteEntry: (id: string) => void
  addGoal: (input: GoalInput) => void
  updateGoal: (id: string, input: GoalInput) => void
  archiveGoal: (id: string) => void
  unarchiveGoal: (id: string) => void
  addRule: (input: RuleInput) => void
  updateRule: (id: string, input: RuleInput) => void
  deleteRule: (id: string) => void
  toggleRule: (id: string) => void
  skipScheduled: (ruleId: string, month: string) => void
  unskipScheduled: (ruleId: string, month: string) => void
  postScheduled: (item: ScheduledItem) => void
  addCategory: (name: string, kind: CategoryKind, icon: string) => void
  updateCategory: (id: string, patch: { name?: string; icon?: string }) => void
  archiveCategory: (id: string) => void
  unarchiveCategory: (id: string) => void
  importData: (data: AppData) => Promise<void>
  restoreSnapshot: (id: number) => Promise<void>
  reset: () => Promise<void>
  refreshStorage: () => Promise<void>
  requestPersistence: () => Promise<void>
  markExported: () => Promise<void>
  retrySave: () => void
  dismissConflict: () => Promise<void>
}

let baseMeta: DocMeta | null = null
let saveQueue: Promise<void> = Promise.resolve()
let queuedData: AppData | null = null
let dataEpoch = 0

function metaFromDoc(doc: StoredDoc): DocMeta {
  return {
    docId: doc.docId,
    schemaVersion: doc.schemaVersion,
    revision: doc.revision,
    savedAt: doc.savedAt,
  }
}

function ensurePlan(data: AppData, month: string): AppData {
  if (data.plans[month]) return data
  const lookup = planForMonth(data, month)
  if (!lookup.plan) return data
  const now = new Date().toISOString()
  const plan: MonthPlan = {
    ...lookup.plan,
    createdAt: now,
    updatedAt: now,
  }
  return { ...data, plans: { ...data.plans, [month]: plan } }
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`
}

export const useAppStore = create<AppState>((set, get) => {
  function enqueueSave(data: AppData) {
    queuedData = data
    set({ dirty: true })
    const epoch = dataEpoch
    saveQueue = saveQueue.then(async () => {
      if (!queuedData || !baseMeta || epoch !== dataEpoch) return
      const nextData = queuedData
      queuedData = null
      try {
        const doc = await commitDocument(nextData, baseMeta)
        baseMeta = metaFromDoc(doc)
        notifyOtherTabs(baseMeta)
        set({ meta: baseMeta, dirty: false, error: null })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not save data.'
        if (error instanceof Error && error.name === 'CommitConflictError') {
          set({ status: 'conflict', error: message, dirty: true })
        } else {
          set({ error: message, dirty: true })
        }
      }
    })
  }

  function mutate(updater: (data: AppData) => AppData) {
    const state = get()
    if (!state.data || state.status !== 'ready') return
    const next = updater(structuredClone(state.data))
    try {
      validateAppData(next)
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'That change is not valid.' })
      return
    }
    set({ data: next, error: null })
    enqueueSave(next)
  }

  function mutateEntryMonth(data: AppData, month: string): AppData {
    return ensurePlan(data, month)
  }

  return {
    status: 'loading',
    data: null,
    meta: null,
    lastExport: null,
    storage: null,
    error: null,
    dirty: false,

    hydrate: async () => {
      set({ status: 'loading', error: null })
      try {
        const doc = await loadDocument()
        if (!doc) {
          baseMeta = null
          set({ status: 'onboarding', data: null, meta: null, dirty: false })
          return
        }
        if (doc.schemaVersion > 1) {
          baseMeta = null
          set({
            status: 'readonly',
            data: doc.data,
            meta: metaFromDoc(doc),
            error: 'This document was created by a newer version of Bachat.',
            dirty: false,
          })
          return
        }
        const data = validateAppData(doc.data)
        baseMeta = metaFromDoc(doc)
        const lastExport = await getLastExport().catch(() => null)
        set({
          status: data.settings.onboardedAt ? 'ready' : 'onboarding',
          data,
          meta: baseMeta,
          lastExport,
          error: null,
          dirty: false,
        })
        void get().refreshStorage()
        if (navigator.storage?.persist) void navigator.storage.persist().catch(() => {})
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Browser storage could not be opened. Private mode may be blocking IndexedDB.'
        set({ status: 'error', error: message, dirty: false })
      }
    },

    completeOnboarding: async (expectedIncomePaise, splitBps, opening) => {
      const data = createInitialData(expectedIncomePaise, splitBps)
      const now = new Date().toISOString()
      const openedOn = todayISO()
      if (opening?.needsPaise && opening.needsPaise > 0) {
        data.entries.push({
          id: makeId('ent'),
          type: 'expense',
          amountPaise: opening.needsPaise,
          date: openedOn,
          categoryId: 'cat_needs_other',
          note: 'Already spent before Bachat',
          createdAt: now,
          updatedAt: now,
        })
      }
      if (opening?.wantsPaise && opening.wantsPaise > 0) {
        data.entries.push({
          id: makeId('ent'),
          type: 'expense',
          amountPaise: opening.wantsPaise,
          date: openedOn,
          categoryId: 'cat_wants_other',
          note: 'Already spent before Bachat',
          createdAt: now,
          updatedAt: now,
        })
      }
      try {
        validateAppData(data)
        let doc: StoredDoc
        if (baseMeta) {
          doc = await commitDocument(data, baseMeta)
        } else {
          doc = await seedDocument(data)
        }
        baseMeta = metaFromDoc(doc)
        set({ status: 'ready', data, meta: baseMeta, error: null, dirty: false })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not create your plan.'
        set({ error: message })
        throw error
      }
    },

    updatePlan: (month, expectedIncomePaise, splitBps) => {
      mutate((data) => {
        const now = new Date().toISOString()
        const existing = data.plans[month]
        return {
          ...data,
          plans: {
            ...data.plans,
            [month]: {
              month,
              expectedIncomePaise,
              splitBps,
              createdAt: existing?.createdAt ?? now,
              updatedAt: now,
            },
          },
        }
      })
    },

    updateDefaultPlan: (expectedIncomePaise, splitBps) => {
      mutate((data) => ({
        ...data,
        settings: {
          ...data.settings,
          defaultPlan: { expectedIncomePaise, splitBps },
        },
      }))
    },

    addEntry: (input) => {
      mutate((data) => {
        const now = new Date().toISOString()
        const entry: Entry = {
          id: makeId('ent'),
          type: input.type,
          amountPaise: input.amountPaise,
          date: input.date,
          categoryId: input.categoryId,
          goalId: input.goalId ?? null,
          note: input.note?.trim() || undefined,
          createdAt: now,
          updatedAt: now,
        }
        const month = input.date.slice(0, 7)
        const withPlan = mutateEntryMonth(data, month)
        return { ...withPlan, entries: [...withPlan.entries, entry] }
      })
    },

    updateEntry: (id, input) => {
      mutate((data) => {
        const existing = data.entries.find((entry) => entry.id === id)
        if (!existing) return data
        const nextMonth = input.date.slice(0, 7)
        const withPlan = mutateEntryMonth(data, nextMonth)
        return {
          ...withPlan,
          entries: withPlan.entries.map((entry) =>
            entry.id === id
              ? {
                  ...entry,
                  type: input.type,
                  amountPaise: input.amountPaise,
                  date: input.date,
                  categoryId: input.categoryId,
                  goalId: input.goalId ?? null,
                  note: input.note?.trim() || undefined,
                  updatedAt: new Date().toISOString(),
                }
              : entry,
          ),
        }
      })
    },

    deleteEntry: (id) => {
      mutate((data) => ({
        ...data,
        entries: data.entries.filter((entry) => entry.id !== id),
      }))
    },

    addGoal: (input) => {
      mutate((data) => {
        const now = new Date().toISOString()
        const goal: Goal = {
          id: makeId('gol'),
          name: input.name.trim(),
          targetPaise: input.targetPaise,
          targetMonth: input.targetMonth ?? null,
          openingPaise: input.openingPaise,
          note: input.note?.trim() || undefined,
          archived: false,
          createdAt: now,
          updatedAt: now,
        }
        return { ...data, goals: [...data.goals, goal] }
      })
    },

    updateGoal: (id, input) => {
      mutate((data) => ({
        ...data,
        goals: data.goals.map((goal) =>
          goal.id === id
            ? {
                ...goal,
                name: input.name.trim(),
                targetPaise: input.targetPaise,
                targetMonth: input.targetMonth ?? null,
                openingPaise: input.openingPaise,
                note: input.note?.trim() || undefined,
                updatedAt: new Date().toISOString(),
              }
            : goal,
        ),
      }))
    },

    archiveGoal: (id) => {
      mutate((data) => ({
        ...data,
        goals: data.goals.map((goal) =>
          goal.id === id
            ? { ...goal, archived: true, updatedAt: new Date().toISOString() }
            : goal,
        ),
        recurringRules: data.recurringRules.map((rule) =>
          rule.goalId === id ? { ...rule, goalId: null } : rule,
        ),
      }))
    },

    unarchiveGoal: (id) => {
      mutate((data) => ({
        ...data,
        goals: data.goals.map((goal) =>
          goal.id === id
            ? { ...goal, archived: false, updatedAt: new Date().toISOString() }
            : goal,
        ),
      }))
    },

    addRule: (input) => {
      mutate((data) => {
        const now = new Date().toISOString()
        const rule: RecurringRule = {
          id: makeId('rul'),
          label: input.label.trim(),
          type: input.type,
          amountPaise: input.amountPaise,
          categoryId: input.categoryId,
          goalId: input.goalId ?? null,
          dayOfMonth: input.dayOfMonth,
          startMonth: input.startMonth,
          endMonth: input.endMonth ?? null,
          active: input.active,
          skippedMonths: [],
          createdAt: now,
          updatedAt: now,
        }
        return { ...data, recurringRules: [...data.recurringRules, rule] }
      })
    },

    updateRule: (id, input) => {
      mutate((data) => ({
        ...data,
        recurringRules: data.recurringRules.map((rule) =>
          rule.id === id
            ? {
                ...rule,
                label: input.label.trim(),
                type: input.type,
                amountPaise: input.amountPaise,
                categoryId: input.categoryId,
                goalId: input.goalId ?? null,
                dayOfMonth: input.dayOfMonth,
                startMonth: input.startMonth,
                endMonth: input.endMonth ?? null,
                active: input.active,
                updatedAt: new Date().toISOString(),
              }
            : rule,
        ),
      }))
    },

    deleteRule: (id) => {
      mutate((data) => ({
        ...data,
        recurringRules: data.recurringRules.filter((rule) => rule.id !== id),
      }))
    },

    toggleRule: (id) => {
      mutate((data) => ({
        ...data,
        recurringRules: data.recurringRules.map((rule) =>
          rule.id === id
            ? { ...rule, active: !rule.active, updatedAt: new Date().toISOString() }
            : rule,
        ),
      }))
    },

    skipScheduled: (ruleId, month) => {
      mutate((data) => ({
        ...data,
        recurringRules: data.recurringRules.map((rule) =>
          rule.id === ruleId && !rule.skippedMonths.includes(month)
            ? {
                ...rule,
                skippedMonths: [...rule.skippedMonths, month],
                updatedAt: new Date().toISOString(),
              }
            : rule,
        ),
      }))
    },

    unskipScheduled: (ruleId, month) => {
      mutate((data) => ({
        ...data,
        recurringRules: data.recurringRules.map((rule) =>
          rule.id === ruleId
            ? {
                ...rule,
                skippedMonths: rule.skippedMonths.filter((item) => item !== month),
                updatedAt: new Date().toISOString(),
              }
            : rule,
        ),
      }))
    },

    postScheduled: (item) => {
      const state = get()
      if (!state.data) return
      try {
        const entry = createScheduledEntry(state.data, item)
        mutate((data) => ({
          ...data,
          entries: [...data.entries, entry],
        }))
      } catch (error) {
        set({ error: error instanceof Error ? error.message : 'Could not post item.' })
      }
    },

    addCategory: (name, kind, icon) => {
      mutate((data) => {
        const category: Category = {
          id: makeId('cat'),
          name: name.trim(),
          kind,
          icon,
          archived: false,
          createdAt: new Date().toISOString(),
        }
        return { ...data, categories: [...data.categories, category] }
      })
    },

    updateCategory: (id, patch) => {
      mutate((data) => ({
        ...data,
        categories: data.categories.map((category) =>
          category.id === id
            ? {
                ...category,
                name: patch.name?.trim() ?? category.name,
                icon: patch.icon ?? category.icon,
              }
            : category,
        ),
      }))
    },

    archiveCategory: (id) => {
      const state = get()
      if (
        state.data?.recurringRules.some(
          (rule) => rule.active && rule.categoryId === id,
        )
      ) {
        set({
          error: 'Pause or change the recurring items that use this category before archiving it.',
        })
        return
      }
      mutate((data) => ({
        ...data,
        categories: data.categories.map((category) =>
          category.id === id ? { ...category, archived: true } : category,
        ),
      }))
    },

    unarchiveCategory: (id) => {
      mutate((data) => ({
        ...data,
        categories: data.categories.map((category) =>
          category.id === id ? { ...category, archived: false } : category,
        ),
      }))
    },

    importData: async (incoming) => {
      if (!baseMeta) throw new Error('No document is open.')
      const validated = validateAppData(incoming)
      dataEpoch += 1
      queuedData = null
      await saveQueue.catch(() => {})
      const result = await replaceDocument(validated, 'pre-import', baseMeta)
      baseMeta = metaFromDoc(result.doc)
      await clearLastExport().catch(() => {})
      notifyOtherTabs(baseMeta)
      set({
        status: 'ready',
        data: result.doc.data,
        meta: baseMeta,
        lastExport: null,
        error: null,
        dirty: false,
      })
      void get().refreshStorage()
    },

    restoreSnapshot: async (id) => {
      if (!baseMeta) throw new Error('No document is open.')
      const snapshot = await getSnapshot(id)
      if (!snapshot) throw new Error('That snapshot no longer exists.')
      const validated = validateAppData(snapshot.data)
      dataEpoch += 1
      queuedData = null
      await saveQueue.catch(() => {})
      const result = await replaceDocument(validated, 'pre-restore', baseMeta)
      baseMeta = metaFromDoc(result.doc)
      await clearLastExport().catch(() => {})
      notifyOtherTabs(baseMeta)
      set({
        status: 'ready',
        data: result.doc.data,
        meta: baseMeta,
        lastExport: null,
        error: null,
        dirty: false,
      })
    },

    reset: async () => {
      if (!baseMeta) return
      dataEpoch += 1
      queuedData = null
      await saveQueue.catch(() => {})
      const result = await replaceDocument(emptyAppData(), 'pre-reset', baseMeta)
      baseMeta = metaFromDoc(result.doc)
      await clearLastExport()
      notifyOtherTabs(baseMeta)
      set({
        status: 'onboarding',
        data: result.doc.data,
        meta: baseMeta,
        lastExport: null,
        error: null,
        dirty: false,
      })
    },

    refreshStorage: async () => {
      try {
        const storage = await getStorageEstimate()
        set({ storage })
      } catch {
        set({ storage: null })
      }
    },

    requestPersistence: async () => {
      await requestPersistence().catch(() => false)
      await get().refreshStorage()
    },

    markExported: async () => {
      if (!baseMeta) return
      const exported = await markExported(baseMeta.revision)
      set({ lastExport: exported })
    },

    retrySave: () => {
      if (get().data) {
        set({ error: null })
        enqueueSave(get().data as AppData)
      }
    },

    dismissConflict: async () => {
      baseMeta = null
      await get().hydrate()
    },
  }
})

setVersionChangeHandler(() => {
  const state = useAppStore.getState()
  if (state.status === 'ready') {
    useAppStore.setState({
      status: 'readonly',
      error: 'Bachat was updated in another tab. Reload to continue.',
    })
  }
})

export function getDocMeta(): DocMeta | null {
  return baseMeta
}

let channel: BroadcastChannel | null = null

function notifyOtherTabs(meta: DocMeta) {
  if (!channel) return
  channel.postMessage({ docId: meta.docId, revision: meta.revision })
}

if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  channel = new BroadcastChannel('bachat-sync')
  channel.onmessage = () => {
    const state = useAppStore.getState()
    if (state.status !== 'ready') return
    if (state.dirty) {
      useAppStore.setState({
        status: 'conflict',
        error: 'Data changed in another tab. Reload to continue with the latest version.',
      })
      return
    }
    void state.hydrate()
  }
}
