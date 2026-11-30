import { useMemo, useState } from 'react'
import { ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react'
import { BrandMark } from '@/components/primitives/brand-mark'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SPLIT_PRESETS } from '@/domain/seed'
import {
  bpsToPercentages,
  percentagesToBps,
} from '@/domain/allocation'
import { formatINR, formatPercent, parseMaybeRupeeInput, parseRupeeInput } from '@/domain/money'
import { useAppStore } from '@/store/use-app-store'
import { cn } from '@/lib/utils'

const PRESETS = SPLIT_PRESETS

export function Onboarding() {
  const completeOnboarding = useAppStore((state) => state.completeOnboarding)
  const [income, setIncome] = useState('')
  const [preset, setPreset] = useState(PRESETS[0].id)
  const [percentages, setPercentages] = useState(() =>
    bpsToPercentages(PRESETS[0].splitBps),
  )
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [openingNeeds, setOpeningNeeds] = useState('')
  const [openingWants, setOpeningWants] = useState('')

  const incomePaise = parseRupeeInput(income)
  const percentageTotal =
    percentages.needs + percentages.wants + percentages.savings
  const customValid =
    percentageTotal === 100 &&
    percentages.needs >= 0 &&
    percentages.wants >= 0 &&
    percentages.savings >= 0
  const valid = Boolean(incomePaise) && customValid

  const split = useMemo(
    () =>
      percentagesToBps(
        percentages.needs,
        percentages.wants,
        percentages.savings,
      ),
    [percentages],
  )

  const preview = incomePaise
    ? {
        needs: Math.round((incomePaise * split.needs) / 10000),
        wants: Math.round((incomePaise * split.wants) / 10000),
        savings: Math.round((incomePaise * split.savings) / 10000),
      }
    : null

  function selectPreset(id: string) {
    const selected = PRESETS.find((item) => item.id === id)
    if (!selected) return
    setPreset(id)
    setPercentages(bpsToPercentages(selected.splitBps))
    setError(null)
  }

  function updatePercentage(key: 'needs' | 'wants' | 'savings', raw: string) {
    setPreset('custom')
    const value = raw === '' ? 0 : Math.max(0, Math.min(100, Number(raw)))
    setPercentages((current) => ({ ...current, [key]: value }))
    setError(null)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!incomePaise) {
      setError('Enter your monthly take-home, for example 75000.')
      return
    }
    if (!customValid) {
      setError('Your split needs to add up to 100%.')
      return
    }
    const openingNeedsPaise = parseMaybeRupeeInput(openingNeeds)
    const openingWantsPaise = parseMaybeRupeeInput(openingWants)
    if (openingNeedsPaise === null || openingWantsPaise === null) {
      setError('Opening spend must be a rupee amount, or left blank.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await completeOnboarding(incomePaise, split, {
        needsPaise: openingNeedsPaise,
        wantsPaise: openingWantsPaise,
      })
    } catch (submitError) {
      setSubmitting(false)
      setError(submitError instanceof Error ? submitError.message : 'Could not create your plan.')
    }
  }

  return (
    <main className="relative min-h-svh overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -top-32 hidden opacity-20 blur-[1px] sm:block"
      >
        <BrandMark size={520} />
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--surface-1),transparent_55%)]" />

      <div className="relative mx-auto grid min-h-svh max-w-6xl items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-16">
        <div className="max-w-md">
          <div className="flex items-center gap-3">
            <BrandMark size={38} />
            <div>
              <div className="text-lg font-semibold tracking-tight">Bachat</div>
              <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Monthly money, saved first
              </div>
            </div>
          </div>

          <h1 className="mt-14 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-balance sm:text-5xl">
            Save first.
            <br />
            <span className="text-muted-foreground">Spend what is left.</span>
          </h1>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Set the monthly income you plan around, choose a split, and Bachat
            will keep your savings reserved before it shows you what is safe to
            spend.
          </p>
          <div className="mt-8 space-y-3 border-t border-border/70 pt-5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-3.5 text-primary" />
              No account, no cloud, no analytics.
            </div>
            <div className="flex items-center gap-2">
              <Lock className="size-3.5 text-primary" />
              Your data stays in this browser. Export backups from Settings.
            </div>
            <div className="flex items-center gap-2">
              <Check className="size-3.5 text-primary" />
              Change income or split any month; nothing is locked in.
            </div>
          </div>
        </div>

        <form
          onSubmit={submit}
          className="relative rounded-2xl border border-border/80 bg-card/90 p-5 shadow-2xl shadow-black/20 backdrop-blur-sm sm:p-7"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              First month setup
            </p>
            <h2 className="text-xl font-semibold tracking-tight">What is your monthly income?</h2>
            <p className="text-xs text-muted-foreground">
              Use your take-home. You can adjust it for any month later.
            </p>
          </div>

          <div className="mt-6 space-y-2">
            <Label htmlFor="monthly-income" className="text-sm">
              Monthly take-home
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-muted-foreground">
                ₹
              </span>
              <Input
                id="monthly-income"
                value={income}
                onChange={(event) => {
                  setIncome(event.target.value)
                  setError(null)
                }}
                inputMode="decimal"
                autoComplete="off"
                placeholder="e.g. 75,000"
                className="h-12 pl-8 font-data text-lg tracking-tight"
                aria-describedby="income-help"
                aria-invalid={Boolean(error && !incomePaise)}
              />
            </div>
            <p id="income-help" className="text-[11px] text-muted-foreground">
              {incomePaise
                ? `That is ${formatINR(incomePaise, { whole: true })} a month.`
                : 'Any amount works. This is only the plan, not a fixed salary.'}
            </p>
          </div>

          <div className="mt-6 space-y-3">
            <div className="flex items-baseline justify-between">
              <Label>How should it be split?</Label>
              <span className="text-[11px] text-muted-foreground">Percentages</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {PRESETS.map((item) => {
                const selected = preset === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPreset(item.id)}
                    className={cn(
                      'rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'border-primary/40 bg-primary/10'
                        : 'border-border/80 bg-background/40 hover:bg-muted/50',
                    )}
                    aria-pressed={selected}
                  >
                    <span className="block text-xs font-medium">{item.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                      {item.description}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['needs', 'Needs'],
                  ['wants', 'Wants'],
                  ['savings', 'Savings'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={`split-${key}`} className="text-[11px] font-normal text-muted-foreground">
                    {label}
                  </Label>
                  <div className="relative">
                    <Input
                      id={`split-${key}`}
                      value={percentages[key]}
                      onChange={(event) => updatePercentage(key, event.target.value)}
                      inputMode="numeric"
                      type="number"
                      min={0}
                      max={100}
                      className="h-9 pr-7 font-data text-sm"
                      aria-invalid={!customValid}
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      %
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-md bg-muted/35 px-3 py-2 text-[11px]">
              <span className={customValid ? 'text-muted-foreground' : 'text-destructive'}>
                Total {formatPercent(percentageTotal / 100)}
              </span>
              {preview ? (
                <span className="font-data text-muted-foreground">
                  Save {formatINR(preview.savings, { whole: true })}
                </span>
              ) : null}
            </div>
          </div>

          {preview ? (
            <div className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border/70 bg-border/70">
              {(
                [
                  ['Needs', preview.needs, 'text-needs'],
                  ['Wants', preview.wants, 'text-wants'],
                  ['Savings', preview.savings, 'text-savings'],
                ] as const
              ).map(([label, amount, color]) => (
                <div key={label} className="bg-card px-3 py-2.5">
                  <div className="text-[11px] text-muted-foreground">{label}</div>
                  <div className={cn('mt-0.5 font-data text-sm', color)}>
                    {formatINR(amount, { whole: true })}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <details className="mt-4 rounded-lg border border-border/70 bg-background/20 px-3 py-2.5">
            <summary className="cursor-pointer list-none text-[11px] text-muted-foreground">
              Starting mid-month? Add what you already spent <span className="text-muted-foreground">(optional)</span>
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="opening-needs" className="text-[11px] font-normal text-muted-foreground">Needs so far</Label>
                <Input id="opening-needs" value={openingNeeds} onChange={(event) => { setOpeningNeeds(event.target.value); setError(null) }} inputMode="decimal" placeholder="0" className="h-8 font-data text-xs" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="opening-wants" className="text-[11px] font-normal text-muted-foreground">Wants so far</Label>
                <Input id="opening-wants" value={openingWants} onChange={(event) => { setOpeningWants(event.target.value); setError(null) }} inputMode="decimal" placeholder="0" className="h-8 font-data text-xs" />
              </div>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              This records one opening expense per bucket so safe-to-spend doesn&apos;t pretend earlier spending was free.
            </p>
          </details>

          {error ? (
            <p role="alert" className="mt-4 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            className="mt-6 h-11 w-full justify-between"
            disabled={!valid || submitting}
          >
            {submitting ? 'Creating your month…' : 'Create my month'}
            <ArrowRight className="size-4" />
          </Button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
            You can change this plan any time. Savings are reserved, not spent.
          </p>
        </form>
      </div>
    </main>
  )
}
