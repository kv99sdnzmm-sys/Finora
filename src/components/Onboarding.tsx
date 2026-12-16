import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { addGoal, addOperation, allocateToEnvelope, finishOnboarding, setPleasure, setupFamily, updateSettings } from '../domain/actions'
import { loadDemo } from '../domain/demo'
import type { Cents } from '../domain/money'
import type { Frequency } from '../domain/types'
import { useFinora } from '../store/FinoraProvider'
import { Logo } from './Logo'
import { Button, Field, Input, MoneyInput, Notice, Select } from './ui'

const STEPS = ['Bienvenue', 'Solde', 'Revenus', 'Dépenses fixes', 'Épargne', 'Enveloppes', 'Plaisir', 'Famille']

export function Onboarding() {
  const { state, today, act } = useFinora()
  const [step, setStep] = useState(0)
  const [start, setStart] = useState(today)
  const [balance, setBalance] = useState<Cents | null>(0)
  const [inc, setInc] = useState({ name: 'Salaire', amount: null as Cents | null, date: today, freq: 'monthly' as Frequency })
  const [fixed, setFixed] = useState<{ name: string; amount: Cents | null; day: number }[]>([
    { name: 'Loyer', amount: null, day: 1 }, { name: 'Internet / Wi-Fi', amount: null, day: 5 }, { name: 'Téléphone', amount: null, day: 8 }, { name: 'Salle de sport', amount: null, day: 10 },
  ])
  const [goal, setGoal] = useState({ name: '', target: null as Cents | null, monthly: null as Cents | null })
  const [env, setEnv] = useState({ courses: null as Cents | null, loisirs: null as Cents | null, imprevus: null as Cents | null })
  const [pleasure, setPl] = useState<Cents | null>(null)
  const [fam, setFam] = useState({ on: false, amount: null as Cents | null, day: 5 })

  const day = (n: number) => { const [y, m] = today.split('-'); return `${y}-${m}-${String(Math.min(n, 28)).padStart(2, '0')}` }
  const finish = () => {
    const ok = act((s, t) => {
      let n = updateSettings(s, { startDate: start, openingBalanceCents: balance ?? 0 })
      if (inc.amount && inc.amount > 0) n = addOperation(n, { kind: 'income', name: inc.name || 'Revenu', amountCents: inc.amount, date: inc.date, frequency: inc.freq, categoryId: 'cat_salaire' }, t)
      for (const f of fixed) if (f.amount && f.amount > 0) {
        const cat = f.name.startsWith('Loyer') ? 'cat_logement' : f.name.startsWith('Internet') ? 'cat_internet' : f.name.startsWith('Tél') ? 'cat_telephone' : f.name.startsWith('Salle') ? 'cat_sport' : 'cat_factures'
        n = addOperation(n, { kind: 'expense', name: f.name, amountCents: f.amount, date: day(f.day), frequency: 'monthly', categoryId: cat }, t)
      }
      if (goal.name.trim() && goal.target && goal.target > 0) n = addGoal(n, { name: goal.name, targetCents: goal.target, monthlyPlannedCents: goal.monthly ?? 0 }, t)
      const alloc: [string, Cents | null][] = [['env_courses', env.courses], ['env_loisirs', env.loisirs], ['env_imprevus', env.imprevus]]
      for (const [id, v] of alloc) if (v && v > 0) n = allocateToEnvelope(n, id, v, t)
      if (pleasure && pleasure > 0) n = setPleasure(n, pleasure)
      if (fam.on) n = setupFamily(n, { monthlyBudgetCents: fam.amount ?? 0, plannedAmountCents: fam.amount ?? 0, frequency: 'monthly', plannedDay: fam.day }, t)
      return finishOnboarding(n)
    }, 'Finora est prêt. Bienvenue !')
    void ok
  }
  const skipAll = () => act((s, t) => finishOnboarding(updateSettings(s, { startDate: t })), 'Vous pourrez tout configurer plus tard.')
  const demo = () => act((s, t) => finishOnboarding(loadDemo(s, t)), 'Données de démonstration chargées : supprimables dans Paramètres.')
  const last = step === STEPS.length - 1
  void state

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-6">
      <div className="mb-6 flex items-center gap-3"><Logo size={44} /><div><div className="text-xl font-extrabold">Finora</div><div className="text-xs text-white/50">Gérez · Épargnez · Réalisez vos projets</div></div></div>
      <div className="mb-5 flex gap-1" aria-label={`Étape ${step + 1} sur ${STEPS.length}`}>{STEPS.map((s, i) => <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-emerald-fin' : 'bg-white/10'}`} />)}</div>

      <div className="card card-pad flex-1 animate-fadeUp" key={step}>
        {step === 0 && <div className="space-y-4">
          <h1 className="text-2xl font-extrabold">Configurons Finora</h1>
          <p className="text-white/70">Quelques questions pour démarrer. Vous pouvez ignorer n'importe quelle étape et tout compléter plus tard.</p>
          <Notice tone="ok"><ShieldCheck className="mr-1 inline h-4 w-4" />Aucune connexion bancaire. Vos données sont saisies par vous et stockées uniquement sur cet appareil.</Notice>
          <div className="flex flex-wrap gap-2 pt-2"><Button variant="ghost" onClick={demo}>Essayer avec des données de démo</Button><Button variant="ghost" onClick={skipAll}>Tout ignorer, commencer vide</Button></div>
        </div>}
        {step === 1 && <div className="space-y-4"><h2 className="text-xl font-bold">Votre point de départ</h2>
          <Field label="Solde actuel de votre compte" hint="Le montant réel que vous avez aujourd'hui."><MoneyInput value={balance} onChange={setBalance} /></Field>
          <Field label="Date de départ"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field></div>}
        {step === 2 && <div className="space-y-4"><h2 className="text-xl font-bold">Votre premier revenu</h2><p className="text-sm text-white/55">Il sera prévu, puis marqué « Encaissé » quand vous le recevrez.</p>
          <Field label="Nom"><Input value={inc.name} onChange={(e) => setInc({ ...inc, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Montant"><MoneyInput value={inc.amount} onChange={(v) => setInc({ ...inc, amount: v })} /></Field><Field label="Prochaine date"><Input type="date" value={inc.date} onChange={(e) => setInc({ ...inc, date: e.target.value })} /></Field></div>
          <Field label="Fréquence"><Select value={inc.freq} onChange={(e) => setInc({ ...inc, freq: e.target.value as Frequency })}><option value="monthly">Mensuelle</option><option value="weekly">Hebdomadaire</option><option value="yearly">Annuelle</option><option value="once">Ponctuelle</option></Select></Field></div>}
        {step === 3 && <div className="space-y-3"><h2 className="text-xl font-bold">Dépenses fixes mensuelles</h2><p className="text-sm text-white/55">Laissez vide ce qui ne vous concerne pas.</p>
          {fixed.map((f, i) => <div key={i} className="grid grid-cols-[1fr_7rem_4rem] gap-2">
            <Input value={f.name} onChange={(e) => setFixed(fixed.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Nom" />
            <MoneyInput value={f.amount} onChange={(v) => setFixed(fixed.map((x, j) => (j === i ? { ...x, amount: v } : x)))} />
            <Input type="number" min={1} max={28} value={f.day} aria-label="Jour du mois" onChange={(e) => setFixed(fixed.map((x, j) => (j === i ? { ...x, day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) } : x)))} /></div>)}
          <Button size="sm" onClick={() => setFixed([...fixed, { name: '', amount: null, day: 1 }])}>+ Ajouter une ligne</Button></div>}
        {step === 4 && <div className="space-y-4"><h2 className="text-xl font-bold">Un objectif d'épargne</h2>
          <Field label="Nom"><Input value={goal.name} placeholder="Vacances, fonds d'urgence…" onChange={(e) => setGoal({ ...goal, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Montant cible"><MoneyInput value={goal.target} onChange={(v) => setGoal({ ...goal, target: v })} /></Field><Field label="Contribution mensuelle"><MoneyInput value={goal.monthly} onChange={(v) => setGoal({ ...goal, monthly: v })} /></Field></div></div>}
        {step === 5 && <div className="space-y-4"><h2 className="text-xl font-bold">Enveloppes</h2><p className="text-sm text-white/55">Affectez de l'argent à vos enveloppes (réservation virtuelle, votre solde ne change pas).</p>
          <div className="grid grid-cols-3 gap-3"><Field label="Courses"><MoneyInput value={env.courses} onChange={(v) => setEnv({ ...env, courses: v })} /></Field><Field label="Loisirs"><MoneyInput value={env.loisirs} onChange={(v) => setEnv({ ...env, loisirs: v })} /></Field><Field label="Imprévus"><MoneyInput value={env.imprevus} onChange={(v) => setEnv({ ...env, imprevus: v })} /></Field></div></div>}
        {step === 6 && <div className="space-y-4"><h2 className="text-xl font-bold">Budget plaisir</h2><Field label="Limite mensuelle" hint="Alertes à 75 %, 90 % et 100 %."><MoneyInput value={pleasure} onChange={setPl} /></Field></div>}
        {step === 7 && <div className="space-y-4"><h2 className="text-xl font-bold">Aide familiale — Maman</h2><p className="text-sm text-white/55">Module facultatif, activable ou masquable à tout moment.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-emerald-400" checked={fam.on} onChange={(e) => setFam({ ...fam, on: e.target.checked })} />Activer ce module</label>
          {fam.on && <div className="grid grid-cols-2 gap-3"><Field label="Montant mensuel prévu"><MoneyInput value={fam.amount} onChange={(v) => setFam({ ...fam, amount: v })} /></Field><Field label="Jour de versement"><Input type="number" min={1} max={28} value={fam.day} onChange={(e) => setFam({ ...fam, day: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })} /></Field></div>}</div>}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 pb-safe">
        <Button disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft className="h-4 w-4" />Retour</Button>
        <div className="flex gap-2">
          {step > 0 && !last && <Button onClick={() => setStep(step + 1)}>Passer</Button>}
          {!last ? <Button variant="primary" onClick={() => setStep(step + 1)}>{step === 0 ? 'Commencer' : 'Suivant'}<ArrowRight className="h-4 w-4" /></Button> : <Button variant="primary" onClick={finish}><Check className="h-4 w-4" />Terminer</Button>}
        </div>
      </div>
    </div>
  )
}
