import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowRight,
  CalendarClock,
  Pencil,
  Plus,
  Repeat2,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import { useAppStore, type GoalInput, type RuleInput } from '@/store/use-app-store'
import {
  allocateTargets,
  bpsToPercentages,
  percentagesToBps,
  isSplitValid,
} from '@/domain/allocation'
import { buildMonthSummary, planForMonth } from '@/domain/budget'
import { allGoalProgress, unassignedSavings } from '@/domain/goals'
import { getScheduledItems } from '@/domain/schedule'
import {
  formatINR,
  formatPercent,
  paiseToInputValue,
  parseMaybeRupeeInput,
  parseRupeeInput,
} from '@/domain/money'
import {
  isPastMonth,
  monthLabel,
  todayMonthKey,
  todayISO,
} from '@/domain/dates'
import type { Goal, RecurringRule, SplitBps } from '@/domain/types'
import { cn } from '@/lib/utils'

type PlanTab = 'budget' | 'recurring' | 'goals'

const DEFAULT_SPLIT: SplitBps = { needs: 4000, wants: 2000, savings: 4000 }

export function PlanPage() {
  const { month, setMonth } = useSelectedMonth()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const tab: PlanTab =
    rawTab === 'recurring' || rawTab === 'goals' ? rawTab : 'budget'

  function setTab(next: PlanTab) {
    const params = new URLSearchParams(searchParams)
    params.set('tab', next)
    params.set('m', month)
    setSearchParams(params, { replace: true })
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" />
            Your plan
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">Plan</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Set the month, keep the split honest, and review what repeats.
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          {tab === 'budget' ? <MonthSwitcher month={month} onChange={setMonth} compact /> : (
            <span className="text-xs text-muted-foreground">{monthLabel(month)}</span>
          )}
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link to={`/settings?m=${month}`}>
              Defaults <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(value) => setTab(value as PlanTab)} className="mt-6">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="budget" className="sm:flex-none">This month</TabsTrigger>
          <TabsTrigger value="recurring" className="sm:flex-none">Recurring</TabsTrigger>
          <TabsTrigger value="goals" className="sm:flex-none">Goals</TabsTrigger>
        </TabsList>
        <TabsContent value="budget" className="mt-4">
          <BudgetTab month={month} />
        </TabsContent>
        <TabsContent value="recurring" className="mt-4">
          <RecurringTab month={month} />
        </TabsContent>
        <TabsContent value="goals" className="mt-4">
          <GoalsTab month={month} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function BudgetTab({ month }: { month: string }) {
  const data = useAppStore((state) => state.data)
  const updatePlan = useAppStore((state) => state.updatePlan)
  const summary = data ? buildMonthSummary(data, month, todayISO()) : null
  const existing = data ? planForMonth(data, month).plan : null
  const stored = data?.plans[month]
  const locked = Boolean(stored && isPastMonth(month))
  const [editingPast, setEditingPast] = useState(false)
  const [income, setIncome] = useState('')
  const [split, setSplit] = useState(() => bpsToPercentages(existing?.splitBps ?? DEFAULT_SPLIT))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setIncome(existing ? paiseToInputValue(existing.expectedIncomePaise) : '')
    setSplit(bpsToPercentages(existing?.splitBps ?? DEFAULT_SPLIT))
    setError(null)
    setEditingPast(false)
    // The month/plan identity drives the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, existing?.updatedAt, existing?.expectedIncomePaise])

  if (!data || !summary) return null

  const incomePaise = parseRupeeInput(income)
  const splitBps = percentagesToBps(split.needs, split.wants, split.savings)
  const splitOk = isSplitValid(splitBps)
  const total = split.needs + split.wants + split.savings
  const allocation = incomePaise && splitOk ? allocateTargets(incomePaise, splitBps) : null
  const preview = allocation
    ? {
        needs: allocation.needsPaise,
        wants: allocation.wantsPaise,
        savings: allocation.savingsPaise,
      }
    : null

  if (locked && !editingPast) {
    return (
      <div className="rounded-xl border border-border/80 bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <CalendarClock className="size-3.5" />
              Frozen past plan
            </div>
            <h2 className="mt-2 text-lg font-medium">{monthLabel(month)} is closed for edits</h2>
            <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted-foreground">
              Historical targets stay stable while you correct entries. You can
              reopen the plan deliberately if a split was recorded wrong.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setEditingPast(true)}>
            Edit past plan
          </Button>
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {[
            ['Needs', summary.targets.needsPaise],
            ['Wants', summary.targets.wantsPaise],
            ['Savings', summary.targets.savingsPaise],
          ].map(([label, amount]) => (
            <div key={label} className="rounded-lg border border-border/70 bg-background/30 p-3">
              <div className="text-[11px] text-muted-foreground">{label}</div>
              <div className="mt-1 font-data text-sm">{formatINR(amount as number, { whole: true })}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  function save() {
    if (!incomePaise) {
      setError('Enter a planned monthly income.')
      return
    }
    if (!splitOk) {
      setError('Needs, wants, and savings must add up to 100%.')
      return
    }
    updatePlan(month, incomePaise, splitBps)
    setError(null)
    toast.success('Monthly plan saved', {
      description: `${monthLabel(month)} · ${formatINR(incomePaise, { whole: true })}`,
    })
    setEditingPast(false)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className="rounded-xl border border-border/80 bg-card p-5 sm:p-6 lg:col-span-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-medium">Plan for {monthLabel(month)}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              The plan is a commitment. Bonuses and actual income don&apos;t rewrite it.
            </p>
          </div>
          {stored ? (
            <Badge variant="secondary" className="text-[11px] font-normal text-muted-foreground">
              {lockingNow(month) ? 'Frozen' : 'Saved'}
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[11px] font-normal text-muted-foreground">
              Default
            </Badge>
          )}
        </div>

        <div className="mt-6 space-y-2">
          <Label htmlFor="plan-income">Planned monthly income</Label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">₹</span>
            <Input
              id="plan-income"
              value={income}
              onChange={(event) => {
                setIncome(event.target.value)
                setError(null)
              }}
              inputMode="decimal"
              placeholder="e.g. 75,000"
              className="h-12 pl-8 font-data text-lg"
              aria-invalid={Boolean(error && !incomePaise)}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {incomePaise ? formatINR(incomePaise, { whole: true }) : 'Use take-home, not gross CTC.'}
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <div className="flex items-baseline justify-between">
            <Label>Split</Label>
            <span className="text-[11px] text-muted-foreground">Must total 100%</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['needs', 'wants', 'savings'] as const).map((key) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`plan-${key}`} className="text-[11px] font-normal capitalize text-muted-foreground">
                  {key}
                </Label>
                <div className="relative">
                  <Input
                    id={`plan-${key}`}
                    type="number"
                    min={0}
                    max={100}
                    value={split[key]}
                    onChange={(event) => {
                      const value = event.target.value === '' ? 0 : Number(event.target.value)
                      setSplit((current) => ({ ...current, [key]: Math.max(0, Math.min(100, value)) }))
                      setError(null)
                    }}
                    className="h-9 pr-7 font-data text-sm"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">%</span>
                </div>
              </div>
            ))}
          </div>
          <div className={cn('flex items-center justify-between rounded-md px-3 py-2 text-[11px]', splitOk ? 'bg-muted/30 text-muted-foreground' : 'bg-destructive/10 text-destructive')}>
            <span>Total {formatPercent(total / 100)}</span>
            <span>{splitOk ? 'Valid split' : 'Needs to total 100%'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['Savings first', { needs: 40, wants: 20, savings: 40 }],
              ['Balanced', { needs: 50, wants: 30, savings: 20 }],
              ['Lean month', { needs: 60, wants: 20, savings: 20 }],
            ].map(([label, values]) => {
              const selected =
                split.needs === (values as typeof split).needs &&
                split.wants === (values as typeof split).wants &&
                split.savings === (values as typeof split).savings
              return (
                <Button
                  key={label as string}
                  type="button"
                  variant={selected ? 'secondary' : 'outline'}
                  size="sm"
                  className="h-8 text-[11px]"
                  aria-pressed={selected}
                  onClick={() => setSplit(values as typeof split)}
                >
                  {label as string}
                </Button>
              )
            })}
          </div>
        </div>

        {error ? <p role="alert" className="mt-4 text-xs text-destructive">{error}</p> : null}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={!incomePaise || !splitOk}>
            Save {monthLabel(month)} plan
          </Button>
          <span className="text-[11px] text-muted-foreground">
            New months use your default plan.
          </span>
        </div>
      </section>

      <section className="self-start rounded-xl border border-border/80 bg-card p-5 lg:col-span-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">What this makes</h2>
        </div>
        {preview ? (
          <>
            <div className="mt-4 space-y-3">
              {[
                ['Needs', preview.needs, 'var(--needs)'],
                ['Wants', preview.wants, 'var(--wants)'],
                ['Savings', preview.savings, 'var(--savings)'],
              ].map(([label, amount, color]) => (
                <div key={label as string}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <span className="size-1.5 rounded-full" style={{ background: color as string }} />
                      {label as string}
                    </span>
                    <span className="font-data text-foreground">{formatINR(amount as number, { whole: true })}</span>
                  </div>
                  <Progress
                    value={incomePaise ? ((amount as number) / incomePaise) * 100 : 0}
                    className="mt-1.5 h-1.5"
                    aria-label={`${label as string} share of planned income`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-lg border border-primary/15 bg-primary/5 p-3">
              <div className="flex items-center gap-2 text-[11px] text-primary">
                <TrendingUp className="size-3.5" />
                At plan pace
              </div>
              <p className="mt-1 font-data text-sm text-foreground">
                {formatINR((preview.savings) * 12, { whole: true })}/year
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatINR(preview.savings * 60, { whole: true })} over 5 years. Excludes returns.
              </p>
            </div>
          </>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">
            Add a valid income and split to see the monthly amounts.
          </p>
        )}
        <div className="mt-5 border-t border-border/60 pt-3">
          <Link to={`/settings?m=${month}`} className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            Change the default for new months
          </Link>
        </div>
      </section>
    </div>
  )
}

function lockingNow(month: string) {
  return isPastMonth(month)
}

function RecurringTab({ month }: { month: string }) {
  const data = useAppStore((state) => state.data)
  const toggleRule = useAppStore((state) => state.toggleRule)
  const deleteRule = useAppStore((state) => state.deleteRule)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<RecurringRule | undefined>()
  const [deleteTarget, setDeleteTarget] = useState<RecurringRule | undefined>()

  if (!data) return null
  const scheduled = getScheduledItems(data, month, todayISO())
  const dueCount = scheduled.filter((item) => item.status === 'postable').length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium">
            <Repeat2 className="size-3.5 text-primary" />
            Recurring templates
            {dueCount > 0 ? (
              <Badge variant="secondary" className="h-5 text-[11px] text-primary">{dueCount} due</Badge>
            ) : null}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Nothing posts automatically. Post or skip each occurrence in the Ledger.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link to={`/ledger?m=${month}`}>Open due queue</Link>
          </Button>
          <Button size="sm" onClick={() => { setEditing(undefined); setDialogOpen(true) }}>
            <Plus className="size-3.5" /> Add
          </Button>
        </div>
      </div>

      {data.recurringRules.length === 0 ? (
        <EmptyState
          title="No recurring items"
          description="Add salary, rent, or a monthly SIP. Each month Bachat will show it as a due item, never as a surprise entry."
          action={<Button onClick={() => setDialogOpen(true)}><Plus className="size-4" /> Add recurring item</Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
          {data.recurringRules.map((rule) => {
            const category = data.categories.find((item) => item.id === rule.categoryId)
            const goal = rule.goalId ? data.goals.find((item) => item.id === rule.goalId) : undefined
            return (
              <div key={rule.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/60 px-4 py-3 last:border-0">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
                  <CategoryIcon name={category?.icon} className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[13px] font-medium">{rule.label}</p>
                    <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{rule.type}</span>
                    {!rule.active ? <Badge variant="secondary" className="h-4 text-[11px] text-muted-foreground">Paused</Badge> : null}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Day {rule.dayOfMonth} · {formatINR(rule.amountPaise, { whole: true })} · {category?.name ?? 'Archived category'}
                    {goal ? ` · ${goal.name}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={() => toggleRule(rule.id)} aria-label={rule.active ? 'Pause rule' : 'Resume rule'}>
                    <Repeat2 className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={() => { setEditing(rule); setDialogOpen(true) }} aria-label="Edit rule">
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => setDeleteTarget(rule)} aria-label="Delete rule">
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <RuleDialog
        open={dialogOpen}
        onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditing(undefined) }}
        month={month}
        editing={editing}
      />

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this recurring template?</DialogTitle>
            <DialogDescription>
              Entries already posted stay in the ledger. The template stops appearing in future months.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(undefined)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleteTarget) {
                  deleteRule(deleteTarget.id)
                  toast.success('Recurring template deleted')
                  setDeleteTarget(undefined)
                }
              }}
            >
              Delete template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RuleDialog({
  open,
  onOpenChange,
  month,
  editing,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  month: string
  editing?: RecurringRule
}) {
  const data = useAppStore((state) => state.data)
  const addRule = useAppStore((state) => state.addRule)
  const updateRule = useAppStore((state) => state.updateRule)
  const [label, setLabel] = useState('')
  const [type, setType] = useState<RecurringRule['type']>('expense')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [goalId, setGoalId] = useState('none')
  const [day, setDay] = useState('1')
  const [startMonth, setStartMonth] = useState(month)
  const [endMonth, setEndMonth] = useState('')
  const [active, setActive] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    if (editing) {
      setLabel(editing.label)
      setType(editing.type)
      setAmount(paiseToInputValue(editing.amountPaise))
      setCategoryId(editing.categoryId)
      setGoalId(editing.goalId ?? 'none')
      setDay(String(editing.dayOfMonth))
      setStartMonth(editing.startMonth)
      setEndMonth(editing.endMonth ?? '')
      setActive(editing.active)
      setError(null)
      return
    }
    setLabel('')
    setType('expense')
    setAmount('')
    setDay('1')
    setStartMonth(month)
    setEndMonth('')
    setActive(true)
    setError(null)
    const first = data?.categories.find((category) => !category.archived && (category.kind === 'needs' || category.kind === 'wants'))
    setCategoryId(first?.id ?? '')
    setGoalId('none')
  }, [open, editing, data?.categories, month])

  if (!data) return null
  const amountPaise = parseRupeeInput(amount)
  const categories = data.categories.filter((category) => {
    if (category.archived && category.id !== categoryId) return false
    if (type === 'income') return category.kind === 'income'
    if (type === 'saving') return category.kind === 'savings'
    return category.kind === 'needs' || category.kind === 'wants'
  })
  const goals = data.goals.filter((goal) => !goal.archived)

  function changeType(next: RecurringRule['type']) {
    setType(next)
    setGoalId('none')
    const first = data?.categories.find((category) =>
      !category.archived &&
      (next === 'income' ? category.kind === 'income' : next === 'saving' ? category.kind === 'savings' : category.kind === 'needs' || category.kind === 'wants'),
    )
    setCategoryId(first?.id ?? '')
  }

  function save() {
    if (!label.trim()) { setError('Give this item a name.'); return }
    if (!amountPaise) { setError('Enter an amount greater than zero.'); return }
    if (!categoryId) { setError('Choose a category.'); return }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth)) { setError('Use a start month like 2026-11.'); return }
    if (endMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)) { setError('Use an end month like 2027-03, or leave it blank.'); return }
    if (endMonth && endMonth < startMonth) { setError('The end month cannot be before the start month.'); return }
    if (label.trim().length > 120) { setError('Keep the name under 120 characters.'); return }
    const dayNumber = Math.max(1, Math.min(31, Math.trunc(Number(day) || 1)))
    const payload: RuleInput = {
      label,
      type,
      amountPaise,
      categoryId,
      goalId: type === 'saving' && goalId !== 'none' ? goalId : null,
      dayOfMonth: dayNumber,
      startMonth,
      endMonth: endMonth || null,
      active,
    }
    if (editing) {
      updateRule(editing.id, payload)
      toast.success('Recurring template updated')
    } else {
      addRule(payload)
      toast.success('Recurring template added')
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit recurring item' : 'New recurring item'}</DialogTitle>
          <DialogDescription>
            This is a template. It appears in the Ledger as a due item and never posts on its own.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-border/70 bg-muted/30 p-1">
            {(['expense', 'income', 'saving'] as const).map((value) => (
              <button key={value} type="button" onClick={() => changeType(value)} className={cn('min-h-9 rounded-md text-xs capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', type === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')} aria-pressed={type === value}>
                {value === 'saving' ? 'Savings' : value}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rule-label">Name</Label>
            <Input id="rule-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Rent, salary, SIP…" maxLength={120} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rule-amount">Amount</Label>
              <Input id="rule-amount" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0" className="font-data" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-day">Day of month</Label>
              <Input id="rule-day" type="number" min={1} max={31} value={day} onChange={(event) => setDay(event.target.value)} className="font-data" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="w-full" aria-label="Category"><SelectValue placeholder="Choose a category" /></SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {type === 'saving' ? (
            <div className="space-y-1.5">
              <Label>Goal (optional)</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger className="w-full" aria-label="Goal"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No goal</SelectItem>
                  {goals.map((goal) => <SelectItem key={goal.id} value={goal.id}>{goal.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rule-start">Start month</Label>
              <Input id="rule-start" value={startMonth} onChange={(event) => setStartMonth(event.target.value)} placeholder="2026-11" className="font-data" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rule-end">End month (optional)</Label>
              <Input id="rule-end" value={endMonth} onChange={(event) => setEndMonth(event.target.value)} placeholder="Leave blank" className="font-data" />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2.5">
            <div>
              <p className="text-xs font-medium">Active</p>
              <p className="text-[11px] text-muted-foreground">Paused templates stay out of the due queue.</p>
            </div>
            <Switch checked={active} onCheckedChange={setActive} aria-label="Active recurring template" />
          </div>
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>{editing ? 'Save changes' : 'Add recurring item'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function GoalsTab({ month }: { month: string }) {
  const data = useAppStore((state) => state.data)
  const archiveGoal = useAppStore((state) => state.archiveGoal)
  const unarchiveGoal = useAppStore((state) => state.unarchiveGoal)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Goal | undefined>()
  const [searchParams, setSearchParams] = useSearchParams()

  if (!data) return null
  const goals = allGoalProgress(data)
  const unassigned = unassignedSavings(data)

  function addContribution(goal: Goal) {
    const params = new URLSearchParams(searchParams)
    params.set('m', month)
    params.set('new', 'saving')
    params.set('goalId', goal.id)
    const progress = goals.find((item) => item.goal.id === goal.id)
    if (progress?.requiredMonthlyPaise) params.set('amountPaise', String(progress.requiredMonthlyPaise))
    setSearchParams(params)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-medium"><Target className="size-3.5 text-primary" /> Savings goals</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Contributions are ordinary savings entries tagged to a goal. Opening balances stay separate from this month&apos;s savings.
          </p>
        </div>
        <Button size="sm" onClick={() => { setEditing(undefined); setDialogOpen(true) }}>
          <Plus className="size-3.5" /> New goal
        </Button>
      </div>

      {unassigned > 0 ? (
        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-[11px]">
          <span className="text-muted-foreground">Unassigned savings across goals</span>
          <span className="font-data text-foreground">{formatINR(unassigned, { whole: true })}</span>
        </div>
      ) : null}

      {goals.length === 0 ? (
        <EmptyState
          title="Give your savings a destination"
          description="Create an emergency fund or a trip goal, then tag savings entries to it. The money is still one pool."
          action={<Button onClick={() => setDialogOpen(true)}><Plus className="size-4" /> Create a goal</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {goals.map(({ goal, progressPaise, remainingPaise, percent, requiredMonthlyPaise, status }) => (
            <div key={goal.id} className="rounded-xl border border-border/80 bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{goal.name}</p>
                    {goal.archived ? <Badge variant="secondary" className="h-4 text-[11px]">Archived</Badge> : null}
                    {status === 'overdue' ? <Badge variant="secondary" className="h-4 text-[11px] text-destructive">Overdue</Badge> : null}
                    {status === 'overfunded' ? <Badge variant="secondary" className="h-4 text-[11px] text-primary">Overfunded</Badge> : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {goal.targetMonth ? `Target ${monthLabel(goal.targetMonth)}` : 'No target date'}
                    {goal.openingPaise > 0 ? ` · opening ${formatINR(goal.openingPaise, { whole: true })}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  {!goal.archived ? (
                    <>
                      <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={() => { setEditing(goal); setDialogOpen(true) }} aria-label="Edit goal">
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={() => { archiveGoal(goal.id); toast.success('Goal archived') }} aria-label="Archive goal">
                        <Archive className="size-3.5" />
                      </Button>
                    </>
                  ) : (
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground" onClick={() => { unarchiveGoal(goal.id); toast.success('Goal restored') }}>
                      Restore
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-end justify-between">
                <div className="font-data text-lg">{formatINR(progressPaise, { whole: true })}</div>
                <div className="text-[11px] text-muted-foreground">of {formatINR(goal.targetPaise, { whole: true })}</div>
              </div>
              <Progress value={Math.min(100, (percent ?? 0) * 100)} className="mt-2 h-1.5" aria-label={`${goal.name} progress`} />
              <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{formatPercent(percent)}</span>
                <span>{remainingPaise === 0 ? 'Funded' : `${formatINR(remainingPaise, { whole: true })} to go`}</span>
              </div>
              {!goal.archived ? (
                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="text-[11px] text-muted-foreground">
                    {requiredMonthlyPaise && requiredMonthlyPaise > 0
                      ? `${formatINR(requiredMonthlyPaise, { whole: true })}/mo needed`
                      : remainingPaise === 0
                        ? 'Complete'
                        : 'Add a target date for a monthly pace'}
                  </span>
                  <Button size="sm" variant="secondary" className="h-7 text-[11px]" onClick={() => addContribution(goal)}>
                    Add contribution
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <GoalDialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditing(undefined) }} editing={editing} />
    </div>
  )
}

function GoalDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (open: boolean) => void; editing?: Goal }) {
  const addGoal = useAppStore((state) => state.addGoal)
  const updateGoal = useAppStore((state) => state.updateGoal)
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [opening, setOpening] = useState('')
  const [targetMonth, setTargetMonth] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    if (editing) {
      setName(editing.name)
      setTarget(paiseToInputValue(editing.targetPaise))
      setOpening(paiseToInputValue(editing.openingPaise))
      setTargetMonth(editing.targetMonth ?? '')
      setNote(editing.note ?? '')
    } else {
      setName('')
      setTarget('')
      setOpening('')
      setTargetMonth('')
      setNote('')
    }
    setError(null)
  }, [open, editing])

  const targetPaise = parseRupeeInput(target)
  const openingPaise = parseMaybeRupeeInput(opening)

  function save() {
    if (!name.trim()) { setError('Name the goal.'); return }
    if (!targetPaise) { setError('Set a target greater than zero.'); return }
    if (openingPaise === null) { setError('Opening balance must be a number.'); return }
    if (targetMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)) { setError('Use a target month like 2027-03, or leave it blank.'); return }
    const payload: GoalInput = {
      name,
      targetPaise,
      targetMonth: targetMonth || null,
      openingPaise,
      note,
    }
    if (editing) { updateGoal(editing.id, payload); toast.success('Goal updated') }
    else { addGoal(payload); toast.success('Goal created') }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit goal' : 'New savings goal'}</DialogTitle>
          <DialogDescription>
            Opening balance is money already saved before Bachat. It doesn&apos;t count as this month&apos;s savings.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="goal-name">Name</Label>
            <Input id="goal-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Emergency fund, Japan trip…" maxLength={120} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="goal-target">Target</Label>
              <Input id="goal-target" value={target} onChange={(event) => setTarget(event.target.value)} inputMode="decimal" placeholder="0" className="font-data" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-opening">Already saved</Label>
              <Input id="goal-opening" value={opening} onChange={(event) => setOpening(event.target.value)} inputMode="decimal" placeholder="0" className="font-data" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-target-month">Target month (optional)</Label>
            <Input id="goal-target-month" value={targetMonth} onChange={(event) => setTargetMonth(event.target.value)} placeholder={`e.g. ${todayMonthKey().slice(0, 4)}-12`} className="font-data" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-note">Note (optional)</Label>
            <Input id="goal-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why this matters" maxLength={500} />
          </div>
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>{editing ? 'Save changes' : 'Create goal'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
