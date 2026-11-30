import { useEffect } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarRange,
  CircleHelp,
  Plus,
  ReceiptText,
  Settings2,
  Target,
  WifiOff,
} from 'lucide-react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { BrandMark } from '@/components/primitives/brand-mark'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store/use-app-store'
import { useSelectedMonth } from '@/hooks/use-selected-month'
import { cn } from '@/lib/utils'
import { MonthPage } from '@/features/month/month-page'
import { LedgerPage } from '@/features/ledger/ledger-page'
import { PlanPage } from '@/features/plan/plan-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { EntrySheet } from '@/features/entry/entry-sheet'

const NAV = [
  { label: 'Month', path: '/', icon: CalendarRange },
  { label: 'Ledger', path: '/ledger', icon: ReceiptText },
  { label: 'Plan', path: '/plan', icon: Target },
  { label: 'Settings', path: '/settings', icon: Settings2 },
]

function useMonthPath() {
  const { month, searchParams } = useSelectedMonth()
  return {
    month,
    searchParams,
    href(path: string) {
      return `${path}?m=${encodeURIComponent(month)}`
    },
  }
}

function BackupChip() {
  const lastExport = useAppStore((state) => state.lastExport)
  const revision = useAppStore((state) => state.meta?.revision ?? 0)
  const days = lastExport
    ? Math.max(0, differenceInCalendarDays(new Date(), parseISO(lastExport.at)))
    : null
  const stale = !lastExport || (days !== null && days >= 30) || (lastExport && lastExport.revision < revision)

  return (
    <div className="px-2.5 pb-1 pt-3">
      <div
        className={cn(
          'rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed',
          stale
            ? 'border-warning/25 bg-warning/5 text-warning/90'
            : 'border-border/70 bg-muted/30 text-muted-foreground',
        )}
      >
        {lastExport ? (
          <>
            <span className="font-medium text-foreground/90">Backup</span>{' '}
            {stale ? 'is due' : 'is current'}
            <span className="block text-[11px] opacity-80">
              Last export {days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`}
            </span>
          </>
        ) : (
          <>
            <span className="font-medium text-foreground/90">No backup yet</span>
            <span className="block text-[11px] opacity-80">Export from Settings</span>
          </>
        )}
      </div>
    </div>
  )
}

export function AppShell() {
  const { month, href } = useMonthPath()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const status = useAppStore((state) => state.status)
  const error = useAppStore((state) => state.error)
  const dismissConflict = useAppStore((state) => state.dismissConflict)
  const retrySave = useAppStore((state) => state.retrySave)
  const dirty = useAppStore((state) => state.dirty)
  const readOnly = status === 'conflict' || status === 'readonly'

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    const titles: Record<string, string> = {
      '/': 'Month',
      '/ledger': 'Ledger',
      '/plan': 'Plan',
      '/settings': 'Settings',
    }
    document.title = `${titles[location.pathname] ?? 'Bachat'} · Bachat`
    const main = document.getElementById('main-content')
    main?.focus({ preventScroll: true })
  }, [location.pathname])

  function openEntry(type: 'expense' | 'income' | 'saving' = 'expense') {
    const next = new URLSearchParams(searchParams)
    next.set('m', month)
    next.set('new', type)
    setSearchParams(next)
  }

  return (
    <div className="min-h-svh bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-border/70 bg-sidebar lg:flex">
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-5">
          <BrandMark size={30} />
          <div className="leading-none">
            <div className="text-[15px] font-semibold tracking-tight">Bachat</div>
            <div className="mt-1 text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Save first
            </div>
          </div>
        </div>

        <div className="px-3 pt-3">
          <Button className="w-full justify-start gap-2" disabled={readOnly} onClick={() => openEntry('expense')}>
            <Plus className="size-4" />
            Add entry
          </Button>
        </div>

        <nav aria-label="Primary" className="mt-6 flex flex-col gap-0.5 px-2.5">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.path}
                to={href(item.path)}
                end={item.path === '/'}
                className={({ isActive }) =>
                  cn(
                    'group relative flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors',
                    isActive
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="absolute -left-2.5 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-primary"
                      />
                    ) : null}
                    <Icon className="size-4" />
                    {item.label}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="mt-auto">
          <BackupChip />
          <div className="flex items-center gap-2 px-4 py-3 text-[11px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary/70" />
            Local · private · offline
          </div>
        </div>
      </aside>

      <div className="lg:pl-[232px]">
        <header className="sticky top-[env(safe-area-inset-top)] z-30 flex h-14 items-center justify-between border-b border-border/60 bg-background/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:hidden">
          <div className="flex items-center gap-2">
            <BrandMark size={24} />
            <span className="text-sm font-semibold tracking-tight">Bachat</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-10 text-muted-foreground"
            onClick={() => navigate(href('/settings'))}
            aria-label="Settings and data"
          >
            <Settings2 className="size-4" />
          </Button>
        </header>

        {status === 'conflict' ? (
          <div role="alert" className="border-b border-warning/25 bg-warning/10 px-4 py-2.5 text-sm text-warning">
            <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-3 gap-y-1">
              <span>Data changed in another tab. This tab is read-only until you reload.</span>
              <Button variant="outline" size="sm" onClick={() => void dismissConflict()}>
                Reload latest
              </Button>
            </div>
          </div>
        ) : null}

        {status === 'readonly' ? (
          <div role="alert" className="border-b border-border bg-muted/30 px-4 py-2.5 text-sm text-muted-foreground">
            <div className="mx-auto flex max-w-[1180px] items-center gap-2">
              <CircleHelp className="size-4" />
              {error ?? 'This document is read-only.'}
            </div>
          </div>
        ) : null}

        {dirty && status === 'ready' ? (
          <div className="sr-only" aria-live="polite">
            Saving changes.
          </div>
        ) : null}

        {error && status !== 'conflict' && status !== 'readonly' ? (
          <div role="alert" className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-sm text-destructive">
            <div className="mx-auto flex max-w-[1180px] items-center gap-3">
              <span>{error}</span>
              <Button variant="link" size="sm" className="h-auto px-0 text-destructive" onClick={retrySave}>
                Retry save
              </Button>
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          aria-label="Page content"
          tabIndex={-1}
          className={cn(
            'mx-auto w-full max-w-[1180px] px-4 pb-28 pt-5 outline-none sm:px-6 lg:px-8 lg:pb-12 lg:pt-7',
            readOnly && 'pointer-events-none select-none opacity-60',
          )}
        >
          <Routes>
            <Route path="/" element={<MonthPage />} />
            <Route path="/ledger" element={<LedgerPage />} />
            <Route path="/plan" element={<PlanPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to={href('/')} replace />} />
          </Routes>
        </main>
      </div>

      <nav
        aria-label="Primary"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 px-2 pt-1.5 backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          <MobileNavLink to={href('/')} label="Month" icon={CalendarRange} end />
          <MobileNavLink to={href('/ledger')} label="Ledger" icon={ReceiptText} />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openEntry('expense')}
              disabled={readOnly}
              aria-disabled={readOnly}
              className="-mt-5 flex size-12 items-center justify-center rounded-full border border-primary/20 bg-primary text-primary-foreground shadow-lg shadow-black/20 transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label="Add an entry"
            >
              <Plus className="size-5" />
            </button>
          </div>
          <MobileNavLink to={href('/plan')} label="Plan" icon={Target} />
          <MobileNavLink to={href('/settings')} label="Settings" icon={Settings2} />
        </div>
      </nav>

      <EntrySheet />
      <div className="sr-only" aria-live="polite">
        <span className="sr-only">Bachat is offline-first. Your data stays in this browser.</span>
        <WifiOff className="hidden" />
      </div>
    </div>
  )
}

function MobileNavLink({
  to,
  label,
  icon: Icon,
  end,
}: {
  to: string
  label: string
  icon: typeof CalendarRange
  end?: boolean
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] transition-colors',
          isActive ? 'text-primary' : 'text-muted-foreground',
        )
      }
      aria-label={label}
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('size-[18px]', isActive && 'stroke-[2.2]')} />
          <span>{label}</span>
          <span
            aria-hidden="true"
            className={cn(
              'mt-0.5 h-0.5 w-1 rounded-full',
              isActive ? 'bg-primary' : 'bg-transparent',
            )}
          />
        </>
      )}
    </NavLink>
  )
}
