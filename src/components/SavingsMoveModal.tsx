import { useEffect, useState } from 'react'
import { depositSavings, withdrawSavings } from '../domain/actions'
import { goalSaved } from '../domain/calc'
import type { Cents } from '../domain/money'
import { formatEuros } from '../domain/money'
import { useFinora } from '../store/FinoraProvider'
import { Button, Field, Input, Modal, MoneyInput, Notice, Select } from './ui'

export interface SavingsMoveRequest { mode: 'deposit' | 'withdraw'; goalId?: string; date?: string }

export function SavingsMoveModal({ req, onClose }: { req: SavingsMoveRequest | null; onClose: () => void }) {
  const { state, today, act } = useFinora()
  const [goalId, setGoalId] = useState('')
  const [amount, setAmount] = useState<Cents | null>(null)
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  useEffect(() => {
    if (!req) return
    setGoalId(req.goalId ?? state.goals.find((g) => g.status === 'active')?.id ?? '')
    setAmount(null); setDate(req.date ?? today); setNote(''); setTouched(false)
  }, [req]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!req) return null
  const goals = state.goals.filter((g) => g.status !== 'archived')
  const saved = goalId ? goalSaved(state, goalId) : 0
  const dep = req.mode === 'deposit'
  const future = dep && date > today
  const err = !goalId ? 'Choisissez un objectif.' : amount === null || amount <= 0 ? 'Indiquez un montant supérieur à 0.' : !dep && amount > saved ? `Maximum retirable : ${formatEuros(saved)}.` : ''

  const submit = () => {
    setTouched(true)
    if (err) return
    const ok = act((s) => (dep ? depositSavings(s, goalId, amount!, date, note, !future) : withdrawSavings(s, goalId, amount!, date, note)),
      dep ? (future ? 'Contribution prévue ajoutée (elle ne compte pas encore comme épargne).' : 'Versement enregistré.') : 'Retrait enregistré.')
    if (ok) onClose()
  }
  return (
    <Modal open onClose={onClose} title={dep ? "Ajouter à l'épargne" : "Retirer de l'épargne"} footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={submit}>{dep ? 'Ajouter' : 'Retirer'}</Button></>}>
      {goals.length === 0 ? <Notice tone="info">Créez d'abord un objectif d'épargne.</Notice> : (
        <div className="space-y-3.5">
          <Field label="Objectif"><Select value={goalId} onChange={(e) => setGoalId(e.target.value)}>{goals.map((g) => <option key={g.id} value={g.id}>{g.name} — {formatEuros(goalSaved(state, g.id))} épargnés</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Montant" error={touched ? err : ''}><MoneyInput value={amount} onChange={setAmount} allowZero={false} autoFocus /></Field>
            <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
          <Field label="Note (facultatif)"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} /></Field>
          {future && <Notice tone="info">Date future : ce sera une contribution <b>prévue</b>, réservée dans votre argent disponible mais pas encore comptée comme épargne réelle.</Notice>}
          {!future && dep && <Notice tone="info">Ce versement reste dans votre solde réel ; il est simplement mis de côté (réservé), sans être compté deux fois.</Notice>}
        </div>
      )}
    </Modal>
  )
}
