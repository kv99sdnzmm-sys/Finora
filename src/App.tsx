import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Layout } from './components/Layout'
import { Onboarding } from './components/Onboarding'
import { SplashScreen } from './components/SplashScreen'
import { Toasts } from './components/Toasts'
import { Spinner } from './components/ui'
import { useHashRoute } from './lib/router'
import { FinoraProvider, useFinora } from './store/FinoraProvider'
import { UIProvider } from './store/UIProvider'
import { LockScreen } from './components/LockScreen'
import { getLockConfig, isLockEnabled } from './lib/lock'
import Dashboard from './pages/Dashboard'

const Incomes = lazy(() => import('./pages/Incomes'))
const Expenses = lazy(() => import('./pages/Expenses'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const Savings = lazy(() => import('./pages/Savings'))
const Envelopes = lazy(() => import('./pages/Envelopes'))
const Pleasure = lazy(() => import('./pages/Pleasure'))
const Family = lazy(() => import('./pages/Family'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))

function Shell() {
  const { ready, state } = useFinora()
  const [route, go] = useHashRoute()
  // Verrouillé dès le premier rendu si un code est défini : aucune donnée n'est affichée avant la saisie.
  const [locked, setLocked] = useState<boolean>(() => isLockEnabled())
  const hiddenAt = useRef<number | null>(null)
  const lockNow = useCallback(() => { if (isLockEnabled()) setLocked(true) }, [])
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') { hiddenAt.current = Date.now(); return }
      const cfg = getLockConfig()
      if (cfg && hiddenAt.current !== null && Date.now() - hiddenAt.current >= cfg.autoLockSec * 1000) setLocked(true)
      hiddenAt.current = null
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  const [splash, setSplash] = useState(true)
  const [minElapsed, setMinElapsed] = useState(false)
  // L'animation d'ouverture dure au moins 2,5 s, puis s'efface dès que les données sont chargées.
  useEffect(() => { const t = setTimeout(() => setMinElapsed(true), 2500); return () => clearTimeout(t) }, [])
  const showApp = ready && minElapsed
  useEffect(() => { if (showApp) { const t = setTimeout(() => setSplash(false), 550); return () => clearTimeout(t) } }, [showApp])

  const family = state.settings.family
  const familyVisible = family.exists && family.enabled && !family.hidden
  const page = (() => {
    switch (route) {
      case 'revenus': return <Incomes />
      case 'depenses': return <Expenses />
      case 'calendrier': return <CalendarPage />
      case 'epargne': return <Savings />
      case 'enveloppes': return <Envelopes />
      case 'budget-plaisir': return <Pleasure />
      case 'aide-familiale': return familyVisible || family.exists ? <Family /> : <Dashboard go={go} />
      case 'historique': return <HistoryPage />
      case 'parametres': return <SettingsPage onLockNow={lockNow} />
      default: return <Dashboard go={go} />
    }
  })()

  return (
    <>
      {splash && <SplashScreen leaving={showApp} />}
      {showApp && locked && <LockScreen onUnlock={() => setLocked(false)} />}
      {ready && !locked && (state.settings.onboardingDone
        ? <UIProvider><Layout route={route} go={go} onLock={isLockEnabled() ? lockNow : undefined}><Suspense fallback={<Spinner />}>{page}</Suspense></Layout></UIProvider>
        : <Onboarding />)}
      <Toasts />
    </>
  )
}

export default function App() {
  return <FinoraProvider><Shell /></FinoraProvider>
}
