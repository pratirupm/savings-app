import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronRight,
  CircleAlert,
  PiggyBank,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { MonthSwitcher } from '@/components/primitives/month-switcher'
import { SplitRail } from '@/components/primitives/split-rail'
import { CategoryIcon } from '@/components/primitives/category-icon'
import { EmptyState } from '@/components/primitives/empty-state'
import { useSelectedMonth } from '@/hooks/use-selected-month'
import { useToday } from '@/hooks/use-today'
import { useAppStore } from '@/store/use-app-store'
import { buildMonthSummary, entriesForMonth } from '@/domain/budget'
import { spotlightGoal } from '@/domain/goals'
import { canPostScheduledItem, nextScheduledItem } from '@/domain/schedule'
import {
  addMonthsToKey,
  dateForMonthDay,
  isCurrentMonth,
  monthLabel,
  shortDate,
} from '@/domain/dates'
import { formatINR, formatPercent } from '@/domain/money'
import { format } from 'date-fns'
import type { Entry, MonthSummary, ScheduledItem } from '@/domain/types'
import { cn } from '@/lib/utils'

function amountClass(entry: Entry): string {
  if (entry.type === 'expense') return 'text-foreground'
  if (entry.type === 'income') return 'text-primary'
  if (entry.type === 'refund') return 'text-primary/80'
  if (entry.type === 'saving_adjustment') return 'text-warning'
  return 'text-primary'
}

function signedAmount(entry: Entry): string {
  const formatted = formatINR(entry.amountPaise, { whole: true })
  if (entry.type === 'expense') return `−${formatted}`
  if (entry.type === 'saving_adjustment') return `−${formatted}`
  return `+${formatted}`
}

function entryLabel(entry: Entry): string {
  if (entry.type === 'refund') return 'Refund'
  if (entry.type === 'saving_adjustment') return 'Savings correction'
  if (entry.type === 'income') return 'Income'
  if (entry.type === 'saving') return 'Savings'
  return 'Expense'
}

function RecentRow({ entry }: { entry: Entry }) {
  const data = useAppStore((state) => state.data)
  const category = data?.categories.find((item) => item.id === entry.categoryId)
  return (
    <div className="flex items-center gap-3 py-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
        <CategoryIcon name={category?.icon} className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[13px] text-foreground">{category?.name ?? 'Unknown'}</p>
          {entry.recurring ? (
            <span className="shrink-0 rounded border border-border/70 px-1 py-px text-[11px] uppercase tracking-wide text-muted-foreground">
              Auto
            </span>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-muted-foreground">
          {entry.note || entryLabel(entry)} · {shortDate(entry.date)}
        </p>
      </div>
      <span className={cn('shrink-0 font-data text-[12px]', amountClass(entry))}>
        {signedAmount(entry)}
      </span>
    </div>
  )
}

function NextPanel({
  summary,
  onPost,
}: {
  summary: MonthSummary
  onPost: (item: ScheduledItem) => void
}) {
  const data = useAppStore((state) => state.data)
  const goal = data ? spotlightGoal(data) : null
  const next = data ? nextScheduledItem(data, summary.month) : null
  const hasContent = Boolean(goal || next)

  return (
    <div className="flex flex-col rounded-xl border border-border/80 bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">What&apos;s next</h2>

      </div>

      {!hasContent ? (
        <div className="flex flex-1 flex-col justify-between gap-4 pt-5">
          <p className="text-sm text-muted-foreground">
            Nothing scheduled and no active goal. Your month is open.
          </p>
          <Link
            to={`/plan?tab=goals&m=${summary.month}`}
            className="inline-flex min-h-6 items-center text-xs text-primary underline-offset-4 hover:underline"
          >
            Create a goal
          </Link>
        </div>
      ) : null}

      {next ? (
        <div className="mt-4 rounded-lg border border-border/70 bg-background/25 p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                <CalendarClock className="size-3" />
                {next.status === 'upcoming' ? 'Upcoming' : next.status === 'postable' ? 'Due' : 'Preview'}
              </div>
              <p className="mt-1 truncate text-[13px] font-medium">{next.rule.label}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {shortDate(dateForMonthDay(next.month, next.rule.dayOfMonth))} ·{' '}
                {formatINR(next.amountPaise, { whole: true })}
              </p>
            </div>
            {next.status === 'postable' ? (
              <Button size="sm" variant="secondary" onClick={() => onPost(next)}>
                Post
              </Button>
            ) : (
              <Badge variant="secondary" className="text-[11px] font-normal text-muted-foreground">
                {next.status === 'upcoming' ? 'Later' : 'Preview'}
              </Badge>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Scheduled items never post automatically.
          </p>
        </div>
      ) : null}

      {goal ? (
        <div className={cn('mt-4', next && 'border-t border-border/70 pt-4')}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
              <Target className="size-3" />
              Goal
            </div>
            <Link
              to={`/plan?tab=goals&m=${summary.month}`}
              className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              View
            </Link>
          </div>
          <p className="mt-1 truncate text-[13px] font-medium">{goal.goal.name}</p>
          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="font-data">
              {formatINR(goal.progressPaise, { whole: true })} /{' '}
              {formatINR(goal.goal.targetPaise, { whole: true })}
            </span>
            <span className="font-data text-primary">{formatPercent(goal.percent)}</span>
          </div>
          <Progress value={(goal.percent ?? 0) * 100} className="mt-1.5 h-1.5" aria-label={`${goal.goal.name} progress`} />
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {goal.remainingPaise === 0
              ? 'Funded. Nicely done.'
              : `${formatINR(goal.remainingPaise, { whole: true })} to go`}
          </p>
        </div>
      ) : null}

      <Link
        to={`/plan?tab=recurring&m=${summary.month}`}
        className="mt-auto flex items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground hover:text-foreground"
      >
        Manage recurring items
        <ChevronRight className="size-3.5" />
      </Link>
    </div>
  )
}

export function MonthPage() {
  const { month, setMonth } = useSelectedMonth()
  const data = useAppStore((state) => state.data)
  const postScheduled = useAppStore((state) => state.postScheduled)
  const lastExport = useAppStore((state) => state.lastExport)
  const today = useToday()
  const [searchParams, setSearchParams] = useSearchParams()

  const summary = useMemo(
    () => (data ? buildMonthSummary(data, month, today) : null),
    [data, month, today],
  )
  const previousSummary = useMemo(
    () =>
      data
        ? buildMonthSummary(data, addMonthsToKey(month, -1), today)
        : null,
    [data, month, today],
  )
  const recent = useMemo(
    () => (data ? entriesForMonth(data, month).slice(0, 3) : []),
    [data, month],
  )

  if (!data || !summary) return null

  const plan = summary.plan
  const isCurrent = isCurrentMonth(month)
  const hasPlan = Boolean(plan)
  const savingsRatio = summary.savingsProgress
  const funded = summary.savingsDuePaise === 0 && summary.targets.savingsPaise > 0
  const prevMonth = addMonthsToKey(month, -1)
  const hasPreviousMonth =
    Boolean(data.plans[prevMonth]) || data.entries.some((entry) => entry.date.slice(0, 7) === prevMonth)
  const latestIncome = data.entries
    .filter((entry) => entry.type === 'income' && entry.date.slice(0, 7) === month)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0]
  const showPayday =
    isCurrent &&
    summary.hasIncome &&
    summary.savingsDuePaise > 0 &&
    latestIncome !== undefined &&
    format(new Date(latestIncome.createdAt), 'yyyy-MM-dd') === today

  function openEntry(type: 'expense' | 'income' | 'saving', amountPaise?: number) {
    const next = new URLSearchParams(searchParams)
    next.set('m', month)
    next.set('new', type)
    if (amountPaise !== undefined) next.set('amountPaise', String(amountPaise))
    setSearchParams(next)
  }

  function handlePost(item: ScheduledItem) {
    if (!data || !canPostScheduledItem(data, item)) {
      toast.error('This scheduled item cannot be posted. Check its category or goal.')
      return
    }
    postScheduled(item)
    toast.success('Scheduled item posted', {
      description: `${item.rule.label} · ${formatINR(item.amountPaise, { whole: true })}`,
    })
  }

  const canFundSavings = summary.paydayCtaPaise > 0
  const primaryLabel = !summary.hasIncome
    ? 'Add income'
    : summary.savingsDuePaise > 0 && canFundSavings
      ? `Pay yourself ${formatINR(summary.paydayCtaPaise, { whole: true })}`
      : 'Log an expense'
  const primaryAction = !summary.hasIncome
    ? () => openEntry('income')
    : summary.savingsDuePaise > 0 && canFundSavings
      ? () => openEntry('saving', summary.paydayCtaPaise)
      : () => openEntry('expense')

  const statusLabel = summary.isFutureMonth
    ? 'Plan preview'
    : !summary.hasIncome
      ? 'Waiting for income'
      : summary.needs.overspendPaise + summary.wants.overspendPaise > 0
        ? 'Over plan'
        : summary.savingsDuePaise > 0
          ? 'Savings needed'
          : 'On track'

  return (
    <div>
      <div className="sr-only" aria-live="polite">
        {monthLabel(month)}. {summary.hasIncome ? `Safe to spend ${formatINR(summary.safeToSpendPaise, { whole: true })}.` : 'No income recorded yet.'} Savings {formatINR(summary.savingsTotalPaise, { whole: true })} of {formatINR(summary.savings.targetPaise, { whole: true })}.
      </div>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" />
            Monthly view
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">
              {monthLabel(month)}
            </h1>
            {isCurrent ? (
              <Badge variant="secondary" className="h-5 text-[11px] font-normal text-muted-foreground">
                This month
              </Badge>
            ) : null}
            {summary.planIsDerived ? (
              <Link
                to={`/plan?tab=budget&m=${month}`}
                className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                using default plan
              </Link>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {plan ? (
              <>
                Plan {formatINR(plan.expectedIncomePaise, { whole: true })} · Received{' '}
                <span className={cn(summary.incomePaise > 0 ? 'text-foreground' : 'text-muted-foreground')}>
                  {formatINR(summary.incomePaise, { whole: true })}
                </span>
              </>
            ) : (
              'No monthly plan yet.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-1 self-start sm:self-auto">
          <MonthSwitcher month={month} onChange={setMonth} compact />
        </div>
      </div>

      {data.entries.length > 0 && !lastExport ? (
        <Link
          to={`/settings?m=${month}`}
          className="mt-4 flex items-center justify-between rounded-lg border border-warning/25 bg-warning/5 px-3 py-2 text-[11px] text-warning lg:hidden"
        >
          No backup yet. Export your data from Settings.
          <ChevronRight className="size-3.5" />
        </Link>
      ) : null}

      {!hasPlan ? (
        <div className="mt-6">
          <EmptyState
            title="Set this month's plan"
            description="Choose the income you plan around and how it splits between needs, wants, and savings. You can change it any month."
            action={
              <Button asChild>
                <Link to={`/plan?tab=budget&m=${month}`}>
                  Set a plan
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-4 lg:grid-cols-12">
            <section className="relative overflow-hidden rounded-xl border border-border/80 bg-card p-5 sm:p-6 lg:col-span-8">
              <div
                aria-hidden="true"
                className="hidden"
              />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <PiggyBank className="size-3.5" />
                    </span>
                    <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      {summary.hasIncome ? 'Safe to spend' : 'Your month'}
                    </span>
                    {showPayday ? (
                      <Badge className="h-5 border-primary/20 bg-primary/10 text-[11px] text-primary">
                        Payday
                      </Badge>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      'flex items-center gap-1.5 text-[11px]',
                      statusLabel === 'Over plan' ? 'text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        statusLabel === 'Over plan'
                          ? 'bg-destructive'
                          : statusLabel === 'On track'
                            ? 'bg-primary'
                            : 'bg-muted-foreground/60',
                      )}
                    />
                    {statusLabel}
                  </span>
                </div>

                {summary.hasIncome ? (
                  <div className="mt-5">
                    <div className="font-data text-[clamp(2.35rem,10.5vw,3.375rem)] leading-none tracking-[-0.05em] text-foreground">
                      {formatINR(summary.safeToSpendPaise, { whole: true })}
                    </div>
                    <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted-foreground">
                      {summary.isFutureMonth
                        ? 'Future month. Based on entries recorded so far.'
                        : summary.savingsDuePaise > 0
                          ? `after keeping ${formatINR(summary.savingsDuePaise, { whole: true })} for savings`
                          : summary.scheduledExpenseDuePaise > 0
                            ? `after ${formatINR(summary.scheduledExpenseDuePaise, { whole: true })} in scheduled bills`
                            : 'after savings and recorded spending'}
                      {summary.dailySafePaise !== null && summary.safeToSpendPaise > 0 && summary.daysLeftInMonth > 1 ? (
                        (
                          <>
                            {' '}· about{' '}
                            <span className="text-foreground">
                              {formatINR(summary.dailySafePaise, { whole: true })}/day
                            </span>{' '}
                            for {summary.daysLeftInMonth} days
                          </>
                        )
                      ) : null}
                    </p>
                  </div>
                ) : (
                  <div className="mt-5">
                    <div className="text-[26px] font-semibold tracking-[-0.03em] text-muted-foreground">
                      Add income to see what&apos;s safe.
                    </div>
                    <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted-foreground">
                      Savings are reserved first. Until income is recorded, Bachat will not
                      pretend a budget is spendable.
                    </p>
                  </div>
                )}

                <div className="mt-6 rounded-lg border border-border/70 bg-background/30 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <span className="size-1.5 rounded-full bg-primary" />
                      Savings
                      <span className="font-data text-foreground">
                        {formatINR(summary.savingsTotalPaise, { whole: true })}
                      </span>
                      <span className="text-muted-foreground">of</span>
                      <span className="font-data text-muted-foreground">
                        {formatINR(summary.savings.targetPaise, { whole: true })}
                      </span>
                    </div>
                    <span className="font-data text-[11px] text-muted-foreground">
                      {summary.savingsProgress !== null
                        ? formatPercent(summary.savingsProgress)
                        : '—'}
                    </span>
                  </div>
                  <Progress
                    value={Math.min(100, (savingsRatio ?? 0) * 100)}
                    className="mt-2 h-1.5"
                    aria-label="Savings progress against this month's target"
                  />
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[11px] text-muted-foreground">
                      {summary.targets.savingsPaise === 0
                        ? 'No savings target set for this month.'
                        : funded
                          ? 'Your savings target is covered. Extra savings still count.'
                          : 'The savings amount is reserved from safe-to-spend.'}
                    </p>
                    {summary.savingsDuePaise > 0 ? (
                      <span className="text-[11px] text-muted-foreground">Reserved from safe-to-spend</span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] text-primary">
                        <Check className="size-3" />
                        Savings secured
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Button onClick={primaryAction}>
                    <Plus className="size-4" />
                    {primaryLabel}
                  </Button>
                  {summary.hasIncome && summary.savingsDuePaise > 0 ? (
                    <Button variant="ghost" size="sm" onClick={() => openEntry('expense')}>
                      Add expense
                    </Button>
                  ) : null}
                </div>

                <div className="mt-5 flex flex-col gap-1 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <TrendingUp className="size-3" />
                    At plan pace: {formatINR(summary.annualProjectionPaise, { whole: true })}/year ·{' '}
                    {formatINR(summary.fiveYearProjectionPaise, { whole: true })} over 5 years.
                    <span className="text-muted-foreground">Excludes returns.</span>
                  </div>
                  <details className="group mt-1">
                    <summary className="cursor-pointer list-none text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                      How safe-to-spend is calculated
                    </summary>
                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 rounded-md bg-background/40 p-2.5 text-[11px] sm:grid-cols-4">
                      <div>
                        <dt className="text-muted-foreground">Received</dt>
                        <dd className="font-data text-foreground">{formatINR(summary.incomePaise, { whole: true })}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Spent</dt>
                        <dd className="font-data text-foreground">{formatINR(summary.expenseGrossPaise, { whole: true })}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Saved</dt>
                        <dd className="font-data text-foreground">{formatINR(summary.savingsTotalPaise, { whole: true })}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Bills still due</dt>
                        <dd className="font-data text-foreground">{formatINR(summary.scheduledExpenseDuePaise, { whole: true })}</dd>
                      </div>
                    </dl>
                    {summary.refundCreditPaise > 0 ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Includes a separate refund credit of {formatINR(summary.refundCreditPaise, { whole: true })}.
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Safe to spend is an estimate from recorded entries, not a bank balance.
                      Log purchases when you make them; don&apos;t log card bill payments as expenses.
                    </p>
                  </details>
                </div>
              </div>
            </section>

            <div className="self-start lg:col-span-4">
              <NextPanel summary={summary} onPost={handlePost} />
            </div>

            <section className="rounded-xl border border-border/80 bg-card p-5 lg:col-span-7">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-medium">Where the month goes</h2>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Dim track = plan · solid = actual
                  </p>
                </div>
                <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                  <Link to={`/plan?tab=budget&m=${month}`}>
                    Edit plan <ChevronRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
              <SplitRail summary={summary} className="mt-5" />
              <Separator className="my-4" />
              <div className="grid grid-cols-3 gap-3 text-[11px]">
                <div>
                  <p className="text-muted-foreground">Needs overspend</p>
                  <p className={cn('mt-0.5 font-data text-xs', summary.needs.overspendPaise > 0 ? 'text-destructive' : 'text-foreground')}>
                    {summary.needs.overspendPaise > 0
                      ? formatINR(summary.needs.overspendPaise, { whole: true })
                      : 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Wants overspend</p>
                  <p className={cn('mt-0.5 font-data text-xs', summary.wants.overspendPaise > 0 ? 'text-destructive' : 'text-foreground')}>
                    {summary.wants.overspendPaise > 0
                      ? formatINR(summary.wants.overspendPaise, { whole: true })
                      : 'None'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Plan headroom</p>
                  <p className={cn('mt-0.5 font-data text-xs', summary.budgetHeadroomPaise < 0 ? 'text-destructive' : 'text-foreground')}>
                    {summary.hasIncome
                      ? formatINR(summary.budgetHeadroomPaise, { whole: true, signed: summary.budgetHeadroomPaise > 0 })
                      : '—'}
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-border/80 bg-card p-5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-medium">Recent</h2>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {summary.hasIncome ? 'Latest entries this month' : 'No entries yet'}
                  </p>
                </div>
                <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                  <Link to={`/ledger?m=${month}`}>
                    Ledger <ChevronRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
              {recent.length > 0 ? (
                <div className="mt-3 divide-y divide-border/60">
                  {recent.map((entry) => (
                    <RecentRow key={entry.id} entry={entry} />
                  ))}
                </div>
              ) : (
                <div className="mt-5 flex min-h-28 flex-col items-start justify-center gap-2">
                  <p className="text-sm text-muted-foreground">
                    Start with your income, then make the first savings move.
                  </p>
                  <Button variant="secondary" size="sm" onClick={primaryAction}>
                    {primaryLabel}
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              )}
              {recent.length === 0 ? null : (
                <button
                  type="button"
                  className="mt-3 flex w-full items-center justify-between border-t border-border/60 pt-3 text-left text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() => openEntry('expense')}
                >
                  Log another entry
                  <Plus className="size-3.5" />
                </button>
              )}
            </section>
          </div>

          {previousSummary && previousSummary.isPastMonth && hasPreviousMonth ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/60 pt-4 text-[11px] text-muted-foreground">
              <CircleAlert className="size-3" />
              <span>
                Last month: saved{' '}
                <span className="font-data text-foreground/80">
                  {formatINR(previousSummary.savingsTotalPaise, { whole: true })}
                </span>
                {previousSummary.wants.overspendPaise > 0
                  ? ` · wants over by ${formatINR(previousSummary.wants.overspendPaise, { whole: true })}`
                  : previousSummary.wants.remainingPaise > 0
                    ? ` · ${formatINR(previousSummary.wants.remainingPaise, { whole: true })} wants unspent`
                    : ''}
              </span>
              <Link to={`/?m=${addMonthsToKey(month, -1)}`} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                Review {monthLabel(addMonthsToKey(month, -1))}
              </Link>
              <span className="hidden text-muted-foreground/40 sm:inline">·</span>
              <Link to={`/plan?tab=budget&m=${month}`} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                Adjust this month
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
