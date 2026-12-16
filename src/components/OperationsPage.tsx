import { FolderCog, Pause, Plus, Repeat } from 'lucide-react'
import { useMemo, useState } from 'react'
import { deleteSeries, resumeSeries, suspendSeries } from '../domain/actions'
import { formatMonthFR, monthKey } from '../domain/dates'
import { monthlyEquivalent } from '../domain/recurrence'
import { FREQ_LABEL } from '../domain/types'
import { effDate, groupByMonth, sortAsc, sortDesc } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'
import { CategoryManager } from './CategoryManager'
import { OperationRow } from './OperationRow'
import { Badge, Button, Card, ConfirmDialog, Empty, Money, PageHeader, SectionTitle, Segmented, Select } from './ui'

type Tab = 'todo' | 'done' | 'series'

export function OperationsPage({ kind }: { kind: 'income' | 'expense' }) {
  const { state, today, act } = useFinora()
  const ui = useUI()
  const inc = kind === 'income'
  const [tab, setTab] = useState<Tab>('todo')
  const [cat, setCat] = useState('')
  const [catOpen, setCatOpen] = useState(false)
  const [delSeries, setDelSeries] = useState<string | null>(null)
  const cats = state.categories.filter((c) => c.kind === kind)

  const all = useMemo(() => state.operations.filter((o) => o.kind === kind && o.status !== 'cancelled' && (!cat || o.categoryId === cat)), [state.operations, kind, cat])
  const todo = useMemo(() => sortAsc(all.filter((o) => o.status === 'planned')), [all])
  const done = useMemo(() => sortDesc(all.filter((o) => o.status === 'done')), [all])
  const series = state.series.filter((s) => s.kind === kind && s.status !== 'deleted' && (!cat || s.categoryId === cat))
  const overdue = todo.filter((o) => o.date < today)
  const mk = monthKey(today)
  const monthTodo = todo.filter((o) => monthKey(o.date) === mk)
  const sumTodo = monthTodo.reduce((a, o) => a + o.amountCents, 0)

  const wTodo = inc ? 'Prévus' : 'À régler'
  const wDone = inc ? 'Encaissés' : 'Réglées'
  const list = tab === 'todo' ? todo : done
  const groups = groupByMonth(list, effDate)

  return (
    <>
      <PageHeader title={inc ? 'Revenus' : 'Dépenses'} subtitle={inc ? "Un revenu prévu n'augmente votre solde qu'une fois marqué « Encaissé »." : "Une dépense prévue ne diminue votre solde qu'une fois marquée « Réglée »."}
        actions={<><Button onClick={() => setCatOpen(true)}><FolderCog className="h-4 w-4" />Catégories</Button><Button variant="primary" onClick={() => ui.openForm({ kind })}><Plus className="h-4 w-4" />{inc ? 'Nouveau revenu' : 'Nouvelle dépense'}</Button></>} />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card><div className="text-xs text-white/55">{inc ? 'À encaisser ce mois-ci' : 'À régler ce mois-ci'}</div><Money cents={sumTodo} className="mt-1 block text-2xl font-extrabold" /></Card>
        <Card><div className="text-xs text-white/55">{inc ? 'Prévus en retard' : 'En retard'}</div><div className={`mt-1 text-2xl font-extrabold ${overdue.length ? 'text-rose-300' : ''}`}>{overdue.length}</div></Card>
      </div>
      {overdue.length > 0 && <div className="mb-4 rounded-xl border border-gold-fin/40 bg-gold-fin/10 px-3 py-2 text-sm">{overdue.length} échéance{overdue.length > 1 ? 's' : ''} passée{overdue.length > 1 ? 's' : ''} à confirmer manuellement : Finora ne les marque jamais {inc ? 'encaissées' : 'réglées'} automatiquement.</div>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'todo', label: `${wTodo} (${todo.length})` }, { value: 'done', label: `${wDone} (${done.length})` }, { value: 'series', label: `Récurrences (${series.length})` }]} />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="!w-auto" aria-label="Filtrer par catégorie"><option value="">Toutes les catégories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      </div>

      {tab === 'series' ? (
        series.length === 0 ? <Empty icon={<Repeat className="h-10 w-10" />} title="Aucune récurrence" text={inc ? 'Créez un revenu mensuel (ex. salaire) : les échéances futures sont générées automatiquement.' : 'Créez une dépense mensuelle (ex. Wi-Fi 30 €) : les échéances futures sont générées automatiquement.'} action={<Button variant="primary" onClick={() => ui.openForm({ kind })}>Créer</Button>} />
        : <div className="space-y-2">{series.map((s) => {
          const next = state.operations.filter((o) => o.seriesId === s.id && o.status === 'planned').sort((a, b) => a.date.localeCompare(b.date))[0]
          return (
            <Card key={s.id} className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-semibold"><Repeat className="h-4 w-4 text-white/40" />{s.name}{s.status === 'suspended' && <Badge tone="gold"><Pause className="h-3 w-3" />Suspendue</Badge>}</div>
                <div className="mt-0.5 text-xs text-white/50">{FREQ_LABEL[s.frequency]}{s.frequency === 'custom' ? ` (tous les ${s.customInterval} ${s.customUnit === 'days' ? 'jours' : s.customUnit === 'weeks' ? 'semaines' : 'mois'})` : ''}{next ? ` · prochaine : ${next.date.split('-').reverse().join('/')}` : ''}{s.endDate ? ` · jusqu'au ${s.endDate.split('-').reverse().join('/')}` : ''}</div></div>
              <div className="text-right"><Money cents={s.amountCents} className="font-bold" /><div className="text-[11px] text-white/40">≈ <Money cents={monthlyEquivalent(s)} />/mois</div></div>
              <div className="flex gap-1.5">
                {s.status === 'active' ? <Button size="sm" onClick={() => act((st, t) => suspendSeries(st, s.id, t), 'Récurrence suspendue.')}>Suspendre</Button> : <Button size="sm" onClick={() => act((st, t) => resumeSeries(st, s.id, t), 'Récurrence reprise.')}>Reprendre</Button>}
                <Button size="sm" variant="danger" onClick={() => setDelSeries(s.id)}>Supprimer</Button>
              </div>
            </Card>)
        })}</div>
      ) : list.length === 0 ? (
        <Empty icon={<Repeat className="h-10 w-10" />} title={tab === 'todo' ? (inc ? 'Aucun revenu prévu' : 'Aucune dépense à régler') : (inc ? 'Aucun revenu encaissé' : 'Aucune dépense réglée')} text="Les opérations apparaîtront ici." action={tab === 'todo' ? <Button variant="primary" onClick={() => ui.openForm({ kind })}>{inc ? 'Ajouter un revenu' : 'Ajouter une dépense'}</Button> : undefined} />
      ) : (
        <div className="space-y-5">{groups.map(([m, ops]) => (
          <div key={m}><SectionTitle right={<Money cents={ops.reduce((a, o) => a + o.amountCents, 0)} className="text-xs text-white/50" />}><span className="capitalize">{formatMonthFR(m)}</span></SectionTitle>
            <Card pad={false} className="p-1.5">{ops.map((o) => <OperationRow key={o.id} op={o} />)}</Card></div>
        ))}</div>
      )}

      <CategoryManager open={catOpen} onClose={() => setCatOpen(false)} kind={kind} />
      <ConfirmDialog open={!!delSeries} onClose={() => setDelSeries(null)} danger confirmLabel="Supprimer la récurrence" title="Supprimer cette récurrence ?"
        message="Les échéances futures encore prévues sont supprimées. Les opérations déjà confirmées restent dans votre historique."
        onConfirm={() => act((s, t) => deleteSeries(s, delSeries!, t), 'Récurrence supprimée, historique conservé.')} />
    </>
  )
}
