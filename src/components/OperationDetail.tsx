import { Pause, Pencil, Play, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteOperation, markDone, markPlanned, resumeSeries, suspendSeries, type DeleteScope } from '../domain/actions'
import { formatDateFR } from '../domain/dates'
import type { Cents } from '../domain/money'
import { formatEuros } from '../domain/money'
import { FREQ_LABEL, OP_KIND_LABEL } from '../domain/types'
import { confirmVerb, doneWord, statusLabel } from '../lib/labels'
import { catOf } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'
import { Badge, Button, ConfirmDialog, Field, Input, Modal, MoneyInput, Notice } from './ui'

export function OperationDetail({ id, startConfirm, onClose }: { id: string | null; startConfirm?: boolean; onClose: () => void }) {
  const { state, today, act } = useFinora()
  const ui = useUI()
  const op = id ? state.operations.find((o) => o.id === id) : undefined
  const [confirming, setConfirming] = useState(false)
  const [amount, setAmount] = useState<Cents | null>(null)
  const [date, setDate] = useState(today)
  const [delOpen, setDelOpen] = useState(false)
  const [delScope, setDelScope] = useState<DeleteScope>('one')
  const [serOpen, setSerOpen] = useState(false)

  useEffect(() => {
    if (op) { setConfirming(!!startConfirm && op.status === 'planned'); setAmount(op.amountCents); setDate(today); setDelScope('one') }
  }, [id, startConfirm]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!op) return null
  const cat = catOf(state, op.categoryId)
  const env = state.envelopes.find((e) => e.id === op.envelopeId)
  const goal = state.goals.find((g) => g.id === op.goalId)
  const series = op.seriesId ? state.series.find((s) => s.id === op.seriesId) : undefined
  const isSavings = op.kind === 'savings_deposit' || op.kind === 'savings_withdrawal'
  const verb = confirmVerb(op.kind)

  const doConfirm = () => {
    if (amount === null || amount <= 0) return
    if (act((s, t) => markDone(s, op.id, { amountCents: amount, doneDate: date }, t), `${doneWord(op.kind)} : enregistré.`)) { setConfirming(false); onClose() }
  }

  return (
    <>
      <Modal open onClose={onClose} title={op.name} wide footer={
        !confirming ? <>
          {op.status === 'planned' && <Button variant="primary" onClick={() => setConfirming(true)}>{verb}</Button>}
          {op.status === 'done' && op.kind !== 'savings_withdrawal' && <Button onClick={() => act((s) => markPlanned(s, op.id), 'Remis en prévision : votre solde a été recalculé.')}><Undo2 className="h-4 w-4" />Annuler « {verb.toLowerCase()} »</Button>}
          {!isSavings && op.status !== 'cancelled' && <Button onClick={() => { ui.openForm({ kind: op.kind as 'income' | 'expense' | 'family', editId: op.id }); onClose() }}><Pencil className="h-4 w-4" />Modifier</Button>}
          {op.status !== 'cancelled' && <Button variant="danger" onClick={() => setDelOpen(true)}><Trash2 className="h-4 w-4" />Supprimer</Button>}
        </> : <>
          <Button onClick={() => setConfirming(false)}>Retour</Button>
          <Button variant="primary" onClick={doConfirm} disabled={amount === null || amount <= 0}>Confirmer : {verb.toLowerCase()}</Button>
        </>
      }>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-3xl font-extrabold tabular-nums">{formatEuros(op.amountCents)}</div>
            {op.plannedCents !== op.amountCents && op.plannedCents > 0 && <div className="text-xs text-white/50">Prévu : {formatEuros(op.plannedCents)}</div>}
          </div>
          <Badge tone={op.status === 'done' ? 'green' : op.status === 'cancelled' ? 'neutral' : 'gold'}>{statusLabel(op)}</Badge>
        </div>

        {confirming ? (
          <div className="space-y-3">
            <Notice tone="info">{op.kind === 'income' ? "L'encaissement ajoute ce montant à votre solde réel." : op.kind === 'expense' ? 'Le règlement retire ce montant de votre solde réel (une seule fois).' : 'Le versement retire ce montant de votre solde réel (une seule fois).'}</Notice>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Montant réel"><MoneyInput value={amount} onChange={setAmount} allowZero={false} autoFocus /></Field>
              <Field label={op.kind === 'income' ? "Date d'encaissement" : 'Date de règlement'}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
            <dt className="text-white/50">Type</dt><dd>{OP_KIND_LABEL[op.kind]}</dd>
            {cat && <><dt className="text-white/50">Catégorie</dt><dd className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: cat.color }} />{cat.name}</dd></>}
            {goal && <><dt className="text-white/50">Objectif</dt><dd>{goal.name}</dd></>}
            {env && <><dt className="text-white/50">Enveloppe</dt><dd>{env.name}</dd></>}
            <dt className="text-white/50">{op.kind === 'income' ? 'Date prévue' : "Échéance"}</dt><dd>{formatDateFR(op.date)}</dd>
            {op.doneDate && <><dt className="text-white/50">{op.kind === 'income' ? 'Encaissé le' : op.kind === 'expense' ? 'Réglé le' : 'Versé le'}</dt><dd>{formatDateFR(op.doneDate)}</dd></>}
            {series && <><dt className="text-white/50">Récurrence</dt><dd>{FREQ_LABEL[series.frequency]}{series.status === 'suspended' ? ' · suspendue' : ''}{op.overridden ? ' · occurrence modifiée' : ''}</dd></>}
            {op.description && <><dt className="text-white/50">Description</dt><dd>{op.description}</dd></>}
          </dl>
        )}

        {!confirming && series && series.status !== 'deleted' && (
          <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">Récurrence « {series.name} »</p>
            {series.status === 'active'
              ? <Button size="sm" onClick={() => setSerOpen(true)}><Pause className="h-3.5 w-3.5" />Suspendre la récurrence</Button>
              : <Button size="sm" onClick={() => act((s, t) => resumeSeries(s, series.id, t), 'Récurrence reprise.')}><Play className="h-3.5 w-3.5" />Reprendre la récurrence</Button>}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={serOpen} onClose={() => setSerOpen(false)} title="Suspendre la récurrence ?" confirmLabel="Suspendre"
        message="Les échéances futures encore prévues sont retirées et aucune nouvelle ne sera créée. Votre historique (opérations déjà confirmées) est conservé. Vous pourrez la reprendre à tout moment."
        onConfirm={() => act((s, t) => suspendSeries(s, series!.id, t), 'Récurrence suspendue.')} />

      <ConfirmDialog open={delOpen} onClose={() => setDelOpen(false)} title="Supprimer cette opération ?" danger confirmLabel="Supprimer"
        onConfirm={() => { if (act((s, t) => deleteOperation(s, op.id, series ? delScope : 'one', t), 'Supprimé.')) onClose() }}>
        {op.status === 'done' && <Notice tone="warn" className="mb-3">Cette opération est confirmée : la supprimer modifiera votre solde réel.</Notice>}
        {series ? (
          <div className="space-y-1.5 text-sm">
            {([['one', 'Cette occurrence uniquement', ''], ['future', 'Cette occurrence et toutes les suivantes', 'Les occurrences déjà confirmées avant sont conservées.'], ['series', 'Toute la récurrence à venir', "L'historique déjà enregistré est conservé."]] as const).map(([v, l, h]) => (
              <label key={v} className="flex items-start gap-2 rounded-lg p-2 hover:bg-white/5"><input type="radio" className="mt-1" checked={delScope === v} onChange={() => setDelScope(v)} /><span>{l}{h && <><br /><span className="text-xs text-white/45">{h}</span></>}</span></label>
            ))}
          </div>
        ) : <p className="text-sm text-white/70">Cette action est définitive.</p>}
      </ConfirmDialog>
    </>
  )
}
