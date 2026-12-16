import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useFinora } from '../store/FinoraProvider'

export function Toasts() {
  const { toasts, dismissToast } = useFinora()
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 p-3 pt-safe" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex w-full max-w-md items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur animate-fadeUp ${
          t.kind === 'success' ? 'border-emerald-fin/40 bg-night-700/95 text-emerald-100' : t.kind === 'error' ? 'border-rose-400/50 bg-night-700/95 text-rose-100' : 'border-sky-400/40 bg-night-700/95 text-sky-100'}`}>
          {t.kind === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : t.kind === 'error' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="flex-1">{t.text}</span>
          <button aria-label="Fermer" onClick={() => dismissToast(t.id)} className="opacity-60 hover:opacity-100"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  )
}
