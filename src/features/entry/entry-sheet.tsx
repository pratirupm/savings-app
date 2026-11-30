import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, PiggyBank, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { CategoryIcon } from '@/components/primitives/category-icon'
import { useIsMobile } from '@/hooks/use-mobile'
import { useSelectedMonth } from '@/hooks/use-selected-month'
import { useAppStore } from '@/store/use-app-store'
import type { Entry, EntryType } from '@/domain/types'
import { formatINR, paiseToInputValue, parseRupeeInput } from '@/domain/money'
import { currentMonthKey, daysInMonthKey, todayISO } from '@/domain/dates'
import { cn } from '@/lib/utils'

type UiType = 'expense' | 'income' | 'saving'

const TYPE_META: Record<
  UiType,
  { label: string; icon: typeof ArrowUpRight; description: string }
> = {
  expense: {
    label: 'Expense',
    icon: ArrowUpRight,
    description: 'Money that leaves the plan.',
  },
  income: {
    label: 'Income',
    icon: ArrowDownLeft,
    description: 'Money received this month.',
  },
  saving: {
    label: 'Savings',
    icon: PiggyBank,
    description: 'Money moved to your future.',
  },
}

function uiTypeFor(entry: Entry): UiType {
  if (entry.type === 'income') return 'income'
  if (entry.type === 'saving' || entry.type === 'saving_adjustment') return 'saving'
  return 'expense'
}

function entryTypeFor(uiType: UiType, refund: boolean, adjustment: boolean): EntryType {
  if (uiType === 'income') return 'income'
  if (uiType === 'saving') return adjustment ? 'saving_adjustment' : 'saving'
  return refund ? 'refund' : 'expense'
}

export function EntrySheet() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { month: selectedMonth } = useSelectedMonth()
  const isMobile = useIsMobile()
  const data = useAppStore((state) => state.data)
  const addEntry = useAppStore((state) => state.addEntry)
  const updateEntry = useAppStore((state) => state.updateEntry)
  const deleteEntry = useAppStore((state) => state.deleteEntry)
  const status = useAppStore((state) => state.status)

  const newType = searchParams.get('new')
  const editId = searchParams.get('edit')
  const prefillAmount = searchParams.get('amountPaise')
  const prefillGoal = searchParams.get('goalId')
  const open = Boolean(newType || editId)

  const existing = useMemo(
    () => (editId ? data?.entries.find((entry) => entry.id === editId) : undefined),
    [data?.entries, editId],
  )

  const [uiType, setUiType] = useState<UiType>('expense')
  const [refund, setRefund] = useState(false)
  const [adjustment, setAdjustment] = useState(false)
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [goalId, setGoalId] = useState<string>('none')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const dateRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    if (existing) {
      setUiType(uiTypeFor(existing))
      setRefund(existing.type === 'refund')
      setAdjustment(existing.type === 'saving_adjustment')
      setAmount(paiseToInputValue(existing.amountPaise))
      setCategoryId(existing.categoryId)
      setGoalId(existing.goalId ?? 'none')
      setDate(existing.date)
      setNote(existing.note ?? '')
      setError(null)
      setDeleting(false)
      return
    }
    const initialType: UiType =
      newType === 'income' || newType === 'saving' ? newType : 'expense'
    setUiType(initialType)
    setRefund(false)
    setAdjustment(false)
    setAmount(prefillAmount ? paiseToInputValue(Number(prefillAmount)) : '')
    const defaultDay =
      selectedMonth === currentMonthKey()
        ? Math.min(new Date().getDate(), daysInMonthKey(selectedMonth))
        : 1
    setDate(
      `${selectedMonth}-${String(defaultDay).padStart(2, '0')}`,
    )
    setNote('')
    setGoalId(prefillGoal ?? 'none')
    setError(null)
    setDeleting(false)
    const firstCategory = data?.categories.find(
      (category) =>
        !category.archived &&
        (initialType === 'income'
          ? category.kind === 'income'
          : initialType === 'saving'
            ? category.kind === 'savings'
            : category.kind === 'needs' || category.kind === 'wants'),
    )
    setCategoryId(firstCategory?.id ?? '')
    // Only run when the sheet is opened for a different intent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId, newType, existing?.id, selectedMonth])

  if (!data) return null

  const amountPaise = parseRupeeInput(amount)
  const categories = data.categories.filter((category) => {
    if (category.archived && category.id !== categoryId) return false
    if (uiType === 'income') return category.kind === 'income'
    if (uiType === 'saving') return category.kind === 'savings'
    return category.kind === 'needs' || category.kind === 'wants'
  })
  const activeGoals = data.goals.filter((goal) => !goal.archived)

  function close() {
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    next.delete('edit')
    next.delete('amountPaise')
    next.delete('goalId')
    next.delete('categoryId')
    setSearchParams(next, { replace: true })
  }

  function selectType(nextType: UiType) {
    if (!data) return
    setUiType(nextType)
    setRefund(false)
    setAdjustment(false)
    setGoalId('none')
    const firstCategory = data.categories.find(
      (category) =>
        !category.archived &&
        (nextType === 'income'
          ? category.kind === 'income'
          : nextType === 'saving'
            ? category.kind === 'savings'
            : category.kind === 'needs' || category.kind === 'wants'),
    )
    setCategoryId(firstCategory?.id ?? '')
    setError(null)
  }

  function save() {
    if (status !== 'ready') {
      setError('Bachat is read-only until you reload the latest data.')
      return
    }
    if (!amountPaise) {
      setError('Enter an amount greater than zero.')
      return
    }
    if (!categoryId) {
      setError('Choose a category.')
      return
    }
    if (!date) {
      setError('Choose a date.')
      dateRef.current?.focus()
      return
    }
    const type = entryTypeFor(uiType, refund, adjustment)
    const payload = {
      type,
      amountPaise,
      date,
      categoryId,
      goalId: uiType === 'saving' && goalId !== 'none' ? goalId : null,
      note,
    }
    if (existing) {
      updateEntry(existing.id, payload)
      toast.success('Entry updated', {
        description: `${formatINR(amountPaise)} · ${uiType === 'saving' ? 'Savings' : uiType === 'income' ? 'Income' : 'Expense'}`,
      })
      close()
      return
    }
    addEntry(payload)
    toast.success('Entry saved', {
      description: `${formatINR(amountPaise)} · ${uiType === 'saving' ? 'Savings' : uiType === 'income' ? 'Income' : 'Expense'}`,
      action:
        uiType === 'income'
          ? {
              label: 'Pay yourself',
              onClick: () => {
                const next = new URLSearchParams(searchParams)
                next.delete('new')
                next.set('new', 'saving')
                setSearchParams(next)
              },
            }
          : undefined,
    })
    close()
  }

  function handleDelete() {
    if (!existing) return
    if (status !== 'ready') {
      setError('Bachat is read-only until you reload the latest data.')
      return
    }
    if (!deleting) {
      setDeleting(true)
      return
    }
    deleteEntry(existing.id)
    toast.success('Entry deleted', {
      description: existing.note || formatINR(existing.amountPaise),
    })
    close()
    window.requestAnimationFrame(() => document.getElementById('main-content')?.focus())
  }

  const TypeIcon = TYPE_META[uiType].icon

  return (
    <Sheet open={open} onOpenChange={(next) => (!next ? close() : undefined)}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={cn(
          'flex h-[92svh] flex-col gap-0 overflow-y-auto p-0 sm:h-full sm:max-w-[430px]',
          isMobile && 'rounded-t-2xl',
        )}
      >
        <SheetHeader className="border-b border-border/70 px-5 pb-4 pt-5 text-left">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            <TypeIcon className="size-3.5" />
            {existing ? 'Edit entry' : 'New entry'}
          </div>
          <SheetTitle className="text-xl">
            {existing ? 'Adjust the record' : 'Add to your month'}
          </SheetTitle>
          <SheetDescription>{TYPE_META[uiType].description}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 px-5 py-5">
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-border/70 bg-muted/30 p-1">
            {(Object.keys(TYPE_META) as UiType[]).map((type) => {
              const Icon = TYPE_META[type].icon
              const selected = uiType === type
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => selectType(type)}
                  aria-pressed={selected}
                  className={cn(
                    'flex min-h-9 items-center justify-center gap-1.5 rounded-md px-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                  {TYPE_META[type].label}
                </button>
              )
            })}
          </div>

          <div className="space-y-2">
            <Label htmlFor="entry-amount">Amount</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xl text-muted-foreground">
                ₹
              </span>
              <Input
                id="entry-amount"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  setError(null)
                }}
                inputMode="decimal"
                placeholder="0"
                autoFocus={!existing}
                aria-describedby="entry-amount-help"
                aria-invalid={Boolean(error && !amountPaise)}
                className="h-14 pl-8 font-data text-2xl tracking-tight"
              />
            </div>
            <p id="entry-amount-help" className="text-[11px] text-muted-foreground">
              {amountPaise ? formatINR(amountPaise) : 'Rupees. Commas and decimals are fine.'}
            </p>
          </div>

          {uiType === 'expense' ? (
            <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2.5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium">
                  <RotateCcw className="size-3.5 text-muted-foreground" />
                  Refund
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Lowers this category's spend. Never counts as income.
                </p>
              </div>
              <Switch checked={refund} onCheckedChange={setRefund} aria-label="Mark as refund" />
            </div>
          ) : null}

          {uiType === 'saving' ? (
            <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2.5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium">
                  <RotateCcw className="size-3.5 text-muted-foreground" />
                  Correction or withdrawal
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Subtracts from savings. Not an expense.
                </p>
              </div>
              <Switch
                checked={adjustment}
                onCheckedChange={setAdjustment}
                aria-label="Mark as savings correction"
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <Label>Category</Label>
            <div className="grid grid-cols-2 gap-1.5">
              {categories.map((category) => {
                const selected = category.id === categoryId
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setCategoryId(category.id)}
                    aria-pressed={selected}
                    className={cn(
                      'flex min-h-10 items-center gap-2 rounded-lg border px-3 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'border-primary/30 bg-primary/10 text-foreground'
                        : 'border-border/70 bg-background/30 text-muted-foreground hover:bg-muted/40 hover:text-foreground',
                    )}
                  >
                    <CategoryIcon name={category.icon} className="size-3.5 shrink-0" />
                    <span className="truncate">{category.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {uiType === 'saving' ? (
            <div className="space-y-2">
              <Label htmlFor="entry-goal">Goal (optional)</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger id="entry-goal" className="w-full">
                  <SelectValue placeholder="No goal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No goal</SelectItem>
                  {activeGoals.map((goal) => (
                    <SelectItem key={goal.id} value={goal.id}>
                      {goal.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="grid grid-cols-[1fr_1.1fr] gap-3">
            <div className="space-y-2">
              <Label htmlFor="entry-date">Date</Label>
              <Input
                id="entry-date"
                ref={dateRef}
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                disabled={Boolean(existing?.recurring)}
                className="h-10"
                aria-invalid={!date}
                aria-describedby={error ? 'entry-error' : undefined}
              />
              {existing?.recurring ? (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  The date is locked to its scheduled occurrence month. Edit the template for future months.
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="entry-note">Note</Label>
              <Textarea
                id="entry-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Optional"
                rows={1}
                className="min-h-10 resize-none"
                maxLength={500}
              />
            </div>
          </div>

          {uiType === 'income' ? (
            <div className="flex items-start gap-2 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
              <Badge variant="secondary" className="mt-0.5 shrink-0 border-primary/20 bg-primary/10 text-[11px] text-primary">
                Save first
              </Badge>
              After saving income, move your savings amount before spending the rest.
            </div>
          ) : null}

          {error ? (
            <p id="entry-error" role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <SheetFooter className="sticky bottom-0 border-t border-border/70 bg-background/95 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="flex w-full gap-2">
            {existing ? (
              <Button
                variant="destructive"
                type="button"
                onClick={handleDelete}
                className="shrink-0"
              >
                {deleting ? 'Confirm delete' : 'Delete'}
              </Button>
            ) : null}
            <Button className="flex-1" onClick={save} disabled={!amountPaise || !categoryId}>
              {existing ? 'Save changes' : 'Save entry'}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
