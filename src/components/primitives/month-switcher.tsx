import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  addMonthsToKey,
  currentMonthKey,
  dateFromMonthKey,
  monthLabel,
} from '@/domain/dates'
import { cn } from '@/lib/utils'

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

export function MonthSwitcher({
  month,
  onChange,
  className,
  compact = false,
}: {
  month: string
  onChange: (month: string) => void
  className?: string
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [pickerYear, setPickerYear] = useState(Number(month.slice(0, 4)))
  const current = currentMonthKey()

  function move(offset: number) {
    onChange(addMonthsToKey(month, offset))
  }

  function choose(nextMonth: string) {
    onChange(nextMonth)
    setOpen(false)
  }

  const year = Number(month.slice(0, 4))

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        variant="ghost"
        size="icon"
        className="size-10 text-muted-foreground sm:size-9"
        onClick={() => move(-1)}
        aria-label="Previous month"
      >
        <ChevronLeft className="size-4" />
      </Button>

      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) setPickerYear(year)
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className={cn(
              'h-10 gap-2 px-2.5 text-sm font-medium sm:h-9',
              compact && 'w-10 justify-center px-0',
            )}
            aria-label={`Choose month, currently ${monthLabel(month)}`}
          >
            <CalendarDays className="size-3.5 text-muted-foreground" />
            {compact ? null : (
              <span className="min-w-[8.5rem] text-left">{monthLabel(month)}</span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-3" aria-label="Choose a month">
          <div className="mb-3 flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              onClick={() => setPickerYear((value) => value - 1)}
              aria-label="Previous year"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="font-data text-sm text-foreground">{pickerYear}</span>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              onClick={() => setPickerYear((value) => value + 1)}
              aria-label="Next year"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((label, index) => {
              const candidate = `${pickerYear}-${String(index + 1).padStart(2, '0')}`
              const selected = candidate === month
              const today = candidate === current
              return (
                <Button
                  key={candidate}
                  variant={selected ? 'secondary' : 'ghost'}
                  className={cn(
                    'h-9 justify-center text-sm',
                    today && !selected && 'text-primary',
                  )}
                  onClick={() => choose(candidate)}
                  aria-pressed={selected}
                >
                  {label}
                </Button>
              )
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-3">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => choose(addMonthsToKey(current, -1))}
            >
              Last month
            </Button>
            <Button variant="secondary" size="sm" onClick={() => choose(current)}>
              This month
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      <Button
        variant="ghost"
        size="icon"
        className="size-10 text-muted-foreground sm:size-9"
        onClick={() => move(1)}
        aria-label="Next month"
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  )
}

export function monthDate(month: string) {
  return dateFromMonthKey(month)
}
