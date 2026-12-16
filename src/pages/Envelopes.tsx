import { ArrowLeftRight, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { addEnvelope, allocateToEnvelope, allocationWarning, deleteEnvelope, deleteEnvelopeMovement, releaseFromEnvelope, transferBetweenEnvelopes, updateEnvelope } from '../domain/actions'
import { availability, envelopeBalance, envelopeSpentInMonth } from '../domain/calc'
import { formatDateFR, monthKey } from '../domain/dates'
import type { Cents } from '../domain/money'
import { formatEuros } from '../domain/money'
import type { Envelope } from '../domain/types'
import { Badge, Button, Card, ConfirmDialog, Empty, Field, Input, Modal, Money, MoneyInput, Notice, PageHeader, ProgressBar, SectionTitle, Select } from '../components/ui'
import { useFinora } from '../store/FinoraProvider'

type Mode = 'allocate' | 'release' | 'transfer'

export default function Envelopes() {
  const { state, today, act } = useFinora()
  const [form, setForm] = useState<{ edit?: Envelope } | null>(null)
  const [move, setMove] = useState<{ mode: Mode; envId?: string } | null>(null)
  const [del, setDel] = useState<Envelope | null>(null)
  const [histId, setHistId] = useState<string | null>(null)
  const av = availability(state, today)
  const mk = monthKey(today)
  const movesFor = (id: string) => state.envelopeMovements.filter((m) => m.fromId === id || m.toId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const name = (id: string | null) => (id ? state.envelopes.find((e) => e.id === id)?.name ?? '—' : 'Solde général')

  return (
    <>
      <PageHeader title="Enveloppes" subtitle="Des réservations virtuelles : elles ne changent jamais votre solde réel et ne créent ni revenu ni dépense."
        actions={<><Button onClick={() => setMove({ mode: 'transfer' })}><ArrowLeftRight className="h-4 w-4" />Transférer</Button><Button onClick={() => setMove({ mode: 'allocate' })}>Affecter de l'argent</Button><Button variant="primary" onClick={() => setForm({})}><Plus className="h-4 w-4" />Nouvelle enveloppe</Button></>} />
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><div className="text-xs text-white/55">Argent libre actuel</div><Money cents={av.free} className="text-2xl font-extrabold text-emerald-fin" /></div><p className="max-w-md text-xs text-white/45">Une dépense réglée liée à une enveloppe la diminue automatiquement. Un transfert entre enveloppes déplace seulement la réservation.</p></Card>
      {state.envelopes.length === 0 ? <Empty icon={<Wallet className="h-10 w-10" />} title="Aucune enveloppe" action={<Button variant="primary" onClick={() => setForm({})}>Créer une enveloppe</Button>} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{state.envelopes.map((e) => {
          const bal = envelopeBalance(state, e.id)
          const spent = envelopeSpentInMonth(state, e.id, mk)
          const mv = movesFor(e.id)
          return (
            <Card key={e.id}>
              <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: e.color }} /><h3 className="font-bold">{e.name}</h3>{e.kind !== 'normal' && <Badge tone={e.kind === 'savings' ? 'gold' : 'blue'}>{e.kind === 'savings' ? 'Épargne' : 'Libre'}</Badge>}</div>
                <div className="flex"><button aria-label="Modifier" className="rounded p-1.5 text-white/50 hover:bg-white/10" onClick={() => setForm({ edit: e })}><Pencil className="h-4 w-4" /></button><button aria-label="Supprimer" className="rounded p-1.5 text-white/50 hover:bg-rose-500/20 hover:text-rose-300" onClick={() => setDel(e)}><Trash2 className="h-4 w-4" /></button></div></div>
              <Money cents={bal} className={`mt-3 block text-2xl font-extrabold ${bal < 0 ? 'text-rose-300' : ''}`} />
              {e.budgetCents > 0 && <><ProgressBar value={Math.max(0, bal) / e.budgetCents} color={e.color} className="mt-2" label={`Remplissage ${e.name}`} /><div className="mt-1 text-[11px] text-white/45">Budget {formatEuros(e.budgetCents)} · dépensé ce mois-ci {formatEuros(spent)}</div></>}
              {bal < 0 && <Notice tone="warn" className="mt-2">Cette enveloppe est à découvert : affectez-lui de l'argent.</Notice>}
              <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => setMove({ mode: 'allocate', envId: e.id })}>Affecter</Button><Button size="sm" onClick={() => setMove({ mode: 'transfer', envId: e.id })}>Transférer</Button><Button size="sm" onClick={() => setHistId(histId === e.id ? null : e.id)}>Historique ({mv.length})</Button></div>
              {histId === e.id && <ul className="mt-3 divide-y divide-white/5 border-t border-white/10 text-xs">{mv.length === 0 && <li className="py-3 text-center text-white/40">Aucun mouvement.</li>}{mv.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2"><span>{formatDateFR(m.date)} · {name(m.fromId)} → {name(m.toId)}{m.note ? ` · ${m.note}` : ''}</span><span className="flex items-center gap-1"><b className={m.toId === e.id ? 'text-emerald-fin' : 'text-rose-300'}>{m.toId === e.id ? '+' : '−'}{formatEuros(m.amountCents)}</b><button aria-label="Annuler ce mouvement" className="text-white/40 hover:text-rose-300" onClick={() => act((s) => deleteEnvelopeMovement(s, m.id), 'Mouvement annulé.')}><Trash2 className="h-3.5 w-3.5" /></button></span></li>))}</ul>}
            </Card>)
        })}</div>
      )}
      <EnvelopeForm req={form} onClose={() => setForm(null)} />
      <MoveModal req={move} onClose={() => setMove(null)} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger confirmLabel="Supprimer" title={`Supprimer « ${del?.name} » ?`} message="Son solde est libéré (aucun revenu ni dépense n'est créé). Les dépenses liées sont conservées sans enveloppe." onConfirm={() => act((s) => deleteEnvelope(s, del!.id), 'Enveloppe supprimée.')} />
    </>
  )
}

function EnvelopeForm({ req, onClose }: { req: { edit?: Envelope } | null; onClose: () => void }) {
  const { act } = useFinora()
  const e = req?.edit
  const [name, setName] = useState(''); const [budget, setBudget] = useState<Cents | null>(null); const [color, setColor] = useState('#19C995'); const [key, setKey] = useState<string | null>(null)
  const k = req ? e?.id ?? 'new' : null
  if (k !== key) { setKey(k); if (req) { setName(e?.name ?? ''); setBudget(e?.budgetCents ?? null); setColor(e?.color ?? '#19C995') } }
  if (!req) return null
  const submit = () => { const ok = e ? act((s) => updateEnvelope(s, e.id, { name, budgetCents: budget ?? 0, color }), 'Enveloppe modifiée.') : act((s) => addEnvelope(s, { name, budgetCents: budget ?? 0, color }), 'Enveloppe créée.'); if (ok) onClose() }
  return (
    <Modal open onClose={onClose} title={e ? "Modifier l'enveloppe" : 'Nouvelle enveloppe'} footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={submit}>{e ? 'Enregistrer' : 'Créer'}</Button></>}>
      <div className="space-y-3.5"><Field label="Nom"><Input value={name} onChange={(x) => setName(x.target.value)} autoFocus maxLength={40} /></Field>
        <Field label="Budget cible (facultatif)"><MoneyInput value={budget} onChange={setBudget} /></Field>
        <Field label="Couleur"><input type="color" value={color} onChange={(x) => setColor(x.target.value)} className="h-10 w-20 rounded-lg border border-white/10 bg-transparent" /></Field></div>
    </Modal>
  )
}

function MoveModal({ req, onClose }: { req: { mode: Mode; envId?: string } | null; onClose: () => void }) {
  const { state, today, act } = useFinora()
  const [mode, setMode] = useState<Mode>('allocate'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [amount, setAmount] = useState<Cents | null>(null); const [date, setDate] = useState(today); const [note, setNote] = useState(''); const [key, setKey] = useState<object | null>(null); const [touched, setTouched] = useState(false)
  if (req !== key) { setKey(req); if (req) { setMode(req.mode); setFrom(req.mode === 'transfer' ? req.envId ?? '' : req.envId ?? ''); setTo(req.mode === 'allocate' ? req.envId ?? '' : ''); setAmount(null); setDate(today); setNote(''); setTouched(false) } }
  if (!req) return null
  const envs = state.envelopes
  const warn = mode === 'allocate' && amount ? allocationWarning(state, today, amount) : null
  const srcBal = from ? envelopeBalance(state, from) : 0
  const err = !amount || amount <= 0 ? 'Indiquez un montant supérieur à 0.' : mode === 'allocate' && !to ? 'Choisissez une enveloppe.' : mode !== 'allocate' && !from ? 'Choisissez l\'enveloppe source.' : mode === 'transfer' && (!to || to === from) ? 'Choisissez deux enveloppes différentes.' : mode !== 'allocate' && amount > srcBal ? `Solde insuffisant (${formatEuros(srcBal)}).` : ''
  const submit = () => {
    setTouched(true); if (err) return
    const ok = mode === 'allocate' ? act((s) => allocateToEnvelope(s, to, amount!, date, note), 'Argent affecté.') : mode === 'release' ? act((s) => releaseFromEnvelope(s, from, amount!, date, note), 'Argent libéré.') : act((s) => transferBetweenEnvelopes(s, from, to, amount!, date, note), 'Transfert effectué (aucune dépense créée).')
    if (ok) onClose()
  }
  const sel = (v: string, set: (x: string) => void, label: string, ex?: string) => <Field label={label}><Select value={v} onChange={(x) => set(x.target.value)}><option value="">— Choisir —</option>{envs.filter((e) => e.id !== ex).map((e) => <option key={e.id} value={e.id}>{e.name} ({formatEuros(envelopeBalance(state, e.id))})</option>)}</Select></Field>
  return (
    <Modal open onClose={onClose} title="Mouvement d'enveloppe" footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={submit}>Valider</Button></>}>
      <div className="space-y-3.5">
        <Field label="Type"><Select value={mode} onChange={(x) => setMode(x.target.value as Mode)}><option value="allocate">Affecter de l'argent à une enveloppe</option><option value="transfer">Transférer entre deux enveloppes</option><option value="release">Libérer de l'argent d'une enveloppe</option></Select></Field>
        {mode !== 'allocate' && sel(from, setFrom, 'Depuis')}
        {mode !== 'release' && sel(to, setTo, mode === 'allocate' ? 'Vers' : 'Vers', mode === 'transfer' ? from : undefined)}
        <div className="grid grid-cols-2 gap-3"><Field label="Montant" error={touched ? err : ''}><MoneyInput value={amount} onChange={setAmount} allowZero={false} autoFocus /></Field><Field label="Date"><Input type="date" value={date} onChange={(x) => setDate(x.target.value)} /></Field></div>
        <Field label="Note (facultatif)"><Input value={note} onChange={(x) => setNote(x.target.value)} maxLength={100} /></Field>
        {warn && <Notice tone="warn">{warn}</Notice>}
        <Notice tone="info">Ce mouvement est virtuel : votre solde réel ne change pas et aucun revenu ni dépense n'est créé.</Notice>
      </div>
    </Modal>
  )
}
void SectionTitle
