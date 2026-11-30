import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { TooltipProvider } from '@/components/ui/tooltip'
import App from './App'
import { AppErrorBoundary } from '@/components/app-error-boundary'
import { initPwaInstallPrompt } from '@/lib/pwa'
import './index.css'

initPwaInstallPrompt()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <TooltipProvider>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
      </TooltipProvider>
    </HashRouter>
  </StrictMode>,
)
