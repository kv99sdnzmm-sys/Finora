import { AlertTriangle, CheckCircle2, Info, Loader2, X } from 'lucide-react'
import { useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { centsToInput, formatEuros, parseEuros, type Cents } from '../domain/money'

export function Card({ children, className = '', pad = true, ...rest }: { children: ReactNode; className?: string; pad?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`card ${pad ? 'card-pad' : ''} ${className}`} {...rest}>{children}</div>
}

export function Button({ variant = 'ghost', size, className = '', loading, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'gold' | 'ghost' | 'danger'; size?: 'sm'; loading?: boolean }) {
  return (
    <button type="button" {...p} disabled={p.disabled || loading} className={`btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${className}`}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 animate-fadeUp">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-white/55">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] text-white/40">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] text-rose-300">{error}</span>}
    </label>
  )
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className ?? ''}`} />
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`input ${p.className ?? ''}`} />

/** Saisie d'un montant en euros ("12,50"). Remonte des centimes entiers ou null si invalide/vide. */
export function MoneyInput({ value, onChange, placeholder = '0,00', autoFocus, allowZero = true }: { value: Cents | null; onChange: (c: Cents | null) => void; placeholder?: string; autoFocus?: boolean; allowZero?: boolean }) {
  const [text, setText] = useState(value === null ? '' : centsToInput(value))
  useEffect(() => {
    // resynchronise si la valeur change depuis l'extérieur (ex. ouverture d'un autre formulaire)
    const parsed = parseEuros(text)
    if (value === null ? text !== '' && parsed !== null : parsed !== value) setText(value === null ? '' : centsToInput(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <div className="relative">
      <input
        className="input pr-8 text-right tabular-nums"
        inputMode="decimal"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const t = e.target.value
          setText(t)
          const c = parseEuros(t)
          onChange(c === null || (!allowZero && c === 0) ? (t.trim() === '' ? null : null) : c)
        }}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-white/40">€</span>
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const id = useId()
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-white/10 bg-night-800 shadow-2xl animate-fadeUp sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}>
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <h2 id={id} className="text-base font-bold">{title}</h2>
          <button aria-label="Fermer" onClick={onClose} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 px-5 py-4 pb-safe">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirmer', danger, children }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message?: ReactNode; confirmLabel?: string; danger?: boolean; children?: ReactNode }) {
  return (
    <Modal open={open} onClose={onClose} title={title} footer={<>
      <Button onClick={onClose}>Annuler</Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Button>
    </>}>
      {message && <p className="text-sm text-white/70">{message}</p>}
      {children}
    </Modal>
  )
}

export function ProgressBar({ value, color = '#19C995', className = '', label }: { value: number; color?: string; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100))
  return (
    <div className={`h-2.5 w-full overflow-hidden rounded-full bg-white/10 ${className}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'gold' | 'red' | 'blue' | 'violet' }) {
  const t = {
    neutral: 'bg-white/10 text-white/70', green: 'bg-emerald-fin/15 text-emerald-fin', gold: 'bg-gold-fin/15 text-gold-fin',
    red: 'bg-rose-500/15 text-rose-300', blue: 'bg-sky-400/15 text-sky-300', violet: 'bg-violet-400/15 text-violet-300',
  }[tone]
  return <span className={`chip ${t}`}>{children}</span>
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 px-6 py-10 text-center">
      {icon && <div className="mb-3 text-white/30">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-white/50">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Money({ cents, className = '', sign, tone }: { cents: Cents; className?: string; sign?: boolean; tone?: boolean }) {
  const color = tone ? (cents > 0 ? 'text-emerald-fin' : cents < 0 ? 'text-rose-300' : '') : ''
  return <span className={`tabular-nums ${color} ${className}`}>{sign && cents > 0 ? '+' : ''}{formatEuros(cents)}</span>
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${value === o.value ? 'bg-emerald-fin text-night' : 'text-white/60 hover:text-white'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Notice({ tone = 'info', children, className = '' }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode; className?: string }) {
  const map = {
    info: ['border-sky-400/30 bg-sky-400/10 text-sky-100', <Info key="i" className="h-4 w-4 shrink-0" />],
    warn: ['border-gold-fin/40 bg-gold-fin/10 text-amber-100', <AlertTriangle key="w" className="h-4 w-4 shrink-0" />],
    danger: ['border-rose-400/40 bg-rose-500/10 text-rose-100', <AlertTriangle key="d" className="h-4 w-4 shrink-0" />],
    ok: ['border-emerald-fin/40 bg-emerald-fin/10 text-emerald-100', <CheckCircle2 key="o" className="h-4 w-4 shrink-0" />],
  }[tone]
  return <div className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${map[0]} ${className}`} role={tone === 'danger' ? 'alert' : 'status'}>{map[1]}<div>{children}</div></div>
}

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  return <div className="flex items-center gap-2 text-sm text-white/50"><Loader2 className="h-4 w-4 animate-spin" />{label}</div>
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-bold uppercase tracking-wider text-white/50">{children}</h2>{right}</div>
}
