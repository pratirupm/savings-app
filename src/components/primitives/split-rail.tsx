import type { MonthSummary } from '@/domain/types'
import { formatINR } from '@/domain/money'
import { cn } from '@/lib/utils'

type Segment = {
  key: 'needs' | 'wants' | 'savings'
  label: string
  target: number
  actual: number
  bps: number
  color: string
  ratio: number
}

export function SplitRail({
  summary,
  className,
  onOpenBucket,
}: {
  summary: MonthSummary
  className?: string
  onOpenBucket?: (bucket: 'needs' | 'wants' | 'savings') => void
}) {
  const segments: Segment[] = [
    {
      key: 'needs',
      label: 'Needs',
      target: summary.needs.targetPaise,
      actual: summary.needs.spentPaise,
      bps: summary.targets.splitBps.needs,
      color: 'var(--needs)',
      ratio:
        summary.needs.targetPaise > 0
          ? summary.needs.spentPaise / summary.needs.targetPaise
          : 0,
    },
    {
      key: 'wants',
      label: 'Wants',
      target: summary.wants.targetPaise,
      actual: summary.wants.spentPaise,
      bps: summary.targets.splitBps.wants,
      color: 'var(--wants)',
      ratio:
        summary.wants.targetPaise > 0
          ? summary.wants.spentPaise / summary.wants.targetPaise
          : 0,
    },
    {
      key: 'savings',
      label: 'Savings',
      target: summary.savings.targetPaise,
      actual: summary.savingsTotalPaise,
      bps: summary.targets.splitBps.savings,
      color: 'var(--savings)',
      ratio:
        summary.savings.targetPaise > 0
          ? summary.savingsTotalPaise / summary.savings.targetPaise
          : 0,
    },
  ]

  const hasPlan = summary.targets.totalPaise > 0
  const totalBps = hasPlan
    ? summary.targets.splitBps.needs +
      summary.targets.splitBps.wants +
      summary.targets.splitBps.savings
    : 0

  if (!hasPlan) {
    return (
      <div className={cn('space-y-3', className)}>
        <div className="flex h-3 overflow-hidden rounded-full border border-border/70 bg-muted/60">
          <div className="h-full flex-1 bg-muted" />
        </div>
        <p className="text-xs text-muted-foreground">
          Set a monthly plan to see how your money is split.
        </p>
      </div>
    )
  }

  return (
    <div className={cn('space-y-4', className)}>
      <div
        aria-hidden="true"
        className="flex h-3 gap-1 overflow-hidden rounded-full border border-border/70 bg-muted/50"
      >
        {segments.map((segment) => {
          const width = totalBps > 0 ? (segment.bps / totalBps) * 100 : 100 / 3
          const fill = Math.min(1, Math.max(0, segment.ratio))
          const overflow = segment.ratio > 1
          return (
            <div
              key={segment.key}
              className="relative h-full min-w-[3px] overflow-hidden rounded-full"
              style={{
                width: `${width}%`,
                backgroundColor: `color-mix(in oklch, ${segment.color} 18%, transparent)`,
              }}
            >
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-500 ease-out',
                  overflow && 'opacity-90',
                )}
                style={{
                  width: `${fill * 100}%`,
                  backgroundColor: segment.color,
                  backgroundImage: overflow
                    ? 'repeating-linear-gradient(135deg, transparent 0 3px, color-mix(in oklch, var(--background) 55%, transparent) 3px 5px)'
                    : undefined,
                }}
              />
            </div>
          )
        })}
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {segments.map((segment) => {
          const over = segment.key !== 'savings' && segment.actual > segment.target
          const value =
            segment.key === 'savings'
              ? `${formatINR(segment.actual, { whole: true })}`
              : `${formatINR(segment.actual, { whole: true })} / ${formatINR(segment.target, { whole: true })}`
          return (
            <div key={segment.key} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: segment.color }}
                />
                {segment.label}
                <span className="font-data text-[10px] text-muted-foreground/70">
                  {Math.round(segment.bps / 100)}%
                </span>
              </dt>
              <dd
                className={cn(
                  'mt-1 truncate font-data text-[12px] tabular-nums text-foreground sm:text-[13px]',
                  over && 'text-destructive',
                )}
                title={value}
              >
                {value}
              </dd>
              {segment.key !== 'savings' ? (
                <dd className="mt-0.5 truncate text-[10px] text-muted-foreground">
                  {over
                    ? `${formatINR(segment.actual - segment.target, { whole: true })} over`
                    : `${formatINR(segment.target - segment.actual, { whole: true })} left`}
                </dd>
              ) : (
                <dd className="mt-0.5 truncate text-[10px] text-muted-foreground">
                  {segment.ratio >= 1
                    ? segment.actual > segment.target
                      ? `${formatINR(segment.actual - segment.target, { whole: true })} extra`
                      : 'Target met'
                    : `${formatINR(segment.target - segment.actual, { whole: true })} to go`}
                </dd>
              )}
              {onOpenBucket ? (
                <button
                  type="button"
                  className="mt-1 text-[10px] text-muted-foreground underline decoration-border/70 underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  onClick={() => onOpenBucket(segment.key)}
                >
                  View entries
                </button>
              ) : null}
            </div>
          )
        })}
      </dl>

      {summary.refundCreditPaise > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          Refund credit {formatINR(summary.refundCreditPaise, { whole: true })} · kept
          separate from budget headroom
        </p>
      ) : null}
    </div>
  )
}
