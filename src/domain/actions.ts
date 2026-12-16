/**
 * Actions métier — transitions d'état PURES : (state, entrée) → nouvel état.
 * Aucune dépendance à React ni à IndexedDB. Chaque action valide ses entrées et lève une FinoraError
 * compréhensible en cas de problème. La couche données se charge ensuite de persister la différence.
 *
 * Vocabulaire : une dépense confirmée est "réglée" ; un revenu confirmé est "encaissé".
 */
import {
  addDays, addMonthsToKey, cmp, isValidISODate, monthEnd, monthKey, monthStart, parseISO, toISO, daysInMonth, type ISODate,
} from './dates'
import { availability, balanceAt, envelopeBalance, goalSaved } from './calc'
import {
  buildOccurrence, generateMissing, newId, nextOccurrenceAfter, nowStamp, originalDate, validateSeries, occurrenceKey,
} from './recurrence'
import {
  FALLBACK_EXPENSE_CATEGORY, FALLBACK_INCOME_CATEGORY, defaultEnvelopes, emptyState,
} from './defaults'
import type {
  CarryMode, Category, CustomUnit, Envelope, FinoraState, Frequency, Operation, OpKind, SavingsGoal, Series, SeriesKind, Settings,
} from './types'
import { FinoraError } from './types'
import type { Cents } from './money'

export const HORIZON_MONTHS = 18

export const horizonFor = (today: ISODate): ISODate => monthEnd(addMonthsToKey(monthKey(today), HORIZON_MONTHS))

const familyActive = (st: FinoraState) => st.settings.family.exists && st.settings.family.enabled

function assertAmount(c: Cents, what = 'Le montant') {
  if (!Number.isSafeInteger(c) || c <= 0) throw new FinoraError(`${what} doit être supérieur à 0.`)
}
function assertDate(d: unknown, what = 'La date') {
  if (!isValidISODate(d)) throw new FinoraError(`${what} est invalide.`)
}

/** Génère toutes les occurrences manquantes jusqu'à l'horizon (idempotent, sans doublon). */
export function ensureHorizon(state: FinoraState, today: ISODate): FinoraState {
  const created = generateMissing(state.series, state.operations, horizonFor(today), (s) =>
    s.kind === 'family' ? familyActive(state) : true,
  )
  return created.length ? { ...state, operations: [...state.operations, ...created] } : state
}

/* ------------------------------------------------------------------ */
/* Catégories                                                         */
/* ------------------------------------------------------------------ */

export function addCategory(state: FinoraState, input: { name: string; kind: 'income' | 'expense'; color: string }): FinoraState {
  const name = input.name.trim()
  if (!name) throw new FinoraError('Le nom de la catégorie est obligatoire.')
  if (state.categories.some((c) => c.kind === input.kind && c.name.toLowerCase() === name.toLowerCase()))
    throw new FinoraError('Une catégorie portant ce nom existe déjà.')
  return { ...state, categories: [...state.categories, { id: newId('cat'), name, kind: input.kind, color: input.color }] }
}

export function updateCategory(state: FinoraState, id: string, changes: Partial<Pick<Category, 'name' | 'color'>>): FinoraState {
  if (changes.name !== undefined && !changes.name.trim()) throw new FinoraError('Le nom de la catégorie est obligatoire.')
  return { ...state, categories: state.categories.map((c) => (c.id === id ? { ...c, ...changes, name: (changes.name ?? c.name).trim() } : c)) }
}

/** Les opérations de la catégorie supprimée sont reclassées en "Autres" : aucune donnée perdue. */
export function deleteCategory(state: FinoraState, id: string): FinoraState {
  const cat = state.categories.find((c) => c.id === id)
  if (!cat) throw new FinoraError('Catégorie introuvable.')
  const fb = cat.kind === 'expense' ? FALLBACK_EXPENSE_CATEGORY : FALLBACK_INCOME_CATEGORY
  if (id === fb) throw new FinoraError('Cette catégorie de secours ne peut pas être supprimée.')
  const remap = <T extends { categoryId?: string }>(x: T): T => (x.categoryId === id ? { ...x, categoryId: fb } : x)
  return {
    ...state,
    categories: state.categories.filter((c) => c.id !== id),
    operations: state.operations.map(remap),
    series: state.series.map(remap),
    settings: { ...state.settings, pleasure: { ...state.settings.pleasure, categoryIds: state.settings.pleasure.categoryIds.filter((x) => x !== id) } },
  }
}

/* ------------------------------------------------------------------ */
/* Opérations (revenus, dépenses, aide familiale)                     */
/* ------------------------------------------------------------------ */

export interface NewOperationInput {
  kind: Extract<OpKind, 'income' | 'expense' | 'family'>
  name: string
  amountCents: Cents
  categoryId?: string
  envelopeId?: string
  date: ISODate
  frequency: Frequency
  customInterval?: number
  customUnit?: CustomUnit
  endDate?: ISODate
  description?: string
  /** Revenu déjà encaissé / dépense déjà réglée (pour l'occurrence saisie). */
  done?: boolean
  doneDate?: ISODate
  exceptional?: boolean
}

export function addOperation(state: FinoraState, input: NewOperationInput, today: ISODate): FinoraState {
  if (!input.name.trim()) throw new FinoraError('Le nom est obligatoire.')
  assertAmount(input.amountCents)
  assertDate(input.date)
  if (input.endDate) assertDate(input.endDate, 'La date de fin')
  if (input.done && input.doneDate) assertDate(input.doneDate, 'La date de règlement')

  if (input.frequency === 'once') {
    const op: Operation = {
      id: newId('op'),
      kind: input.kind,
      name: input.name.trim(),
      amountCents: input.amountCents,
      plannedCents: input.amountCents,
      categoryId: input.categoryId,
      envelopeId: input.envelopeId,
      date: input.date,
      status: input.done ? 'done' : 'planned',
      doneDate: input.done ? input.doneDate ?? input.date : undefined,
      description: input.description?.trim() || undefined,
      exceptional: input.exceptional,
      createdAt: nowStamp(),
    }
    return { ...state, operations: [...state.operations, op] }
  }

  const series: Series = {
    id: newId('ser'),
    kind: input.kind as SeriesKind,
    name: input.name.trim(),
    amountCents: input.amountCents,
    categoryId: input.categoryId,
    envelopeId: input.envelopeId,
    description: input.description?.trim() || undefined,
    frequency: input.frequency,
    customInterval: input.customInterval,
    customUnit: input.customUnit,
    anchorDate: input.date,
    startDate: input.date,
    endDate: input.endDate,
    status: 'active',
    createdAt: nowStamp(),
  }
  validateSeries(series)
  let next: FinoraState = { ...state, series: [...state.series, series] }
  next = ensureHorizon(next, today)
  if (input.done) {
    const first = next.operations.find((o) => o.occurrenceKey === occurrenceKey(series.id, series.startDate))
    if (first) next = markDone(next, first.id, { doneDate: input.doneDate ?? input.date }, today)
  }
  return next
}

export function markDone(state: FinoraState, id: string, opts: { amountCents?: Cents; doneDate?: ISODate } = {}, today: ISODate): FinoraState {
  const op = state.operations.find((o) => o.id === id)
  if (!op) throw new FinoraError('Opération introuvable.')
  if (op.status === 'cancelled') throw new FinoraError('Cette occurrence a été annulée.')
  if (op.kind === 'savings_deposit' || op.kind === 'savings_withdrawal') {
    if (op.kind === 'savings_withdrawal' && op.status !== 'done') {
      const saved = goalSaved(state, op.goalId ?? '')
      if ((opts.amountCents ?? op.amountCents) > saved) throw new FinoraError("Le retrait dépasse l'épargne disponible de cet objectif.")
    }
  }
  const amount = opts.amountCents ?? op.amountCents
  assertAmount(amount)
  const doneDate = opts.doneDate ?? today
  assertDate(doneDate, 'La date de règlement')
  // Idempotent : confirmer deux fois ne compte qu'une fois (le statut ne fait que se réécrire).
  return {
    ...state,
    operations: state.operations.map((o) =>
      o.id === id ? { ...o, status: 'done', amountCents: amount, doneDate, overridden: o.seriesId && amount !== o.plannedCents ? true : o.overridden } : o,
    ),
  }
}

/** Annule une confirmation (erreur de saisie) : l'opération redevient "prévue". */
export function markPlanned(state: FinoraState, id: string): FinoraState {
  const op = state.operations.find((o) => o.id === id)
  if (!op) throw new FinoraError('Opération introuvable.')
  if (op.kind === 'savings_withdrawal') throw new FinoraError('Un retrait confirmé ne peut pas être remis en prévision : supprimez-le.')
  return { ...state, operations: state.operations.map((o) => (o.id === id ? { ...o, status: 'planned', doneDate: undefined, amountCents: o.plannedCents } : o)) }
}

export interface OperationChanges {
  name?: string
  amountCents?: Cents
  categoryId?: string
  envelopeId?: string | undefined
  date?: ISODate
  description?: string
  // Pour "toutes les occurrences futures" uniquement :
  frequency?: Exclude<Frequency, 'once'>
  customInterval?: number
  customUnit?: CustomUnit
  endDate?: ISODate | undefined
}

export type EditScope = 'one' | 'future'

export function updateOperation(state: FinoraState, id: string, changes: OperationChanges, scope: EditScope, today: ISODate): FinoraState {
  const op = state.operations.find((o) => o.id === id)
  if (!op) throw new FinoraError('Opération introuvable.')
  if (changes.name !== undefined && !changes.name.trim()) throw new FinoraError('Le nom est obligatoire.')
  if (changes.amountCents !== undefined) assertAmount(changes.amountCents)
  if (changes.date !== undefined) assertDate(changes.date)

  const series = op.seriesId ? state.series.find((s) => s.id === op.seriesId) : undefined
  if (scope === 'future' && series) return updateFuture(state, op, series, changes, today)

  return {
    ...state,
    operations: state.operations.map((o) => {
      if (o.id !== id) return o
      const amount = changes.amountCents ?? o.amountCents
      return {
        ...o,
        name: changes.name?.trim() ?? o.name,
        amountCents: amount,
        plannedCents: o.status === 'planned' ? amount : o.plannedCents,
        categoryId: 'categoryId' in changes ? changes.categoryId : o.categoryId,
        envelopeId: 'envelopeId' in changes ? changes.envelopeId : o.envelopeId,
        date: changes.date ?? o.date,
        description: 'description' in changes ? changes.description?.trim() || undefined : o.description,
        overridden: o.seriesId ? true : o.overridden, // cette occurrence ne suivra plus la récurrence
      }
    }),
  }
}

/**
 * Modification "toutes les occurrences futures" : on COUPE la récurrence.
 *  - l'ancienne s'arrête la veille (son historique n'est jamais modifié) ;
 *  - une nouvelle récurrence démarre à la coupure avec les nouvelles valeurs ;
 *  - les occurrences futures encore prévues de l'ancienne sont remplacées ;
 *  - celles déjà confirmées ou annulées sont conservées et rattachées à la nouvelle (anti-doublon).
 */
function updateFuture(state: FinoraState, op: Operation, old: Series, ch: OperationChanges, today: ISODate): FinoraState {
  const origDate = originalDate(op)
  let cutoff: ISODate = origDate
  let dateChange = ch.date
  if (op.status === 'done' || op.status === 'cancelled') {
    // l'occurrence réglée reste telle quelle : la modification commence à la suivante
    const nxt = nextOccurrenceAfter(old, origDate)
    if (!nxt) throw new FinoraError("Il n'y a plus d'occurrence future à modifier.")
    cutoff = nxt
    dateChange = undefined
  }
  const anchor = dateChange ?? old.anchorDate
  const start = dateChange ?? cutoff
  const next: Series = {
    ...old,
    id: newId('ser'),
    name: ch.name?.trim() ?? old.name,
    amountCents: ch.amountCents ?? old.amountCents,
    categoryId: 'categoryId' in ch ? ch.categoryId : old.categoryId,
    envelopeId: 'envelopeId' in ch ? ch.envelopeId : old.envelopeId,
    description: 'description' in ch ? ch.description?.trim() || undefined : old.description,
    frequency: ch.frequency ?? old.frequency,
    customInterval: ch.customInterval ?? old.customInterval,
    customUnit: ch.customUnit ?? old.customUnit,
    endDate: 'endDate' in ch ? ch.endDate : old.endDate,
    anchorDate: anchor,
    startDate: start,
    status: 'active',
    createdAt: nowStamp(),
  }
  validateSeries(next)

  const moved: Operation[] = []
  const kept: Operation[] = []
  for (const o of state.operations) {
    if (o.seriesId !== old.id || cmp(originalDate(o), cutoff) < 0) {
      kept.push(o)
    } else if (o.status === 'planned') {
      // supprimée : sera régénérée à partir de la nouvelle série
    } else {
      // confirmée ou annulée → rattachée à la nouvelle série (la clé reste "occupée")
      moved.push({ ...o, seriesId: next.id, occurrenceKey: occurrenceKey(next.id, originalDate(o)) })
    }
  }
  const oldEnd = addDays(cutoff, -1)
  const noPast = cmp(cutoff, old.startDate) <= 0
  const oldSeries: Series = noPast ? { ...old, status: 'deleted' } : { ...old, endDate: oldEnd }
  const series = state.series.map((s) => (s.id === old.id ? oldSeries : s)).concat(next)
  return ensureHorizon({ ...state, series, operations: [...kept, ...moved] }, today)
}

export type DeleteScope = 'one' | 'future' | 'series'

export function deleteOperation(state: FinoraState, id: string, scope: DeleteScope, today: ISODate): FinoraState {
  const op = state.operations.find((o) => o.id === id)
  if (!op) throw new FinoraError('Opération introuvable.')
  if (!op.seriesId || scope === 'one') {
    if (op.seriesId && op.status !== 'cancelled') {
      // Occurrence de récurrence : on garde une "pierre tombale" (statut annulé, ignoré par tous les calculs)
      // pour que le moteur ne la régénère jamais.
      return { ...state, operations: state.operations.map((o) => (o.id === id ? { ...o, status: 'cancelled' } : o)) }
    }
    return { ...state, operations: state.operations.filter((o) => o.id !== id) }
  }
  const sid = op.seriesId
  const cutoff = originalDate(op)
  if (scope === 'future') {
    const s = state.series.find((x) => x.id === sid)!
    const noPast = cmp(cutoff, s.startDate) <= 0
    return {
      ...state,
      series: state.series.map((x) => (x.id === sid ? (noPast ? { ...x, status: 'deleted' } : { ...x, endDate: addDays(cutoff, -1) }) : x)),
      operations: state.operations.filter((o) => !(o.seriesId === sid && o.status === 'planned' && cmp(originalDate(o), cutoff) >= 0)),
    }
  }
  return deleteSeries(state, sid, today)
}

/* ------------------------------------------------------------------ */
/* Cycle de vie des récurrences                                       */
/* ------------------------------------------------------------------ */

/** Suspend : plus aucune nouvelle occurrence ; les occurrences futures encore prévues sont retirées, l'historique reste. */
export function suspendSeries(state: FinoraState, seriesId: string, today: ISODate): FinoraState {
  return {
    ...state,
    series: state.series.map((s) => (s.id === seriesId ? { ...s, status: 'suspended' } : s)),
    operations: state.operations.filter((o) => !(o.seriesId === seriesId && o.status === 'planned' && cmp(o.date, today) >= 0)),
  }
}

export function resumeSeries(state: FinoraState, seriesId: string, today: ISODate): FinoraState {
  // Reprise : on repart d'aujourd'hui (on ne recrée pas les échéances manquées pendant la suspension).
  const next: FinoraState = {
    ...state,
    series: state.series.map((s) => (s.id === seriesId && s.status === 'suspended' ? { ...s, status: 'active', startDate: cmp(s.startDate, today) < 0 ? today : s.startDate } : s)),
  }
  return ensureHorizon(next, today)
}

/** Supprime la récurrence : les occurrences futures prévues disparaissent, tout l'historique enregistré est conservé. */
export function deleteSeries(state: FinoraState, seriesId: string, today: ISODate): FinoraState {
  return {
    ...state,
    series: state.series.map((s) => (s.id === seriesId ? { ...s, status: 'deleted' } : s)),
    operations: state.operations.filter((o) => !(o.seriesId === seriesId && o.status === 'planned' && cmp(o.date, today) >= 0)),
  }
}

/* ------------------------------------------------------------------ */
/* Épargne                                                            */
/* ------------------------------------------------------------------ */

export interface GoalInput {
  name: string
  targetCents: Cents
  deadline?: ISODate
  monthlyPlannedCents: Cents
  contributionDay?: number
  description?: string
}

function validateGoal(i: GoalInput) {
  if (!i.name.trim()) throw new FinoraError("Le nom de l'objectif est obligatoire.")
  assertAmount(i.targetCents, 'Le montant cible')
  if (!Number.isSafeInteger(i.monthlyPlannedCents) || i.monthlyPlannedCents < 0) throw new FinoraError('La contribution mensuelle est invalide.')
  if (i.deadline) assertDate(i.deadline, "La date limite")
  const d = i.contributionDay ?? 1
  if (!Number.isInteger(d) || d < 1 || d > 31) throw new FinoraError('Le jour de contribution doit être compris entre 1 et 31.')
}

function contributionStart(today: ISODate, day: number): ISODate {
  const { y, m } = parseISO(today)
  const first = toISO(y, m, Math.min(day, daysInMonth(y, m)))
  if (cmp(first, today) >= 0) return first
  const mk = addMonthsToKey(monthKey(today), 1)
  const [ny, nm] = mk.split('-').map(Number)
  return toISO(ny, nm, Math.min(day, daysInMonth(ny, nm)))
}

/** Synchronise la récurrence de contributions prévues d'un objectif avec sa contribution mensuelle. */
function syncGoalSeries(state: FinoraState, goal: SavingsGoal, today: ISODate): FinoraState {
  let st = state
  const current = goal.seriesId ? st.series.find((s) => s.id === goal.seriesId && s.status !== 'deleted') : undefined
  const wanted = goal.status === 'active' && goal.monthlyPlannedCents > 0
  if (current && (!wanted || current.amountCents !== goal.monthlyPlannedCents || parseISO(current.anchorDate).d !== goal.contributionDay)) {
    st = deleteSeries(st, current.id, today)
  } else if (current && wanted) return st
  if (!wanted) return { ...st, goals: st.goals.map((g) => (g.id === goal.id ? { ...g, seriesId: undefined } : g)) }
  const start = contributionStart(today, goal.contributionDay)
  const series: Series = {
    id: newId('ser'), kind: 'savings_deposit', name: `Épargne — ${goal.name}`, amountCents: goal.monthlyPlannedCents,
    goalId: goal.id, frequency: 'monthly', anchorDate: anchorWithDay(start, goal.contributionDay),
    startDate: start, status: 'active', createdAt: nowStamp(),
  }
  st = { ...st, series: [...st.series, series], goals: st.goals.map((g) => (g.id === goal.id ? { ...g, seriesId: series.id } : g)) }
  return ensureHorizon(st, today)
}

/** Ancre qui conserve le jour souhaité même si le premier mois est plus court. */
function anchorWithDay(start: ISODate, day: number): ISODate {
  const { y, m } = parseISO(start)
  return toISO(y, m, Math.min(day, daysInMonth(y, m)))
}

export function addGoal(state: FinoraState, input: GoalInput, today: ISODate): FinoraState {
  validateGoal(input)
  const goal: SavingsGoal = {
    id: newId('goal'), name: input.name.trim(), targetCents: input.targetCents, deadline: input.deadline || undefined,
    monthlyPlannedCents: input.monthlyPlannedCents, contributionDay: input.contributionDay ?? 1,
    description: input.description?.trim() || undefined, status: 'active', createdAt: nowStamp(),
  }
  return syncGoalSeries({ ...state, goals: [...state.goals, goal] }, goal, today)
}

export function updateGoal(state: FinoraState, id: string, input: GoalInput & { status?: SavingsGoal['status'] }, today: ISODate): FinoraState {
  validateGoal(input)
  const old = state.goals.find((g) => g.id === id)
  if (!old) throw new FinoraError('Objectif introuvable.')
  const goal: SavingsGoal = {
    ...old, name: input.name.trim(), targetCents: input.targetCents, deadline: input.deadline || undefined,
    monthlyPlannedCents: input.monthlyPlannedCents, contributionDay: input.contributionDay ?? old.contributionDay,
    description: input.description?.trim() || undefined, status: input.status ?? old.status,
  }
  const st = { ...state, goals: state.goals.map((g) => (g.id === id ? goal : g)), operations: state.operations.map((o) => (o.goalId === id && o.seriesId ? { ...o, name: o.name } : o)) }
  return syncGoalSeries(st, goal, today)
}

/** Supprime l'objectif et ses mouvements : l'argent redevient disponible. (L'interface demande confirmation.) */
export function deleteGoal(state: FinoraState, id: string): FinoraState {
  return {
    ...state,
    goals: state.goals.filter((g) => g.id !== id),
    series: state.series.map((s) => (s.goalId === id ? { ...s, status: 'deleted' } : s)),
    operations: state.operations.filter((o) => o.goalId !== id),
  }
}

/**
 * Versement vers un objectif. Par défaut confirmé (done) : comptabilisé UNE fois (une seule Operation).
 * Avec done=false : simple contribution prévue (réservée mais PAS de l'épargne réelle).
 */
export function depositSavings(state: FinoraState, goalId: string, amountCents: Cents, date: ISODate, note?: string, done = true): FinoraState {
  const g = state.goals.find((x) => x.id === goalId)
  if (!g) throw new FinoraError('Objectif introuvable.')
  assertAmount(amountCents)
  assertDate(date)
  const op: Operation = {
    id: newId('op'), kind: 'savings_deposit', name: `Versement — ${g.name}`, amountCents, plannedCents: amountCents,
    goalId, date, doneDate: done ? date : undefined, status: done ? 'done' : 'planned', description: note?.trim() || undefined, createdAt: nowStamp(),
  }
  return { ...state, operations: [...state.operations, op] }
}

export function withdrawSavings(state: FinoraState, goalId: string, amountCents: Cents, date: ISODate, note?: string): FinoraState {
  const g = state.goals.find((x) => x.id === goalId)
  if (!g) throw new FinoraError('Objectif introuvable.')
  assertAmount(amountCents)
  assertDate(date)
  if (amountCents > goalSaved(state, goalId)) throw new FinoraError("Le retrait dépasse le montant épargné pour cet objectif.")
  const op: Operation = {
    id: newId('op'), kind: 'savings_withdrawal', name: `Retrait — ${g.name}`, amountCents, plannedCents: amountCents,
    goalId, date, doneDate: date, status: 'done', description: note?.trim() || undefined, createdAt: nowStamp(),
  }
  return { ...state, operations: [...state.operations, op] }
}

/* ------------------------------------------------------------------ */
/* Enveloppes                                                         */
/* ------------------------------------------------------------------ */

export function addEnvelope(state: FinoraState, input: { name: string; budgetCents?: Cents; color?: string }): FinoraState {
  const name = input.name.trim()
  if (!name) throw new FinoraError("Le nom de l'enveloppe est obligatoire.")
  if (state.envelopes.some((e) => e.name.toLowerCase() === name.toLowerCase())) throw new FinoraError('Une enveloppe porte déjà ce nom.')
  const env: Envelope = { id: newId('env'), name, kind: 'normal', budgetCents: input.budgetCents ?? 0, color: input.color ?? '#19C995', createdAt: nowStamp() }
  return { ...state, envelopes: [...state.envelopes, env] }
}

export function updateEnvelope(state: FinoraState, id: string, changes: { name?: string; budgetCents?: Cents; color?: string }): FinoraState {
  if (changes.name !== undefined && !changes.name.trim()) throw new FinoraError("Le nom de l'enveloppe est obligatoire.")
  if (changes.budgetCents !== undefined && (!Number.isSafeInteger(changes.budgetCents) || changes.budgetCents < 0)) throw new FinoraError('Le budget est invalide.')
  return { ...state, envelopes: state.envelopes.map((e) => (e.id === id ? { ...e, ...changes, name: (changes.name ?? e.name).trim() } : e)) }
}

/** Supprime l'enveloppe : son solde est libéré (aucun revenu/dépense créé), les liens sont retirés. */
export function deleteEnvelope(state: FinoraState, id: string): FinoraState {
  return {
    ...state,
    envelopes: state.envelopes.filter((e) => e.id !== id),
    envelopeMovements: state.envelopeMovements.filter((m) => m.fromId !== id && m.toId !== id),
    operations: state.operations.map((o) => (o.envelopeId === id ? { ...o, envelopeId: undefined } : o)),
    series: state.series.map((s) => (s.envelopeId === id ? { ...s, envelopeId: undefined } : s)),
  }
}

function moveEnvelope(state: FinoraState, fromId: string | null, toId: string | null, amountCents: Cents, date: ISODate, note?: string): FinoraState {
  assertAmount(amountCents)
  assertDate(date)
  if (fromId && !state.envelopes.some((e) => e.id === fromId)) throw new FinoraError('Enveloppe source introuvable.')
  if (toId && !state.envelopes.some((e) => e.id === toId)) throw new FinoraError('Enveloppe de destination introuvable.')
  if (fromId && toId && fromId === toId) throw new FinoraError('Choisissez deux enveloppes différentes.')
  if (fromId && amountCents > envelopeBalance(state, fromId)) throw new FinoraError("Le solde de l'enveloppe source est insuffisant.")
  return {
    ...state,
    envelopeMovements: [...state.envelopeMovements, { id: newId('mv'), fromId, toId, amountCents, date, note: note?.trim() || undefined, createdAt: nowStamp() }],
  }
}

/** Affecte de l'argent du solde général vers une enveloppe (réservation virtuelle, solde réel inchangé). */
export const allocateToEnvelope = (s: FinoraState, toId: string, a: Cents, d: ISODate, n?: string) => moveEnvelope(s, null, toId, a, d, n)
export const releaseFromEnvelope = (s: FinoraState, fromId: string, a: Cents, d: ISODate, n?: string) => moveEnvelope(s, fromId, null, a, d, n)
export const transferBetweenEnvelopes = (s: FinoraState, fromId: string, toId: string, a: Cents, d: ISODate, n?: string) => moveEnvelope(s, fromId, toId, a, d, n)

export function deleteEnvelopeMovement(state: FinoraState, id: string): FinoraState {
  return { ...state, envelopeMovements: state.envelopeMovements.filter((m) => m.id !== id) }
}

/* ------------------------------------------------------------------ */
/* Réglages, report du solde, budget plaisir                          */
/* ------------------------------------------------------------------ */

export function updateSettings(state: FinoraState, changes: Partial<Settings>): FinoraState {
  if (changes.startDate !== undefined) assertDate(changes.startDate, 'La date de départ')
  if (changes.openingBalanceCents !== undefined && !Number.isSafeInteger(changes.openingBalanceCents)) throw new FinoraError('Le solde initial est invalide.')
  return { ...state, settings: { ...state.settings, ...changes } }
}

export function setCarryMode(state: FinoraState, mode: CarryMode, fixedStartCents?: Cents): FinoraState {
  if (mode === 'fixed' && (fixedStartCents === undefined || !Number.isSafeInteger(fixedStartCents))) throw new FinoraError('Indiquez le solde de départ de chaque mois.')
  return { ...state, settings: { ...state.settings, carryMode: mode, fixedStartCents: fixedStartCents ?? state.settings.fixedStartCents } }
}

export function setManualStart(state: FinoraState, mk: string, cents: Cents | null): FinoraState {
  const m = { ...state.settings.manualStarts }
  if (cents === null) delete m[mk]
  else {
    if (!Number.isSafeInteger(cents)) throw new FinoraError('Montant invalide.')
    m[mk] = cents
  }
  return { ...state, settings: { ...state.settings, manualStarts: m } }
}

export function setPleasure(state: FinoraState, limitCents: Cents, categoryIds?: string[]): FinoraState {
  if (!Number.isSafeInteger(limitCents) || limitCents < 0) throw new FinoraError('Le plafond est invalide.')
  return { ...state, settings: { ...state.settings, pleasure: { limitCents, categoryIds: categoryIds ?? state.settings.pleasure.categoryIds } } }
}

/* ------------------------------------------------------------------ */
/* Module facultatif : Aide familiale — Maman                         */
/* ------------------------------------------------------------------ */

export interface FamilyConfig {
  monthlyBudgetCents: Cents
  plannedAmountCents: Cents
  frequency: 'weekly' | 'monthly' | 'yearly'
  plannedDay: number
  startDate?: ISODate
}

function syncFamilySeries(state: FinoraState, today: ISODate): FinoraState {
  const f = state.settings.family
  let st = state
  const cur = f.seriesId ? st.series.find((s) => s.id === f.seriesId && s.status !== 'deleted') : undefined
  if (cur) st = deleteSeries(st, cur.id, today)
  if (!f.exists || !f.enabled || f.plannedAmountCents <= 0) {
    return { ...st, settings: { ...st.settings, family: { ...f, seriesId: undefined } } }
  }
  const start = f.startDate && cmp(f.startDate, today) >= 0 ? f.startDate : contributionStart(today, f.plannedDay)
  const series: Series = {
    id: newId('ser'), kind: 'family', name: f.label, amountCents: f.plannedAmountCents, frequency: f.frequency,
    anchorDate: anchorWithDay(start, f.plannedDay), startDate: start, status: 'active', createdAt: nowStamp(),
  }
  if (f.frequency !== 'monthly') series.anchorDate = start
  st = { ...st, series: [...st.series, series], settings: { ...st.settings, family: { ...f, seriesId: series.id } } }
  return ensureHorizon(st, today)
}

export function setupFamily(state: FinoraState, cfg: FamilyConfig, today: ISODate): FinoraState {
  if (!Number.isSafeInteger(cfg.monthlyBudgetCents) || cfg.monthlyBudgetCents < 0) throw new FinoraError('Le budget mensuel est invalide.')
  if (!Number.isSafeInteger(cfg.plannedAmountCents) || cfg.plannedAmountCents < 0) throw new FinoraError('Le montant prévu est invalide.')
  if (!Number.isInteger(cfg.plannedDay) || cfg.plannedDay < 1 || cfg.plannedDay > 31) throw new FinoraError('Le jour de versement doit être compris entre 1 et 31.')
  const family = { ...state.settings.family, ...cfg, exists: true, enabled: true, hidden: false }
  return syncFamilySeries({ ...state, settings: { ...state.settings, family } }, today)
}

/** Désactive : plus de réservation future, historique conservé. */
export function disableFamily(state: FinoraState, today: ISODate): FinoraState {
  const st = { ...state, settings: { ...state.settings, family: { ...state.settings.family, enabled: false } } }
  const sid = state.settings.family.seriesId
  const cleaned = sid ? suspendSeries(st, sid, today) : st
  return { ...cleaned, settings: { ...cleaned.settings, family: { ...cleaned.settings.family, seriesId: sid } } }
}

export function enableFamily(state: FinoraState, today: ISODate): FinoraState {
  if (!state.settings.family.exists) throw new FinoraError("Le module n'est pas configuré.")
  const st = { ...state, settings: { ...state.settings, family: { ...state.settings.family, enabled: true, hidden: false } } }
  return syncFamilySeries(st, today)
}

export const setFamilyHidden = (state: FinoraState, hidden: boolean): FinoraState => ({ ...state, settings: { ...state.settings, family: { ...state.settings.family, hidden } } })

/** Suppression définitive (l'interface exige une confirmation) : efface le module ET son historique. */
export function deleteFamilyModule(state: FinoraState): FinoraState {
  const def = emptyState().settings.family
  return {
    ...state,
    series: state.series.filter((s) => s.kind !== 'family'),
    operations: state.operations.filter((o) => o.kind !== 'family'),
    settings: { ...state.settings, family: { ...def } },
  }
}

/** Versement réel (régulier ou exceptionnel) : diminue le solde réel UNE fois. */
export function addFamilyPayment(state: FinoraState, amountCents: Cents, date: ISODate, exceptional: boolean, note?: string): FinoraState {
  if (!state.settings.family.exists) throw new FinoraError("Le module d'aide familiale n'est pas configuré.")
  assertAmount(amountCents)
  assertDate(date)
  const op: Operation = {
    id: newId('op'), kind: 'family', name: exceptional ? `${state.settings.family.label} (exceptionnel)` : state.settings.family.label,
    amountCents, plannedCents: exceptional ? 0 : amountCents, date, doneDate: date, status: 'done', exceptional,
    description: note?.trim() || undefined, createdAt: nowStamp(),
  }
  return { ...state, operations: [...state.operations, op] }
}

/* ------------------------------------------------------------------ */
/* Démarrage / assistant / démo                                       */
/* ------------------------------------------------------------------ */

export function finishOnboarding(state: FinoraState): FinoraState {
  return { ...state, settings: { ...state.settings, onboardingDone: true } }
}

export function resetEnvelopesToDefault(state: FinoraState): FinoraState {
  return { ...state, envelopes: defaultEnvelopes(), envelopeMovements: [] }
}

/** Contrôle d'une valeur avant allocation : alerte si on affecte plus que l'argent libre. */
export function allocationWarning(state: FinoraState, today: ISODate, cents: Cents): string | null {
  const a = availability(state, today)
  return cents > Math.max(0, a.free) ? "Ce montant dépasse votre argent libre actuel : vos réservations dépasseraient votre solde." : null
}

export { balanceAt, buildOccurrence, monthStart }
