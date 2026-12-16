import { Pencil, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { setPleasure } from '../domain/actions'
import { pleasureStatus } from '../domain/calc'
import { addMonthsToKey, formatMonthFR, monthKey } from '../domain/dates'
import type { Cents } from '../domain/money'
import { formatEuros } from '../domain/money'
import { Button, Card, Empty, Modal, Money, MoneyInput, Notice, PageHeader, ProgressBar, SectionTitle, Field } from '../components/ui'
import { OperationRow } from '../components/OperationRow'
import { PleasureAlert } from './Dashboard'
import { sortDesc } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'

export default function Pleasure() {
  const { state, today, act } = useFinora()
  const ui = useUI()
  const [edit, setEdit] = useState(false)
  const [limit, setLimit] = useState<Cents | null>(null)
  const [catIds, setCatIds] = useState<string[]>([])
  const mk = monthKey(today)
  const st = pleasureStatus(state, mk)
  const ids = new Set(state.settings.pleasure.categoryIds)
  const ops = sortDesc(state.operations.filter((o) => o.kind === 'expense' && o.status === 'done' && o.categoryId && ids.has(o.categoryId) && monthKey(o.doneDate ?? o.date) === mk))
  const history = Array.from({ length: 6 }, (_, i) => addMonthsToKey(mk, -i)).map((m) => ({ m, s: pleasureStatus(state, m) }))
  const color = st.level === 'exceeded' || st.level === 'critical' ? '#fb7185' : st.level === 'warning' ? '#F2C45E' : '#19C995'
  const open = () => { setLimit(st.limit || null); setCatIds(state.settings.pleasure.categoryIds); setEdit(true) }

  return (
    <>
      <PageHeader title="Budget plaisir" subtitle="Suivez vos dépenses de loisirs par rapport à votre plafond mensuel." actions={<><Button variant="primary" onClick={() => ui.openForm({ kind: 'expense' })}>Ajouter une dépense</Button><Button onClick={open}><Pencil className="h-4 w-4" />Modifier le plafond</Button></>} />
      {st.limit === 0 ? <Empty icon={<Sparkles className="h-10 w-10" />} title="Aucun plafond défini" text="Définissez une limite mensuelle pour recevoir des alertes à 75 %, 90 % et 100 %." action={<Button variant="primary" onClick={open}>Définir mon plafond</Button>} /> : (
        <>
          {(st.level === 'warning' || st.level === 'critical' || st.level === 'exceeded') && <PleasureAlert level={st.level} ratio={st.ratio} />}
          <Card className="mb-4">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><div className="text-xs text-white/55 capitalize">{formatMonthFR(mk)}</div><Money cents={st.remaining} className="text-4xl font-extrabold" tone /><div className="text-sm text-white/55">{st.remaining >= 0 ? 'restant' : 'de dépassement'}</div></div>
              <div className="text-right text-sm"><div>Dépensé : <b>{formatEuros(st.spent)}</b></div><div>Plafond : <b>{formatEuros(st.limit)}</b></div></div></div>
            <div className="relative mt-4"><ProgressBar value={Math.min(1, st.ratio)} color={color} label="Budget plaisir utilisé" />
              {[0.75, 0.9].map((t) => <span key={t} className="absolute top-0 h-2.5 w-px bg-white/50" style={{ left: `${t * 100}%` }} />)}</div>
            <div className="mt-1 flex justify-between text-[10px] text-white/40"><span>0 %</span><span style={{ marginLeft: '55%' }}>75 %</span><span>90 %</span><span>100 %</span></div>
            <div className="mt-3 text-sm font-semibold" style={{ color }}>{Math.round(st.ratio * 100)} % utilisé</div>
          </Card>
        </>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><SectionTitle>Dépenses plaisir du mois</SectionTitle>{ops.length ? ops.map((o) => <OperationRow key={o.id} op={o} />) : <p className="py-6 text-center text-sm text-white/40">Aucune dépense plaisir réglée ce mois-ci.</p>}<p className="mt-2 text-[11px] text-white/40">Catégories suivies : {state.categories.filter((c) => ids.has(c.id)).map((c) => c.name).join(', ') || 'aucune'}.</p></Card>
        <Card><SectionTitle>Historique des 6 derniers mois</SectionTitle><ul className="space-y-3">{history.map(({ m, s }) => <li key={m}><div className="mb-1 flex justify-between text-sm"><span className="capitalize">{formatMonthFR(m)}</span><span className="tabular-nums text-white/60">{formatEuros(s.spent)} / {s.limit ? formatEuros(s.limit) : '—'}</span></div><ProgressBar value={Math.min(1, s.ratio)} color={s.level === 'exceeded' || s.level === 'critical' ? '#fb7185' : s.level === 'warning' ? '#F2C45E' : '#19C995'} /></li>)}</ul><p className="mt-2 text-[11px] text-white/40">Le plafond actuel est appliqué à tous les mois affichés.</p></Card>
      </div>
      <Modal open={edit} onClose={() => setEdit(false)} title="Budget plaisir" footer={<><Button onClick={() => setEdit(false)}>Annuler</Button><Button variant="primary" onClick={() => { if (act((s) => setPleasure(s, limit ?? 0, catIds), 'Budget plaisir mis à jour.')) setEdit(false) }}>Enregistrer</Button></>}>
        <div className="space-y-3.5"><Field label="Plafond mensuel" hint="0 ou vide : pas d'alerte."><MoneyInput value={limit} onChange={setLimit} autoFocus /></Field>
          <div><span className="label">Catégories comptées dans le plaisir</span><div className="flex flex-wrap gap-2">{state.categories.filter((c) => c.kind === 'expense').map((c) => <label key={c.id} className={`cursor-pointer rounded-full border px-3 py-1 text-xs ${catIds.includes(c.id) ? 'border-emerald-fin bg-emerald-fin/15 text-emerald-fin' : 'border-white/10 text-white/60'}`}><input type="checkbox" className="sr-only" checked={catIds.includes(c.id)} onChange={() => setCatIds(catIds.includes(c.id) ? catIds.filter((x) => x !== c.id) : [...catIds, c.id])} />{c.name}</label>)}</div></div>
          <Notice tone="info">Seules les dépenses <b>réglées</b> de ces catégories comptent.</Notice></div>
      </Modal>
    </>
  )
}
