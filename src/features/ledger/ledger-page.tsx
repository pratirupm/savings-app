import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MonthSwitcher } from '@/components/primitives/month-switcher'
import { CategoryIcon } from '@/components/primitives/category-icon'
import { EmptyState } from '@/components/primitives/empty-state'
import { useSelectedMonth } from '@/hooks/use-selected-month'
import { useToday } from '@/hooks/use-today'
import { useAppStore } from '@/store/use-app-store'
import {
  buildMonthSummary,
  entriesForMonth,
} from '@/domain/budget'
import { getScheduledItems, canPostScheduledItem } from '@/domain/schedule'
import { formatINR } from '@/domain/money'
import { longDate, monthLabel, shortDate } from '@/domain/dates'
import type { Entry, ScheduledItem } from '@/domain/types'
import { cn } from '@/lib/utils'

type TypeFilter = 'all' | 'expense' | 'income' | 'saving' | 'refund'

function entryAmount(entry: Entry): string {
  const formatted = formatINR(entry.amountPaise, { whole: true })
  if (entry.type === 'expense' || entry.type === 'saving_adjustment') {
    return `−${formatted}`
  }
  return `+${formatted}`
}

function entryTone(entry: Entry): string {
  if (entry.type === 'income' || entry.type === 'saving' || entry.type === 'refund') {
    return 'text-primary'
  }
  if (entry.type === 'saving_adjustment') return 'text-warning'
  return 'text-foreground'
}

function EntryTypeIcon({ entry }: { entry: Entry }) {
  if (entry.type === 'income') return <ArrowDownLeft className="size-3.5" />
  if (entry.type === 'saving' || entry.type === 'saving_adjustment') return <PiggyBank className="size-3.5" />
  if (entry.type === 'refund') return <RotateCcw className="size-3.5" />
  return <ArrowUpRight className="size-3.5" />
}

export function LedgerPage() {
  const { month, setMonth } = useSelectedMonth()
  const data = useAppStore((state) => state.data)
  const deleteEntry = useAppStore((state) => state.deleteEntry)
  const postScheduled = useAppStore((state) => state.postScheduled)
  const skipScheduled = useAppStore((state) => state.skipScheduled)
  const unskipScheduled = useAppStore((state) => state.unskipScheduled)
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [allMonths, setAllMonths] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [scheduledOpen, setScheduledOpen] = useState(true)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const today = useToday()
  const summary = useMemo(
    () => (data ? buildMonthSummary(data, month, today) : null),
    [data, month, today],
  )
  const scheduled = useMemo(
    () => (data ? getScheduledItems(data, month, today) : []),
    [data, month, today],
  )
  const dueScheduled = scheduled.filter(
    (item) => item.status === 'postable' || item.status === 'upcoming' || item.status === 'skipped',
  )
  const entries = useMemo(() => {
    if (!data) return []
    const base = allMonths
      ? data.entries.slice().sort((left, right) => {
          if (left.date !== right.date) return right.date.localeCompare(left.date)
          return right.createdAt.localeCompare(left.createdAt)
        })
      : entriesForMonth(data, month)
    const query = search.trim().toLowerCase()
    return base.filter((entry) => {
      if (typeFilter === 'expense' && entry.type !== 'expense') return false
      if (typeFilter === 'income' && entry.type !== 'income') return false
      if (typeFilter === 'saving' && entry.type !== 'saving' && entry.type !== 'saving_adjustment') {
        return false
      }
      if (typeFilter === 'refund' && entry.type !== 'refund') return false
      if (!query) return true
      const category = data.categories.find((item) => item.id === entry.categoryId)
      return (
        (entry.note ?? '').toLowerCase().includes(query) ||
        (category?.name ?? '').toLowerCase().includes(query) ||
        entryAmount(entry).toLowerCase().includes(query) ||
        entry.date.includes(query)
      )
    })
  }, [allMonths, data, month, search, typeFilter])

  const groups = useMemo(() => {
    const map = new Map<string, Entry[]>()
    for (const entry of entries) {
      const list = map.get(entry.date) ?? []
      list.push(entry)
      map.set(entry.date, list)
    }
    return Array.from(map.entries()).sort((left, right) => right[0].localeCompare(left[0]))
  }, [entries])

  const deleteTarget = data?.entries.find((entry) => entry.id === deleteId)

  function openNew(type: 'expense' | 'income' | 'saving') {
    const next = new URLSearchParams(searchParams)
    next.set('m', month)
    next.set('new', type)
    setSearchParams(next)
  }

  function openEdit(entry: Entry) {
    const next = new URLSearchParams(searchParams)
    next.set('m', month)
    next.set('edit', entry.id)
    setSearchParams(next)
  }

  function post(item: ScheduledItem) {
    if (!canPostScheduledItem(data!, item)) {
      toast.error('This item cannot be posted. Check its category or goal.')
      return
    }
    postScheduled(item)
    toast.success('Posted to ledger', {
      description: `${item.rule.label} · ${formatINR(item.amountPaise, { whole: true })}`,
    })
  }

  function skip(item: ScheduledItem) {
    skipScheduled(item.rule.id, month)
    toast('Skipped this month', {
      description: item.rule.label,
      action: {
        label: 'Undo',
        onClick: () => unskipScheduled(item.rule.id, month),
      },
    })
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" />
            Every entry
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-[-0.03em] outline-none sm:text-[28px]">Ledger</h1>
            <span className="text-sm text-muted-foreground">{monthLabel(month)}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            {summary ? ` · ${formatINR(summary.expenseGrossPaise, { whole: true })} spent` : ''}
            {allMonths ? ' · all months' : ''}
          </p>
        </div>
        <div className="flex items-center gap-1 self-start sm:self-auto">
          <MonthSwitcher month={month} onChange={setMonth} compact />
          <Button size="sm" onClick={() => openNew('expense')}>
            <Plus className="size-4" />
            Add
          </Button>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2 rounded-xl border border-border/80 bg-card p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search notes, category, amount…"
            aria-label="Search entries"
            className="h-9 pl-8"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as TypeFilter)}>
            <SelectTrigger className="h-9 w-[132px] text-xs" aria-label="Filter by type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="expense">Expenses</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="saving">Savings</SelectItem>
              <SelectItem value="refund">Refunds</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant={allMonths ? 'secondary' : 'ghost'}
            size="sm"
            className="h-9 text-xs"
            onClick={() => setAllMonths((value) => !value)}
            aria-pressed={allMonths}
          >
            All months
          </Button>
        </div>
      </div>

      {dueScheduled.length > 0 ? (
        <section className="mt-4 overflow-hidden rounded-xl border border-border/80 bg-card">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            onClick={() => setScheduledOpen((value) => !value)}
            aria-expanded={scheduledOpen}
          >
            <span className="flex items-center gap-2 text-xs font-medium">
              <CalendarClock className="size-3.5 text-primary" />
              Scheduled for {monthLabel(month)}
              <Badge variant="secondary" className="h-5 text-[11px] text-muted-foreground">
                {dueScheduled.filter((item) => item.status === 'postable').length} due
              </Badge>
            </span>
            <ChevronRight className={cn('size-4 text-muted-foreground transition-transform', scheduledOpen && 'rotate-90')} />
          </button>
          {scheduledOpen ? (
            <div className="border-t border-border/70 px-4 py-1">
              {dueScheduled.map((item) => {
                const category = data?.categories.find((entry) => entry.id === item.rule.categoryId)
                const skipped = item.status === 'skipped'
                return (
                  <div key={`${item.rule.id}-${item.month}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/50 py-2.5 last:border-0">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted/60 text-muted-foreground">
                        <CategoryIcon name={category?.icon} className="size-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className={cn('truncate text-xs', skipped && 'text-muted-foreground line-through')}>
                          {item.rule.label}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {shortDate(item.dueDate)} · {formatINR(item.amountPaise, { whole: true })} ·{' '}
                          {item.status === 'postable'
                            ? 'Posting is manual'
                            : item.status === 'upcoming'
                              ? 'Upcoming'
                              : 'Skipped'}
                        </p>
                      </div>
                    </div>
                    {skipped ? (
                      <Button size="sm" variant="ghost" className="h-8 text-[11px]" onClick={() => unskipScheduled(item.rule.id, month)}>
                        <Undo2 className="size-3" />
                        Unskip
                      </Button>
                    ) : item.status === 'postable' ? (
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="secondary" className="h-8 text-[11px]" onClick={() => skip(item)}>
                          Skip
                        </Button>
                        <Button size="sm" className="h-8 text-[11px]" onClick={() => post(item)}>
                          Post now
                        </Button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Due later</span>
                    )}
                  </div>
                )
              })}
              <p className="py-2 text-[11px] text-muted-foreground">
                Nothing posts automatically. You review each occurrence.
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="mt-5">
        {groups.length > 0 ? (
          <div className="space-y-6">
            {groups.map(([date, groupEntries]) => (
              <section key={date}>
                <div className="mb-1.5 flex items-baseline justify-between px-1">
                  <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {longDate(date)}
                  </h2>
                  <span className="font-data text-[11px] text-muted-foreground">
                    {groupEntries.length} {groupEntries.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
                  {groupEntries.map((entry) => {
                    const category = data?.categories.find((item) => item.id === entry.categoryId)
                    return (
                      <div
                        key={entry.id}
                        className="group flex min-h-[58px] items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-0 hover:bg-muted/20"
                      >
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
                          <EntryTypeIcon entry={entry} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-[13px] text-foreground">
                              {category?.name ?? 'Unknown category'}
                            </p>
                            {entry.type === 'refund' ? (
                              <span className="rounded border border-primary/20 bg-primary/5 px-1 py-px text-[11px] uppercase tracking-wide text-primary">Refund</span>
                            ) : null}
                            {entry.type === 'saving_adjustment' ? (
                              <span className="rounded border border-warning/20 bg-warning/5 px-1 py-px text-[11px] uppercase tracking-wide text-warning">Correction</span>
                            ) : null}
                            {entry.recurring ? (
                              <span className="rounded border border-border/70 px-1 py-px text-[11px] uppercase tracking-wide text-muted-foreground">Recurring</span>
                            ) : null}
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {entry.note || (entry.type === 'income' ? 'Income' : entry.type === 'saving' ? 'Transfer to savings' : 'Expense')}
                          </p>
                        </div>
                        <span className={cn('shrink-0 font-data text-[12px]', entryTone(entry))}>
                          {entryAmount(entry)}
                        </span>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground"
                            onClick={() => openEdit(entry)}
                            aria-label={`Edit ${category?.name ?? 'entry'}`}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteId(entry.id)}
                            aria-label={`Delete ${category?.name ?? 'entry'}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
            <Link
              to={`/plan?tab=recurring&m=${month}`}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Manage recurring items <ChevronRight className="size-3" />
            </Link>
          </div>
        ) : (
          <EmptyState
            title={allMonths || search ? 'Nothing matches' : 'No entries this month'}
            description={
              allMonths || search
                ? 'Try a different search or filter.'
                : 'Start with income, then move your savings first. Expenses come after.'
            }
            action={
              !allMonths && !search ? (
                <Button onClick={() => openNew('income')}>
                  <ArrowDownLeft className="size-4" />
                  Add income
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      <AlertDialog open={Boolean(deleteId)} onOpenChange={(open) => (!open ? setDeleteId(null) : undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `${deleteTarget.note || 'This entry'} (${formatINR(deleteTarget.amountPaise, { whole: true })}) will be removed from the ledger. You can add it again later.`
                : 'This entry will be removed.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive/15 text-destructive hover:bg-destructive/25"
              onClick={() => {
                if (deleteId) {
                  deleteEntry(deleteId)
                  toast.success('Entry deleted')
                  setDeleteId(null)
                  window.requestAnimationFrame(() => headingRef.current?.focus())
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
