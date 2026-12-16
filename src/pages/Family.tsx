import { EyeOff, HeartHandshake, Power, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addFamilyPayment, deleteFamilyModule, disableFamily, enableFamily, setFamilyHidden, setupFamily } from '../domain/actions'
import { familyMonth, familyTotals } from '../domain/calc'
import { addMonthsToKey, formatDateFR, formatMonthFR, monthKey } from '../domain/dates'
import type { Cents } from '../domain/money'
import { formatEuros } from '../domain/money'
import { Badge, Button, Card, ConfirmDialog, Empty, Field, Input, Modal, Money, MoneyInput, Notice, PageHeader, SectionTitle, Select } from '../components/ui'
import { OperationRow } from '../components/OperationRow'
import { sortDesc } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'

export default function Family() {
  const { state, today, act } = useFinora()
  const f = state.settings.family
  const [cfg, setCfg] = useState(false)
  const [pay, setPay] = useState<{ exceptional: boolean } | null>(null)
  const [delOpen, setDelOpen] = useState(false)
  const mk = monthKey(today)
  const cur = familyMonth(state, mk)
  const tot = familyTotals(state, Number(today.slice(0, 4)), today)
  const months = Array.from({ length: 12 }, (_, i) => addMonthsToKey(mk, -i)).map((m) => familyMonth(state, m)).filter((m) => m.planned || m.paid)
  const ops = sortDesc(state.operations.filter((o) => o.kind === 'family' && o.status !== 'cancelled'))
  const pending = state.operations.filter((o) => o.kind === 'family' && o.status === 'planned' && monthKey(o.date) === mk)

  if (!f.exists) return (
    <>
      <PageHeader title="Aide familiale — Maman" subtitle="Module facultatif et indépendant." />
      <Empty icon={<HeartHandshake className="h-10 w-10" />} title="Module non activé" text="Planifiez et suivez l'aide que vous apportez. Les sommes prévues sont réservées sans diminuer votre solde réel ; seules les sommes réellement versées le diminuent." action={<Button variant="primary" onClick={() => setCfg(true)}>Activer le module</Button>} />
      <Config open={cfg} onClose={() => setCfg(false)} />
    </>
  )

  return (
    <>
      <PageHeader title={f.label} subtitle="Prévu et versé sont distincts : seul le versé diminue votre solde réel, une seule fois."
        actions={f.enabled ? <><Button variant="primary" onClick={() => setPay({ exceptional: false })}>Enregistrer un versement</Button><Button onClick={() => setPay({ exceptional: true })}>Versement exceptionnel</Button><Button onClick={() => setCfg(true)}><Settings2 className="h-4 w-4" />Configurer</Button></> : <Button variant="primary" onClick={() => act((s, t) => enableFamily(s, t), 'Module réactivé.')}><Power className="h-4 w-4" />Réactiver</Button>} />
      {!f.enabled && <Notice tone="warn" className="mb-4">Module désactivé : aucune nouvelle réservation n'est appliquée. Votre historique est conservé.</Notice>}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card><div className="text-xs text-white/55">Prévu ce mois-ci</div><Money cents={cur.planned} className="mt-1 block text-xl font-extrabold" /></Card>
        <Card><div className="text-xs text-white/55">Réellement versé</div><Money cents={cur.paid} className="mt-1 block text-xl font-extrabold text-emerald-fin" /></Card>
        <Card><div className="text-xs text-white/55">Restant à verser</div><Money cents={cur.remaining} className="mt-1 block text-xl font-extrabold text-gold-fin" /></Card>
        <Card><div className="text-xs text-white/55">Total {today.slice(0, 4)} / depuis le début</div><div className="mt-1 text-lg font-extrabold tabular-nums">{formatEuros(tot.year)}</div><div className="text-xs text-white/50">{formatEuros(tot.all)} au total</div></Card>
      </div>
      {f.enabled && pending.length > 0 && <Card className="mb-4"><SectionTitle>À verser ce mois-ci</SectionTitle>{pending.map((o) => <OperationRow key={o.id} op={o} />)}</Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><SectionTitle>Historique mensuel</SectionTitle>{months.length ? <ul className="divide-y divide-white/5 text-sm">{months.map((m) => <li key={m.month} className="flex items-center justify-between py-2"><span className="capitalize">{formatMonthFR(m.month)}</span><span className="tabular-nums text-white/60">prévu {formatEuros(m.planned)} · <b className="text-white">versé {formatEuros(m.paid)}</b></span></li>)}</ul> : <p className="py-6 text-center text-sm text-white/40">Aucun historique.</p>}</Card>
        <Card><SectionTitle>Tous les versements</SectionTitle>{ops.length ? ops.slice(0, 20).map((o) => <OperationRow key={o.id} op={o} />) : <p className="py-6 text-center text-sm text-white/40">Aucun versement enregistré.</p>}</Card>
      </div>
      <Card className="mt-4"><SectionTitle>Gérer le module</SectionTitle><div className="flex flex-wrap gap-2">
        {f.enabled && <Button onClick={() => act((s, t) => disableFamily(s, t), 'Module désactivé, historique conservé.')}><Power className="h-4 w-4" />Désactiver</Button>}
        <Button onClick={() => act((s) => setFamilyHidden(s, !f.hidden), f.hidden ? 'Module à nouveau visible dans le menu.' : 'Module masqué du menu (réactivable dans Paramètres).')}><EyeOff className="h-4 w-4" />{f.hidden ? 'Afficher dans le menu' : 'Masquer du menu'}</Button>
        <Button variant="danger" onClick={() => setDelOpen(true)}><Trash2 className="h-4 w-4" />Supprimer le module</Button></div>
        {f.hidden && <Badge tone="gold">Masqué du menu</Badge>}</Card>
      <Config open={cfg} onClose={() => setCfg(false)} />
      <PayModal req={pay} onClose={() => setPay(null)} />
      <ConfirmDialog open={delOpen} onClose={() => setDelOpen(false)} danger confirmLabel="Supprimer définitivement" title="Supprimer le module ?" message="Le module ET tout son historique de versements seront effacés. Votre solde réel sera recalculé sans ces versements. Préférez « Désactiver » pour conserver l'historique." onConfirm={() => act((s) => deleteFamilyModule(s), 'Module supprimé.')} />
    </>
  )
}

function Config({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, act } = useFinora()
  const f = state.settings.family
  const [budget, setBudget] = useState<Cents | null>(null); const [planned, setPlanned] = useState<Cents | null>(null); const [freq, setFreq] = useState<'weekly' | 'monthly' | 'yearly'>('monthly'); const [day, setDay] = useState(5); const [was, setWas] = useState(false)
  if (open !== was) { setWas(open); if (open) { setBudget(f.monthlyBudgetCents || null); setPlanned(f.plannedAmountCents || null); setFreq(f.frequency as any); setDay(f.plannedDay) } }
  if (!open) return null
  return (
    <Modal open onClose={onClose} title="Aide familiale — configuration" footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={() => { if (act((s, t) => setupFamily(s, { monthlyBudgetCents: budget ?? 0, plannedAmountCents: planned ?? 0, frequency: freq, plannedDay: day }, t), 'Module configuré.')) onClose() }}>Enregistrer</Button></>}>
      <div className="space-y-3.5">
        <Field label="Budget mensuel"><MoneyInput value={budget} onChange={setBudget} /></Field>
        <Field label="Montant prévu à chaque versement" hint="Peut varier : ajustez-le ensuite sur chaque versement."><MoneyInput value={planned} onChange={setPlanned} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Fréquence"><Select value={freq} onChange={(e) => setFreq(e.target.value as any)}><option value="monthly">Mensuelle</option><option value="weekly">Hebdomadaire</option><option value="yearly">Annuelle</option></Select></Field><Field label="Jour prévu"><Input type="number" min={1} max={31} value={day} onChange={(e) => setDay(Math.min(31, Math.max(1, Math.floor(Number(e.target.value) || 1))))} /></Field></div>
        <Notice tone="info">Les versements prévus sont réservés dans votre argent disponible mais ne diminuent pas votre solde réel.</Notice>
      </div>
    </Modal>
  )
}

function PayModal({ req, onClose }: { req: { exceptional: boolean } | null; onClose: () => void }) {
  const { state, today, act } = useFinora()
  const [amount, setAmount] = useState<Cents | null>(null); const [date, setDate] = useState(today); const [note, setNote] = useState(''); const [k, setK] = useState<object | null>(null); const [touched, setTouched] = useState(false)
  if (req !== k) { setK(req); if (req) { setAmount(req.exceptional ? null : state.settings.family.plannedAmountCents || null); setDate(today); setNote(''); setTouched(false) } }
  if (!req) return null
  const err = !amount || amount <= 0 ? 'Indiquez un montant supérieur à 0.' : ''
  return (
    <Modal open onClose={onClose} title={req.exceptional ? 'Versement exceptionnel' : 'Enregistrer un versement'} footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={() => { setTouched(true); if (err) return; if (act((s) => addFamilyPayment(s, amount!, date, req.exceptional, note), 'Versement enregistré : votre solde réel a été diminué une fois.')) onClose() }}>Enregistrer</Button></>}>
      <div className="space-y-3.5"><div className="grid grid-cols-2 gap-3"><Field label="Montant versé" error={touched ? err : ''}><MoneyInput value={amount} onChange={setAmount} allowZero={false} autoFocus /></Field><Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field></div>
        <Field label="Note (facultatif)"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={100} /></Field>
        <Notice tone="info">Ce versement diminue votre solde réel. Pour confirmer une échéance déjà prévue, utilisez plutôt le bouton « Versé » de la liste : cela évite de la compter deux fois.</Notice></div>
    </Modal>
  )
}
void formatDateFR
