import type { ReactNode } from 'react'
import { BrandMark } from './brand-mark'
import { cn } from '@/lib/utils'

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string
  description: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'relative flex flex-col items-start gap-4 overflow-hidden rounded-xl border border-border/80 bg-card p-6 sm:p-8',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-8 opacity-[0.06]"
      >
        <BrandMark size={220} />
      </div>
      <div className="flex size-10 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
        <BrandMark size={22} />
      </div>
      <div className="max-w-md space-y-1.5">
        <h2 className="text-base font-medium text-foreground">{title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {action ? <div className="relative z-10">{action}</div> : null}
    </div>
  )
}
