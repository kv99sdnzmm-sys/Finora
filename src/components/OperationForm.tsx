import { useEffect, useMemo, useState } from 'react'
import { addOperation, updateOperation, type EditScope } from '../domain/actions'
import { formatDateFR } from '../domain/dates'
import type { Cents } from '../domain/money'
import type { CustomUnit, Frequency, Operation } from '../domain/types'
import { FREQ_LABEL } from '../domain/types'
import { useFinora } from '../store/FinoraProvider'
import { Button, Field, Input, Modal, MoneyInput, Notice, Select } from './ui'

type FormKind = 'income' | 'expense' | 'family'

export interface FormRequest {
  kind: FormKind
  editId?: string
  date?: string
  scope?: EditScope
}

const TITLES: Record<FormKind, [string, string]> = {
  income: ['Nouveau revenu', 'Modifier le revenu'],
  expense: ['Nouvelle dépense', 'Modifier la dépense'],
  family: ['Aide familiale', "Modifier l'aide familiale"],
}

export function OperationForm({ req, onClose }: { req: FormRequest | null; onClose: () => void }) {
  const { state, today, act } = useFinora()
  const edit = req?.editId ? state.operations.find((o) => o.id === req.editId) : undefined
  const kind = req?.kind ?? 'expense'
  const catKind = kind === 'income' ? 'income' : 'expense'
  const categories = useMemo(() => state.categories.filter((c) => c.kind === catKind), [state.categories, catKind])

  const [name, setName] = useState('')
  const [amount, setAmount] = useState<Cents | null>(null)
  const [categoryId, setCategoryId] = useState('')
  const [envelopeId, setEnvelopeId] = useState('')
  const [date, setDate] = useState(today)
  const [frequency, setFrequency] = useState<Frequency>('once')
  const [customInterval, setCustomInterval] = useState(2)
  const [customUnit, setCustomUnit] = useState<CustomUnit>('weeks')
  const [endDate, setEndDate] = useState('')
  const [description, setDescription] = useState('')
  const [done, setDone] = useState(false)
  const [scope, setScope] = useState<EditScope>('one')
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!req) return
    setTouched(false)
    if (edit) {
      setName(edit.name); setAmount(edit.amountCents); setCategoryId(edit.categoryId ?? ''); setEnvelopeId(edit.envelopeId ?? '')
      setDate(edit.date); setDescription(edit.description ?? ''); setScope(req.scope ?? 'one')
    } else {
      setName(''); setAmount(null); setCategoryId(''); setEnvelopeId(''); setDate(req.date ?? today); setFrequency('once')
      setEndDate(''); setDescription(''); setDone(false); setScope('one')
    }
  }, [req?.editId, req?.kind, req?.date]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!req) return null
  const errors = {
    name: !name.trim() ? 'Indiquez un nom.' : '',
    amount: amount === null || amount <= 0 ? 'Indiquez un montant supérieur à 0.' : '',
    date: !date ? 'Indiquez une date.' : '',
    end: endDate && endDate < date ? 'La date de fin doit être après la première échéance.' : '',
  }
  const invalid = Object.values(errors).some(Boolean)
  const series = edit?.seriesId ? state.series.find((s) => s.id === edit.seriesId) : undefined
  const doneWord = kind === 'income' ? 'Déjà encaissé' : kind === 'expense' ? 'Déjà réglée' : 'Déjà versée'

  const submit = () => {
    setTouched(true)
    if (invalid) return
    const ok = edit
      ? act((s, t) => updateOperation(s, edit.id, { name, amountCents: amount!, categoryId: categoryId || undefined, envelopeId: envelopeId || undefined, date, description }, series ? scope : 'one', t), 'Modifications enregistrées.')
      : act((s, t) => addOperation(s, {
          kind, name, amountCents: amount!, categoryId: categoryId || undefined, envelopeId: kind === 'expense' ? envelopeId || undefined : undefined,
          date, frequency, customInterval: frequency === 'custom' ? customInterval : undefined, customUnit: frequency === 'custom' ? customUnit : undefined,
          endDate: endDate || undefined, description, done,
        }, t), frequency === 'once' ? 'Opération ajoutée.' : 'Récurrence créée : les échéances futures sont générées automatiquement.')
    if (ok) onClose()
  }

  return (
    <Modal open onClose={onClose} title={TITLES[kind][edit ? 1 : 0]} footer={<>
      <Button onClick={onClose}>Annuler</Button>
      <Button variant="primary" onClick={submit}>{edit ? 'Enregistrer' : 'Ajouter'}</Button>
    </>}>
      <div className="space-y-3.5">
        {series && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
            <p className="mb-2 font-semibold">Cette opération fait partie d'une récurrence ({FREQ_LABEL[series.frequency].toLowerCase()})</p>
            <label className="flex items-start gap-2 py-1"><input type="radio" checked={scope === 'one'} onChange={() => setScope('one')} className="mt-1" /><span>Cette occurrence uniquement<br /><span className="text-xs text-white/45">Les autres échéances ne changent pas.</span></span></label>
            <label className="flex items-start gap-2 py-1"><input type="radio" checked={scope === 'future'} onChange={() => setScope('future')} className="mt-1" /><span>Cette occurrence et toutes les suivantes<br /><span className="text-xs text-white/45">Les échéances passées et déjà confirmées restent intactes.</span></span></label>
          </div>
        )}
        <Field label="Nom" error={touched ? errors.name : ''}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'income' ? 'Ex. Salaire' : 'Ex. Abonnement Wi-Fi'} autoFocus maxLength={80} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Montant" error={touched ? errors.amount : ''}><MoneyInput value={amount} onChange={setAmount} allowZero={false} /></Field>
          <Field label={kind === 'income' ? 'Date prévue' : "Date d'échéance"} error={touched ? errors.date : ''}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        {kind !== 'family' && (
          <Field label="Catégorie">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Sans catégorie</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
        {kind === 'expense' && (
          <Field label="Enveloppe (facultatif)" hint="Quand la dépense est réglée, cette enveloppe est diminuée.">
            <Select value={envelopeId} onChange={(e) => setEnvelopeId(e.target.value)}>
              <option value="">Aucune</option>
              {state.envelopes.filter((e) => e.kind === 'normal').map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
        )}
        {!edit && (
          <>
            <Field label="Fréquence">
              <Select value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
                {(Object.keys(FREQ_LABEL) as Frequency[]).map((f) => <option key={f} value={f}>{FREQ_LABEL[f]}</option>)}
              </Select>
            </Field>
            {frequency === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tous les"><Input type="number" min={1} step={1} value={customInterval} onChange={(e) => setCustomInterval(Math.max(1, Math.floor(Number(e.target.value) || 1)))} /></Field>
                <Field label="Unité"><Select value={customUnit} onChange={(e) => setCustomUnit(e.target.value as CustomUnit)}><option value="days">jours</option><option value="weeks">semaines</option><option value="months">mois</option></Select></Field>
              </div>
            )}
            {frequency !== 'once' && (
              <Field label="Date de fin (facultatif)" error={touched ? errors.end : ''} hint="Laissez vide pour une récurrence sans fin."><Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
            )}
          </>
        )}
        <Field label="Description (facultatif)"><Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} /></Field>
        {!edit && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} className="h-4 w-4 accent-emerald-400" />
            {doneWord}{frequency !== 'once' ? ' (première échéance)' : ''}
          </label>
        )}
        {!edit && !done && date < today && <Notice tone="info">Cette échéance est passée : elle restera « {kind === 'income' ? 'prévue' : 'à régler'} » jusqu'à ce que vous la confirmiez. Elle ne modifie pas votre solde réel.</Notice>}
        {edit && edit.status === 'done' && <Notice tone="info">Opération déjà confirmée le {formatDateFR(edit.doneDate)}. Changer le montant met à jour votre solde réel.</Notice>}
      </div>
    </Modal>
  )
}

export type { Operation }
