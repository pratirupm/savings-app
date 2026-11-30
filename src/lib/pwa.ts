type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let swRegistration: ServiceWorkerRegistration | null = null
const listeners = new Set<() => void>()
let initialized = false

function notify() {
  for (const listener of listeners) listener()
}

export function initPwaInstallPrompt() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    notify()
  })
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getCanInstall(): boolean {
  return deferredPrompt !== null
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable'
  const event = deferredPrompt
  deferredPrompt = null
  notify()
  await event.prompt()
  const choice = await event.userChoice
  return choice.outcome
}

export function setSwRegistration(registration: ServiceWorkerRegistration | null) {
  swRegistration = registration
}

export async function checkForServiceWorkerUpdate(): Promise<boolean> {
  if (!swRegistration) return false
  await swRegistration.update()
  return true
}

export function hasServiceWorker(): boolean {
  return swRegistration !== null
}
