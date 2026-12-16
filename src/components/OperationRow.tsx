import { ArrowDownLeft, ArrowUpRight, HeartHandshake, PiggyBank, Repeat } from 'lucide-react'
import { formatDateFR } from '../domain/dates'
import { effDate } from '../lib/select'
import type { Operation } from '../domain/types'
import { catOf } from '../lib/select'
import { KIND_COLOR, confirmVerb, plannedWord, statusLabel } from '../lib/labels'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'
import { Badge, Button, Money } from './ui'

export function KindIcon({ kind, className = 'h-4 w-4' }: { kind: Operation['kind']; className?: string }) {
  if (kind === 'income') return <ArrowDownLeft className={className} />
  if (kind === 'expense') return <ArrowUpRight className={className} />
  if (kind === 'family') return <HeartHandshake className={className} />
  return <PiggyBank className={className} />
}

export function OperationRow({ op, showDate = true, quick = true }: { op: Operation; showDate?: boolean; quick?: boolean }) {
  const { state, today } = useFinora()
  const ui = useUI()
  const cat = catOf(state, op.categoryId)
  const overdue = op.status === 'planned' && op.date < today
  const sign = op.kind === 'income' || op.kind === 'savings_withdrawal' ? 1 : -1
  const color = KIND_COLOR[op.kind]
  return (
    <div className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-white/5">
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => ui.openOperation(op.id)}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}22`, color }}><KindIcon kind={op.kind} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
            <span className="truncate">{op.name}</span>
            {op.seriesId && <Repeat className="h-3 w-3 shrink-0 text-white/35" aria-label="Récurrente" />}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/50">
            {cat && <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: cat.color }} />{cat.name}</span>}
            {showDate && <span>{formatDateFR(effDate(op))}</span>}
            <Badge tone={op.status === 'done' ? 'green' : overdue ? 'red' : 'gold'}>{overdue ? `${plannedWord(op.kind)} · en retard` : statusLabel(op)}</Badge>
          </span>
        </span>
        <Money cents={op.kind === 'savings_deposit' || op.kind === 'savings_withdrawal' ? op.amountCents : sign * op.amountCents} sign={op.kind === 'income'} className={`shrink-0 text-sm font-bold ${op.status === 'planned' ? 'opacity-70' : ''} ${op.kind === 'income' ? 'text-emerald-fin' : ''}`} />
      </button>
      {quick && op.status === 'planned' && (
        <Button size="sm" variant="ghost" className="shrink-0" onClick={() => ui.openOperation(op.id, true)}>{confirmVerb(op.kind)}</Button>
      )}
    </div>
  )
}
