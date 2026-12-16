import { Download, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { OperationRow } from '../components/OperationRow'
import { Button, Card, Empty, Input, Money, PageHeader, Select } from '../components/ui'
import { operationsToCSV } from '../data/backup'
import { accDate, balanceAt, periodStats } from '../domain/calc'
import { addMonthsToKey, formatMonthFR, monthEnd, monthKey, monthStart } from '../domain/dates'
import { OP_KIND_LABEL, type OpKind } from '../domain/types'
import { downloadText } from '../lib/download'
import { effDate, groupByMonth, sortDesc } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'

export default function HistoryPage() {
  const { state, today, toast } = useFinora()
  const [year, setYear] = useState(''); const [month, setMonth] = useState(''); const [cat, setCat] = useState(''); const [kind, setKind] = useState(''); const [status, setStatus] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [q, setQ] = useState('')
  const years = useMemo(() => [...new Set(state.operations.map((o) => effDate(o).slice(0, 4)).concat(today.slice(0, 4)))].sort().reverse(), [state.operations, today])

  const rows = useMemo(() => sortDesc(state.operations.filter((o) => {
    const d = effDate(o)
    if (year && !d.startsWith(year)) return false
    if (month && d.slice(5, 7) !== month) return false
    if (cat && o.categoryId !== cat) return false
    if (kind && o.kind !== kind) return false
    if (status && o.status !== status) return false
    if (from && d < from) return false
    if (to && d > to) return false
    if (q && !`${o.name} ${o.description ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })), [state.operations, year, month, cat, kind, status, from, to, q])

  // Totaux de la sélection (opérations confirmées uniquement)
  const done = rows.filter((o) => o.status === 'done')
  const income = done.filter((o) => o.kind === 'income').reduce((a, o) => a + o.amountCents, 0)
  const expense = done.filter((o) => o.kind === 'expense' || o.kind === 'family').reduce((a, o) => a + o.amountCents, 0)
  const saved = done.reduce((a, o) => a + (o.kind === 'savings_deposit' ? o.amountCents : o.kind === 'savings_withdrawal' ? -o.amountCents : 0), 0)
  const lastDate = rows.length ? (to || effDate(rows[0])) : today
  const endBal = balanceAt(state, lastDate > today ? today : lastDate)
  const refMonth = monthKey(lastDate)
  const prev = periodStats(state, monthStart(addMonthsToKey(refMonth, -1)), monthEnd(addMonthsToKey(refMonth, -1)))
  const curM = periodStats(state, monthStart(refMonth), monthEnd(refMonth))
  const diff = curM.net - prev.net

  const exportCsv = () => { downloadText(`finora-operations-${today}.csv`, operationsToCSV({ ...state, operations: rows }), 'text/csv;charset=utf-8'); toast('success', `${rows.length} opération(s) exportée(s) en CSV.`) }
  const reset = () => { setYear(''); setMonth(''); setCat(''); setKind(''); setStatus(''); setFrom(''); setTo(''); setQ('') }
  const groups = groupByMonth(rows, effDate)
  void accDate

  return (
    <>
      <PageHeader title="Historique" subtitle="Toutes vos opérations, même anciennes. Les anciennes données ne sont jamais modifiées automatiquement." actions={<Button onClick={exportCsv} disabled={!rows.length}><Download className="h-4 w-4" />Exporter en CSV</Button>} />
      <Card className="mb-4">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <div className="relative col-span-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" /><Input className="!pl-9" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Année"><option value="">Toutes les années</option>{years.map((y) => <option key={y}>{y}</option>)}</Select>
          <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Mois"><option value="">Tous les mois</option>{Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => <option key={m} value={m}>{formatMonthFR(`2000-${m}`).split(' ')[0]}</option>)}</Select>
          <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Catégorie"><option value="">Toutes catégories</option>{state.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type"><option value="">Tous types</option>{(Object.keys(OP_KIND_LABEL) as OpKind[]).map((k) => <option key={k} value={k}>{OP_KIND_LABEL[k]}</option>)}</Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Statut"><option value="">Tous statuts</option><option value="planned">Prévu / à régler</option><option value="done">Confirmé</option><option value="cancelled">Annulé</option></Select>
          <div className="col-span-2 flex items-center gap-1.5 md:col-span-1"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Du" /><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Au" /></div>
        </div>
        <button className="mt-2 text-xs text-white/50 underline" onClick={reset}>Réinitialiser les filtres</button>
      </Card>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card><div className="text-xs text-white/55">Total revenus</div><Money cents={income} className="mt-1 block text-lg font-extrabold text-emerald-fin" /></Card>
        <Card><div className="text-xs text-white/55">Total dépenses</div><Money cents={expense} className="mt-1 block text-lg font-extrabold text-rose-300" /></Card>
        <Card><div className="text-xs text-white/55">Total épargné</div><Money cents={saved} className="mt-1 block text-lg font-extrabold text-gold-fin" /></Card>
        <Card><div className="text-xs text-white/55">Solde de fin de période</div><Money cents={endBal} className="mt-1 block text-lg font-extrabold" /></Card>
        <Card className="col-span-2 lg:col-span-1"><div className="text-xs text-white/55">vs mois précédent</div><Money cents={diff} sign tone className="mt-1 block text-lg font-extrabold" /><div className="text-[10px] text-white/40">résultat net ({formatMonthFR(refMonth)})</div></Card>
      </div>
      <p className="mb-3 text-[11px] text-white/40">Les totaux ne comptent que les opérations confirmées de la sélection.</p>
      {rows.length === 0 ? <Empty title="Aucune opération" text="Modifiez vos filtres ou ajoutez des opérations." /> : (
        <div className="space-y-5">{groups.map(([m, ops]) => <div key={m}><h3 className="mb-2 text-sm font-bold capitalize text-white/55">{formatMonthFR(m)} · {ops.length}</h3><Card pad={false} className="p-1.5">{ops.map((o) => <OperationRow key={o.id} op={o} quick={o.status === 'planned'} />)}</Card></div>)}</div>
      )}
    </>
  )
}
