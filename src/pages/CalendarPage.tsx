import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { OperationRow } from '../components/OperationRow'
import { Button, Card, Money, PageHeader, Segmented } from '../components/ui'
import { DAYS_SHORT, addDays, addMonthsToKey, daysInMonth, formatDayLongFR, formatMonthFR, monthKey, monthStart, parseISO, startOfWeek, toISO, type ISODate } from '../domain/dates'
import { effDate } from '../lib/select'
import { KIND_COLOR } from '../lib/labels'
import type { Operation } from '../domain/types'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'

const LEGEND = [['#19C995', 'Revenus'], ['#fb7185', 'Dépenses'], ['#38bdf8', 'Épargne'], ['#a78bfa', 'Aide familiale'], ['#F2C45E', 'Échéance à confirmer']] as const

export default function CalendarPage() {
  const { state, today } = useFinora()
  const ui = useUI()
  const [view, setView] = useState<'month' | 'week'>('month')
  const [cursor, setCursor] = useState<ISODate>(today)
  const [sel, setSel] = useState<ISODate>(today)
  const fam = state.settings.family.enabled

  const byDay = useMemo(() => {
    const m = new Map<ISODate, Operation[]>()
    for (const o of state.operations) {
      if (o.status === 'cancelled' || (o.kind === 'family' && o.status === 'planned' && !fam)) continue
      const d = effDate(o)
      m.set(d, [...(m.get(d) ?? []), o])
    }
    return m
  }, [state.operations, fam])

  const mk = monthKey(cursor)
  const days: ISODate[] = useMemo(() => {
    if (view === 'week') { const s = startOfWeek(cursor); return Array.from({ length: 7 }, (_, i) => addDays(s, i)) }
    const first = monthStart(mk); const s = startOfWeek(first); const { y, m } = parseISO(first); const n = daysInMonth(y, m)
    const end = addDays(first, n - 1); const total = Math.ceil((((new Date(end).getTime() - new Date(s).getTime()) / 86400000) + 1) / 7) * 7
    return Array.from({ length: total }, (_, i) => addDays(s, i))
  }, [view, cursor, mk])

  const move = (n: number, unit: 'day' | 'month' | 'year') => {
    if (unit === 'month') { const k = addMonthsToKey(mk, n); const { d } = parseISO(cursor); const [y, m] = k.split('-').map(Number); setCursor(toISO(y, m, Math.min(d, daysInMonth(y, m)))) }
    else if (unit === 'year') { const k = addMonthsToKey(mk, 12 * n); const { d } = parseISO(cursor); const [y, m] = k.split('-').map(Number); setCursor(toISO(y, m, Math.min(d, daysInMonth(y, m)))) }
    else setCursor(addDays(cursor, 7 * n))
  }
  const selOps = (byDay.get(sel) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const label = view === 'month' ? formatMonthFR(mk) : `Semaine du ${days[0].split('-').reverse().join('/')}`

  return (
    <>
      <PageHeader title="Calendrier financier" subtitle="Revenus, dépenses, échéances et épargne, jour par jour." actions={<><Segmented value={view} onChange={setView} options={[{ value: 'month', label: 'Mois' }, { value: 'week', label: 'Semaine' }]} /><Button variant="primary" onClick={() => ui.openQuickAdd(sel)}><Plus className="h-4 w-4" />Ajouter le {sel.split('-').reverse().slice(0, 2).join('/')}</Button></>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1"><button aria-label="Année précédente" className="rounded-lg px-2 py-1 text-xs hover:bg-white/10" onClick={() => move(-1, 'year')}>«</button><button aria-label="Précédent" className="rounded-lg p-1.5 hover:bg-white/10" onClick={() => move(-1, view === 'month' ? 'month' : 'day')}><ChevronLeft className="h-5 w-5" /></button></div>
            <div className="text-center"><div className="font-bold capitalize">{label}</div><button className="text-[11px] text-emerald-fin" onClick={() => { setCursor(today); setSel(today) }}>Aujourd'hui</button></div>
            <div className="flex items-center gap-1"><button aria-label="Suivant" className="rounded-lg p-1.5 hover:bg-white/10" onClick={() => move(1, view === 'month' ? 'month' : 'day')}><ChevronRight className="h-5 w-5" /></button><button aria-label="Année suivante" className="rounded-lg px-2 py-1 text-xs hover:bg-white/10" onClick={() => move(1, 'year')}>»</button></div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-white/45">{DAYS_SHORT.map((d) => <div key={d} className="py-1">{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const ops = byDay.get(d) ?? []
              const out = view === 'month' && monthKey(d) !== mk
              const isSel = d === sel; const isToday = d === today
              const hasOverdue = ops.some((o) => o.status === 'planned' && o.date < today)
              return (
                <button key={d} onClick={() => { setSel(d); setCursor(d) }} aria-label={formatDayLongFR(d)} aria-pressed={isSel}
                  className={`flex ${view === 'week' ? 'min-h-[7rem]' : 'min-h-[3.6rem] sm:min-h-[5rem]'} flex-col rounded-xl border p-1 text-left transition ${isSel ? 'border-emerald-fin bg-emerald-fin/10' : 'border-white/5 bg-white/[0.03] hover:bg-white/[0.07]'} ${out ? 'opacity-35' : ''}`}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${isToday ? 'bg-gold-fin text-night' : ''}`}>{parseISO(d).d}</span>
                  <span className="mt-0.5 flex flex-wrap gap-0.5">{ops.slice(0, 6).map((o) => <span key={o.id} title={`${o.name}`} className="h-1.5 w-1.5 rounded-full" style={{ background: o.status === 'planned' && o.date < today ? '#F2C45E' : KIND_COLOR[o.kind], opacity: o.status === 'planned' ? 0.55 : 1, outline: o.status === 'planned' ? `1px solid ${KIND_COLOR[o.kind]}` : undefined }} />)}</span>
                  {view === 'week' && <span className="mt-1 space-y-0.5">{ops.slice(0, 4).map((o) => <span key={o.id} className="block truncate rounded px-1 text-[10px]" style={{ background: `${KIND_COLOR[o.kind]}25` }}>{o.name}</span>)}</span>}
                  {view === 'month' && ops.length > 0 && <span className="mt-auto hidden text-[10px] text-white/50 sm:block">{ops.length} opé.</span>}
                  {hasOverdue && <span className="sr-only">échéance à confirmer</span>}
                </button>)
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/55">{LEGEND.map(([c, l]) => <span key={l} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>)}<span>Point creux = prévu · plein = confirmé</span></div>
        </Card>
        <Card className="h-fit lg:sticky lg:top-6">
          <div className="mb-3 flex items-center justify-between"><div className="font-bold capitalize">{formatDayLongFR(sel)}</div></div>
          {selOps.length ? <>{selOps.map((o) => <OperationRow key={o.id} op={o} showDate={false} />)}
            <div className="mt-2 flex justify-between border-t border-white/10 pt-2 text-xs text-white/55"><span>Revenus <Money cents={selOps.filter((o) => o.kind === 'income').reduce((a, o) => a + o.amountCents, 0)} /></span><span>Dépenses <Money cents={selOps.filter((o) => o.kind === 'expense' || o.kind === 'family').reduce((a, o) => a + o.amountCents, 0)} /></span></div></>
            : <p className="py-8 text-center text-sm text-white/40">Rien ce jour-là.</p>}
          <Button className="mt-3 w-full" onClick={() => ui.openQuickAdd(sel)}><Plus className="h-4 w-4" />Ajouter à cette date</Button>
        </Card>
      </div>
    </>
  )
}
