import { ArrowDownToLine, ArrowUpFromLine, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addGoal, deleteGoal, updateGoal } from '../domain/actions'
import { goalStats, savingsHeld } from '../domain/calc'
import { formatDateFR } from '../domain/dates'
import { centsToInput, formatEuros, type Cents } from '../domain/money'
import type { SavingsGoal } from '../domain/types'
import { Badge, Button, Card, ConfirmDialog, Empty, Field, Input, Modal, MoneyInput, Money, Notice, PageHeader, ProgressBar, SectionTitle } from '../components/ui'
import { OperationRow } from '../components/OperationRow'
import { sortDesc } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'

export default function Savings() {
  const { state, today, act } = useFinora()
  const ui = useUI()
  const [form, setForm] = useState<{ edit?: SavingsGoal } | null>(null)
  const [del, setDel] = useState<SavingsGoal | null>(null)
  const [hist, setHist] = useState<string | null>(null)
  const goals = state.goals.filter((g) => g.status !== 'archived')
  const total = savingsHeld(state)
  const plannedTotal = state.operations.filter((o) => o.kind === 'savings_deposit' && o.status === 'planned' && o.date >= today.slice(0, 7) + '-01').length

  return (
    <>
      <PageHeader title="Épargne" subtitle="Seuls les versements confirmés comptent comme épargne réelle." actions={<><Button onClick={() => ui.openSavingsMove({ mode: 'withdraw' })}><ArrowUpFromLine className="h-4 w-4" />Retirer</Button><Button onClick={() => ui.openSavingsMove({ mode: 'deposit' })}><ArrowDownToLine className="h-4 w-4" />Ajouter de l'argent</Button><Button variant="primary" onClick={() => setForm({})}><Plus className="h-4 w-4" />Nouvel objectif</Button></>} />
      <Card className="mb-4 flex items-center justify-between"><div><div className="text-xs text-white/55">Épargne totale réelle</div><Money cents={total} className="text-3xl font-extrabold text-gold-fin" /></div><PiggyBank className="h-10 w-10 text-gold-fin/60" /></Card>
      {plannedTotal > 0 && <Notice className="mb-4" tone="info">Des contributions sont prévues, mais elles ne comptent pas comme épargne tant que vous ne les avez pas confirmées « Versé ».</Notice>}
      {goals.length === 0 ? <Empty icon={<PiggyBank className="h-10 w-10" />} title="Aucun objectif d'épargne" text="Créez un objectif (vacances, fonds d'urgence, achat important…) pour suivre votre progression." action={<Button variant="primary" onClick={() => setForm({})}>Créer un objectif</Button>} /> : (
        <div className="grid gap-4 md:grid-cols-2">{goals.map((g) => {
          const st = goalStats(state, g, today)
          const moves = sortDesc(state.operations.filter((o) => o.goalId === g.id && o.status === 'done'))
          const planned = state.operations.filter((o) => o.goalId === g.id && o.status === 'planned').sort((a, b) => a.date.localeCompare(b.date))[0]
          return (
            <Card key={g.id}>
              <div className="flex items-start justify-between gap-2"><div><h3 className="text-lg font-bold">{g.name}</h3>{g.description && <p className="text-xs text-white/50">{g.description}</p>}</div>
                <div className="flex items-center gap-1">{st.achieved ? <Badge tone="green">Atteint 🎉</Badge> : <Badge tone="gold">En cours</Badge>}<button aria-label="Modifier" className="rounded p-1.5 text-white/50 hover:bg-white/10" onClick={() => setForm({ edit: g })}><Pencil className="h-4 w-4" /></button><button aria-label="Supprimer" className="rounded p-1.5 text-white/50 hover:bg-rose-500/20 hover:text-rose-300" onClick={() => setDel(g)}><Trash2 className="h-4 w-4" /></button></div></div>
              <div className="mt-3 flex items-end justify-between"><Money cents={st.saved} className="text-2xl font-extrabold" /><span className="text-sm text-white/55">sur {formatEuros(g.targetCents)} · <b className="text-emerald-fin">{Math.round(st.progress * 100)} %</b></span></div>
              <ProgressBar value={st.progress} color="linear-gradient(90deg,#19C995,#F2C45E)" className="mt-2" label={`Progression ${g.name}`} />
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <dt className="text-white/50">Déjà épargné</dt><dd className="text-right font-semibold">{formatEuros(st.saved)}</dd>
                <dt className="text-white/50">Montant restant</dt><dd className="text-right font-semibold">{formatEuros(st.remaining)}</dd>
                <dt className="text-white/50">Contribution prévue</dt><dd className="text-right font-semibold">{g.monthlyPlannedCents ? `${formatEuros(g.monthlyPlannedCents)}/mois` : '—'}</dd>
                <dt className="text-white/50">Rythme nécessaire</dt><dd className="text-right font-semibold">{g.deadline ? (st.neededMonthly === 0 ? '—' : `${formatEuros(st.neededMonthly ?? 0)}/mois`) : 'Pas de date limite'}</dd>
                <dt className="text-white/50">Date limite</dt><dd className="text-right font-semibold">{formatDateFR(g.deadline)}</dd>
                <dt className="text-white/50">Atteinte estimée</dt><dd className="text-right font-semibold">{st.achieved ? 'Atteint' : st.etaDate ? formatDateFR(st.etaDate) : 'Définissez une contribution'}</dd>
              </dl>
              {g.deadline && st.etaDate && !st.achieved && st.etaDate > g.deadline && <Notice tone="warn" className="mt-3">Au rythme prévu, l'objectif sera atteint après la date limite.</Notice>}
              {planned && <p className="mt-2 text-[11px] text-white/40">Prochaine contribution prévue : {formatDateFR(planned.date)} ({formatEuros(planned.amountCents)}) — non comptée tant qu'elle n'est pas versée.</p>}
              <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="primary" onClick={() => ui.openSavingsMove({ mode: 'deposit', goalId: g.id })}>Ajouter</Button><Button size="sm" onClick={() => ui.openSavingsMove({ mode: 'withdraw', goalId: g.id })} disabled={st.saved <= 0}>Retirer</Button><Button size="sm" onClick={() => setHist(hist === g.id ? null : g.id)}>Historique ({moves.length})</Button></div>
              {hist === g.id && <div className="mt-3 border-t border-white/10 pt-2">{moves.length ? moves.map((o) => <OperationRow key={o.id} op={o} quick={false} />) : <p className="py-3 text-center text-xs text-white/40">Aucun mouvement.</p>}</div>}
            </Card>)
        })}</div>
      )}
      <GoalForm req={form} onClose={() => setForm(null)} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger confirmLabel="Supprimer l'objectif" title={`Supprimer « ${del?.name} » ?`} message="L'objectif et tous ses mouvements d'épargne seront supprimés. L'argent correspondant redevient disponible. Cette action est définitive." onConfirm={() => act((s) => deleteGoal(s, del!.id), 'Objectif supprimé.')} />
    </>
  )
}

function GoalForm({ req, onClose }: { req: { edit?: SavingsGoal } | null; onClose: () => void }) {
  const { act } = useFinora()
  const e = req?.edit
  const [name, setName] = useState(''); const [target, setTarget] = useState<Cents | null>(null); const [monthly, setMonthly] = useState<Cents | null>(null)
  const [deadline, setDeadline] = useState(''); const [day, setDay] = useState(1); const [desc, setDesc] = useState(''); const [touched, setTouched] = useState(false)
  const [key, setKey] = useState<string | null>(null)
  const k = req ? (e?.id ?? 'new') : null
  if (k !== key) { setKey(k); if (req) { setName(e?.name ?? ''); setTarget(e?.targetCents ?? null); setMonthly(e?.monthlyPlannedCents ?? null); setDeadline(e?.deadline ?? ''); setDay(e?.contributionDay ?? 1); setDesc(e?.description ?? ''); setTouched(false) } }
  if (!req) return null
  const errName = !name.trim() ? 'Indiquez un nom.' : ''; const errT = !target || target <= 0 ? 'Indiquez un montant cible supérieur à 0.' : ''
  const submit = () => {
    setTouched(true); if (errName || errT) return
    const input = { name, targetCents: target!, monthlyPlannedCents: monthly ?? 0, deadline: deadline || undefined, contributionDay: day, description: desc }
    const ok = e ? act((s, t) => updateGoal(s, e.id, input, t), 'Objectif modifié.') : act((s, t) => addGoal(s, input, t), 'Objectif créé.')
    if (ok) onClose()
  }
  void centsToInput
  return (
    <Modal open onClose={onClose} title={e ? "Modifier l'objectif" : 'Nouvel objectif'} footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={submit}>{e ? 'Enregistrer' : 'Créer'}</Button></>}>
      <div className="space-y-3.5">
        <Field label="Nom" error={touched ? errName : ''}><Input value={name} onChange={(x) => setName(x.target.value)} placeholder="Vacances, fonds d'urgence…" autoFocus maxLength={60} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Montant cible" error={touched ? errT : ''}><MoneyInput value={target} onChange={setTarget} allowZero={false} /></Field><Field label="Contribution mensuelle prévue"><MoneyInput value={monthly} onChange={setMonthly} /></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Date limite (facultatif)"><Input type="date" value={deadline} onChange={(x) => setDeadline(x.target.value)} /></Field><Field label="Jour de contribution"><Input type="number" min={1} max={31} value={day} onChange={(x) => setDay(Math.min(31, Math.max(1, Math.floor(Number(x.target.value) || 1))))} /></Field></div>
        <Field label="Description (facultatif)"><Input value={desc} onChange={(x) => setDesc(x.target.value)} maxLength={160} /></Field>
        <Notice tone="info">La contribution mensuelle crée des versements <b>prévus</b> chaque mois. Ils sont réservés mais ne comptent comme épargne réelle qu'une fois confirmés.</Notice>
      </div>
    </Modal>
  )
}
void SectionTitle
