import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store/use-app-store'
import { Toaster } from '@/components/ui/sonner'
import { AppShell } from '@/app/app-shell'
import { Onboarding } from '@/features/onboarding/onboarding'
import { PwaManager } from '@/components/pwa/pwa-manager'
import { BrandMark } from '@/components/primitives/brand-mark'
import { Button } from '@/components/ui/button'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { useIsMobile } from '@/hooks/use-mobile'

function LoadingScreen() {
  return (
    <div role="status" aria-live="polite" className="flex min-h-svh flex-col items-center justify-center gap-5 bg-background">
      <BrandMark size={40} />
      <div className="space-y-2 text-center">
        <p className="text-sm font-medium">Bachat</p>
        <p className="text-xs text-muted-foreground">Opening your month…</p>
      </div>
      <div className="h-1 w-36 overflow-hidden rounded-full bg-muted">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
      </div>
    </div>
  )
}

function ErrorScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6">
      <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-card text-destructive">
        <AlertCircle className="size-5" />
      </div>
      <div className="max-w-md space-y-2 text-center">
        <h1 className="text-lg font-medium">Storage could not be opened</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
        <p className="text-xs text-muted-foreground/80">
          Bachat stores your data locally in this browser. Private browsing and
          restricted storage settings can block IndexedDB.
        </p>
      </div>
      <Button onClick={() => void useAppStore.getState().hydrate()}>
        <RefreshCw className="size-4" />
        Try again
      </Button>
    </main>
  )
}

export default function App() {
  const status = useAppStore((state) => state.status)
  const error = useAppStore((state) => state.error)
  const hydrate = useAppStore((state) => state.hydrate)
  const isMobile = useIsMobile()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void hydrate()
  }, [hydrate])

  let content: React.ReactNode
  if (status === 'loading') content = <LoadingScreen />
  else if (status === 'error') content = <ErrorScreen message={error ?? 'Unknown storage error.'} />
  else if (status === 'onboarding' || !useAppStore.getState().data) content = <Onboarding />
  else content = <AppShell />

  return (
    <>
      {content}
      <PwaManager />
      <Toaster
        position={isMobile ? 'top-center' : 'bottom-right'}
        offset={12}
        richColors={false}
        closeButton
      />
    </>
  )
}
