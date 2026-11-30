import { Component, type ErrorInfo, type ReactNode } from 'react'
import { BrandMark } from '@/components/primitives/brand-mark'
import { Button } from '@/components/ui/button'
import { AlertCircle, RefreshCw } from 'lucide-react'

type Props = { children: ReactNode }
type State = { error: Error | null }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Bachat render error', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6">
        <BrandMark size={38} />
        <div className="flex size-12 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive">
          <AlertCircle className="size-5" />
        </div>
        <div className="max-w-md space-y-2 text-center">
          <h1 className="text-lg font-medium">Something went wrong</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your data is still stored in this browser. Reload to try again. If this
            keeps happening, open Settings in a fresh tab and download a backup
            before clearing anything.
          </p>
          <p className="text-[10px] text-muted-foreground/70">
            {this.state.error.message}
          </p>
        </div>
        <Button onClick={() => window.location.reload()}>
          <RefreshCw className="size-4" />
          Reload Bachat
        </Button>
      </div>
    )
  }
}
