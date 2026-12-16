import { registerSW } from 'virtual:pwa-register'

type Listener = () => void
let needRefresh = false
let offlineReady = false
let updateFn: ((reload?: boolean) => Promise<void>) | null = null
const listeners = new Set<Listener>()
const emit = () => listeners.forEach((l) => l())

export function initPWA() {
  try {
    updateFn = registerSW({
      onNeedRefresh() { needRefresh = true; emit() },
      onOfflineReady() { offlineReady = true; emit() },
    })
  } catch {
    /* service worker indisponible (ex. navigation privée) : l'app fonctionne quand même */
  }
}
export const pwaState = () => ({ needRefresh, offlineReady })
export const subscribePWA = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l) } }
export const applyUpdate = () => updateFn?.(true)
export const dismissOfflineReady = () => { offlineReady = false; emit() }

/* Installation (Android / ordinateur) */
let deferred: any = null
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit() })
  window.addEventListener('appinstalled', () => { deferred = null; emit() })
}
export const canInstall = () => !!deferred
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  deferred.prompt()
  const r = await deferred.userChoice
  deferred = null
  emit()
  return r.outcome === 'accepted'
}
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
