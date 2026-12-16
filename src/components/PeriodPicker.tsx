import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { addMonthsToKey, formatMonthFR, monthEnd, monthKey, monthStart, type ISODate, type MonthKey } from '../domain/dates'
import { Input, Segmented } from './ui'

export type PeriodMode = 'month' | 'year' | 'custom'
export interface Period { mode: PeriodMode; from: ISODate; to: ISODate; fromMonth: MonthKey; toMonth: MonthKey; label: string }

export function usePeriod(today: ISODate) {
  const [mode, setMode] = useState<PeriodMode>('month')
  const [anchor, setAnchor] = useState<MonthKey>(monthKey(today))
  const [cFrom, setCFrom] = useState<ISODate>(monthStart(addMonthsToKey(monthKey(today), -2)))
  const [cTo, setCTo] = useState<ISODate>(monthEnd(monthKey(today)))
  const year = anchor.slice(0, 4)
  let p: Period
  if (mode === 'month') p = { mode, from: monthStart(anchor), to: monthEnd(anchor), fromMonth: addMonthsToKey(anchor, -5), toMonth: anchor, label: formatMonthFR(anchor) }
  else if (mode === 'year') p = { mode, from: `${year}-01-01`, to: `${year}-12-31`, fromMonth: `${year}-01`, toMonth: `${year}-12`, label: `Année ${year}` }
  else p = { mode, from: cFrom <= cTo ? cFrom : cTo, to: cFrom <= cTo ? cTo : cFrom, fromMonth: monthKey(cFrom <= cTo ? cFrom : cTo), toMonth: monthKey(cFrom <= cTo ? cTo : cFrom), label: 'Période personnalisée' }
  const step = (n: number) => setAnchor(addMonthsToKey(anchor, mode === 'year' ? 12 * n : n))
  const ui = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented value={mode} onChange={setMode} options={[{ value: 'month', label: 'Mois' }, { value: 'year', label: 'Année' }, { value: 'custom', label: 'Personnalisée' }]} />
      {mode !== 'custom' ? (
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-1">
          <button aria-label="Précédent" onClick={() => step(-1)} className="rounded-lg p-1.5 hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[8.5rem] text-center text-sm font-semibold capitalize">{p.label}</span>
          <button aria-label="Suivant" onClick={() => step(1)} className="rounded-lg p-1.5 hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5"><Input type="date" value={cFrom} onChange={(e) => setCFrom(e.target.value)} className="!w-36 !py-1.5" aria-label="Du" /><span className="text-white/40">→</span><Input type="date" value={cTo} onChange={(e) => setCTo(e.target.value)} className="!w-36 !py-1.5" aria-label="Au" /></div>
      )}
    </div>
  )
  return { period: p, ui }
}
