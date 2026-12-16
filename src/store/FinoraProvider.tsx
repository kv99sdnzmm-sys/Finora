import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FinoraDB } from '../data/db'
import { createSnapshot } from '../data/backup'
import { createWriteQueue, hasData, loadState, replaceAll, saveDiff } from '../data/persistence'
import { ensureHorizon } from '../domain/actions'
import { todayISO, type ISODate } from '../domain/dates'
import { emptyState } from '../domain/defaults'
import type { FinoraState } from '../domain/types'
import { FinoraError } from '../domain/types'

export type ToastKind = 'success' | 'error' | 'info'
export interface ToastItem { id: number; kind: ToastKind; text: string }

interface Ctx {
  state: FinoraState
  today: ISODate
  db: FinoraDB
  ready: boolean
  saveError: string | null
  toasts: ToastItem[]
  toast: (kind: ToastKind, text: string) => void
  dismissToast: (id: number) => void
  /** Applique une action métier pure, persiste la différence, affiche un message. Retourne true si OK. */
  act: (fn: (s: FinoraState, today: ISODate) => FinoraState, successMsg?: string) => boolean
  /** Remplace tout l'état (import / restauration déjà écrits en base). */
  adopt: (s: FinoraState) => void
  /** Remplace tout l'état ET l'écrit en base. */
  overwrite: (s: FinoraState) => Promise<void>
}

const FinoraContext = createContext<Ctx | null>(null)
export const useFinora = () => {
  const c = useContext(FinoraContext)
  if (!c) throw new Error('useFinora hors FinoraProvider')
  return c
}

const dbInstance = new FinoraDB()

export function FinoraProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FinoraState>(() => emptyState())
  const stateRef = useRef(state)
  const [ready, setReady] = useState(false)
  const [today, setToday] = useState<ISODate>(todayISO())
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [saveError, setSaveError] = useState<string | null>(null)
  const queue = useRef(createWriteQueue()).current
  const seq = useRef(0)

  const toast = useCallback((kind: ToastKind, text: string) => {
    const id = ++seq.current
    setToasts((t) => [...t.slice(-3), { id, kind, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500)
  }, [])
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const persist = useCallback((prev: FinoraState | null, next: FinoraState) => {
    queue(() => saveDiff(dbInstance, prev, next))
      .then(() => setSaveError(null))
      .catch((e) => {
        console.error(e)
        setSaveError("La sauvegarde locale a échoué. Exportez vos données depuis Paramètres pour ne rien perdre.")
      })
  }, [queue])

  // Chargement initial
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const t = todayISO()
        const existed = await hasData(dbInstance)
        const loaded = existed ? await loadState(dbInstance) : emptyState(t)
        const prepared = ensureHorizon(loaded, t) // rattrape les périodes où l'appli n'a pas été ouverte (toujours "prévu")
        if (cancelled) return
        stateRef.current = prepared
        setState(prepared)
        await queue(() => saveDiff(dbInstance, existed ? loaded : null, prepared))
        if (existed) {
          // Sauvegarde locale automatique (au plus une toutes les 20 h)
          const last = await dbInstance.snapshots.orderBy('createdAt').last()
          if (!last || Date.now() - new Date(last.createdAt).getTime() > 20 * 3600 * 1000) await createSnapshot(dbInstance, prepared, 'Sauvegarde automatique')
        }
        // Demande de stockage "persistant" : protège contre le nettoyage automatique du navigateur
        try { await navigator.storage?.persist?.() } catch { /* ignoré */ }
      } catch (e) {
        console.error(e)
        setSaveError("Impossible d'ouvrir le stockage local de ce navigateur (navigation privée ?). Les données ne seront pas conservées.")
      } finally {
        if (!cancelled) setTimeout(() => setReady(true), 350)
      }
    })()
    return () => { cancelled = true }
  }, [queue])

  // Changement de jour (appli laissée ouverte / retour au premier plan)
  useEffect(() => {
    const check = () => {
      const t = todayISO()
      setToday((old) => {
        if (old === t) return old
        const next = ensureHorizon(stateRef.current, t)
        if (next !== stateRef.current) { const prev = stateRef.current; stateRef.current = next; setState(next); persist(prev, next) }
        return t
      })
    }
    document.addEventListener('visibilitychange', check)
    const i = setInterval(check, 60_000)
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(i) }
  }, [persist])

  const act = useCallback<Ctx['act']>((fn, successMsg) => {
    try {
      const prev = stateRef.current
      const next = fn(prev, today)
      if (next !== prev) {
        stateRef.current = next
        setState(next)
        persist(prev, next)
      }
      if (successMsg) toast('success', successMsg)
      return true
    } catch (e) {
      if (e instanceof FinoraError) toast('error', e.message)
      else { console.error(e); toast('error', "Une erreur inattendue s'est produite. Vos données n'ont pas été modifiées.") }
      return false
    }
  }, [today, persist, toast])

  const adopt = useCallback((s: FinoraState) => {
    const next = ensureHorizon(s, today)
    stateRef.current = next
    setState(next)
    queue(() => replaceAll(dbInstance, next)).catch(() => setSaveError('La sauvegarde locale a échoué.'))
  }, [today, queue])

  const overwrite = useCallback(async (s: FinoraState) => {
    const next = ensureHorizon(s, today)
    await queue(() => replaceAll(dbInstance, next))
    stateRef.current = next
    setState(next)
  }, [today, queue])

  const value = useMemo<Ctx>(() => ({ state, today, db: dbInstance, ready, saveError, toasts, toast, dismissToast, act, adopt, overwrite }), [state, today, ready, saveError, toasts, toast, dismissToast, act, adopt, overwrite])
  return <FinoraContext.Provider value={value}>{children}</FinoraContext.Provider>
}
