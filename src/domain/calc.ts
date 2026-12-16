/**
 * Règles de calcul de Finora — fonctions pures, sans effet de bord, sans UI.
 * Voir docs/ARCHITECTURE.md pour la spécification complète.
 *
 * Modèle comptable (résumé) :
 *  - Solde réel      = point de départ + revenus ENCAISSÉS − dépenses PAYÉES − aide familiale VERSÉE.
 *  - L'épargne n'est PAS une sortie du solde : c'est de l'argent mis de côté qui reste dans le solde
 *    (il est donc "réservé", jamais soustrait deux fois).
 *  - Les enveloppes sont des affectations virtuelles : elles ne modifient jamais le solde réel.
 *  - Une opération "planned" ne modifie JAMAIS le solde réel ; une opération "cancelled" est ignorée partout.
 */
import {
  addDays, addMonthsToKey, cmp, inRange, monthEnd, monthKey, monthStart, monthsBetween, type ISODate, type MonthKey,
} from './dates'
import type { Cents } from './money'
import { sum } from './money'
import { monthlyEquivalent } from './recurrence'
import type { Envelope, FinoraState, Operation, SavingsGoal } from './types'

export const accDate = (o: Operation): ISODate => o.doneDate ?? o.date
const isDone = (o: Operation) => o.status === 'done'
const isPlanned = (o: Operation) => o.status === 'planned'

/** Effet d'une opération CONFIRMÉE sur le solde réel (l'épargne n'a pas d'effet : voir en-tête). */
export function balanceEffect(o: Operation): Cents {
  if (!isDone(o)) return 0
  switch (o.kind) {
    case 'income': return o.amountCents
    case 'expense':
    case 'family': return -o.amountCents
    default: return 0
  }
}

function doneInRange(state: FinoraState, from: ISODate, to: ISODate): Operation[] {
  return state.operations.filter((o) => isDone(o) && inRange(accDate(o), from, to))
}

/** Somme des effets confirmés dans [from, to] (borné par la date de départ de l'application). */
function netDone(state: FinoraState, from: ISODate, to: ISODate): Cents {
  const lo = cmp(from, state.settings.startDate) < 0 ? state.settings.startDate : from
  if (cmp(lo, to) > 0) return 0
  return sum(doneInRange(state, lo, to).map(balanceEffect))
}

/** Solde d'ouverture d'un mois selon le mode de report choisi. Aucun report ne crée de revenu. */
export function monthOpening(state: FinoraState, mk: MonthKey): Cents {
  const s = state.settings
  const startMk = monthKey(s.startDate)
  if (mk <= startMk) return s.openingBalanceCents
  const auto = () => s.openingBalanceCents + netDone(state, s.startDate, addDaysSafe(monthStart(mk)))
  if (s.carryMode === 'fixed') return s.fixedStartCents
  if (s.carryMode === 'manual') return s.manualStarts[mk] ?? auto()
  return auto()
}

const addDaysISO = (d: ISODate): ISODate => addDays(d, 1)

// jour précédent le 1er du mois (pour borner [startDate, veille])
function addDaysSafe(firstOfMonth: ISODate): ISODate {
  const [y, m] = firstOfMonth.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, 0))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

/** Solde réel à une date donnée (opérations confirmées uniquement). */
export function balanceAt(state: FinoraState, date: ISODate): Cents {
  const mk = monthKey(date)
  const opening = monthOpening(state, mk)
  const from = mk === monthKey(state.settings.startDate) ? state.settings.startDate : monthStart(mk)
  return opening + netDone(state, from, date)
}

export const realBalance = (state: FinoraState, today: ISODate): Cents => balanceAt(state, today)

/* ----------------------------- Épargne ----------------------------- */

export function goalSaved(state: FinoraState, goalId: string, upTo?: ISODate): Cents {
  let t = 0
  for (const o of state.operations) {
    if (!isDone(o) || o.goalId !== goalId) continue
    if (upTo && cmp(accDate(o), upTo) > 0) continue
    if (o.kind === 'savings_deposit') t += o.amountCents
    else if (o.kind === 'savings_withdrawal') t -= o.amountCents
  }
  return t
}

/** Épargne réelle = versements confirmés − retraits (jamais les contributions seulement prévues). */
export function savingsHeld(state: FinoraState, upTo?: ISODate): Cents {
  const live = new Set(state.goals.map((g) => g.id))
  let t = 0
  for (const o of state.operations) {
    if (!isDone(o) || !o.goalId || !live.has(o.goalId)) continue
    if (upTo && cmp(accDate(o), upTo) > 0) continue
    if (o.kind === 'savings_deposit') t += o.amountCents
    else if (o.kind === 'savings_withdrawal') t -= o.amountCents
  }
  return t
}

export interface GoalStats {
  saved: Cents
  remaining: Cents
  progress: number // 0..1 (plafonné)
  neededMonthly: Cents | null
  etaDate: ISODate | null
  achieved: boolean
}

export function goalStats(state: FinoraState, g: SavingsGoal, today: ISODate): GoalStats {
  const saved = goalSaved(state, g.id)
  const remaining = Math.max(0, g.targetCents - saved)
  const progress = g.targetCents > 0 ? Math.min(1, Math.max(0, saved / g.targetCents)) : 0
  let neededMonthly: Cents | null = null
  if (g.deadline && remaining > 0) {
    // Mois restants, mois courant et mois de l'échéance inclus ; échéance dépassée → tout le reste d'un coup.
    const months = cmp(g.deadline, today) <= 0 ? 1 : Math.max(1, monthsBetween(monthKey(today), monthKey(g.deadline)).length)
    neededMonthly = Math.ceil(remaining / months)
  } else if (remaining === 0) neededMonthly = 0
  let etaDate: ISODate | null = null
  if (remaining === 0) etaDate = today
  else {
    const rate = g.monthlyPlannedCents > 0 ? g.monthlyPlannedCents : recentMonthlyRate(state, g.id, today)
    if (rate > 0) {
      const n = Math.ceil(remaining / rate)
      const mk = addMonthsToKey(monthKey(today), n)
      etaDate = monthEnd(mk)
    }
  }
  return { saved, remaining, progress, neededMonthly, etaDate, achieved: remaining === 0 && g.targetCents > 0 }
}

/** Rythme réel moyen sur les 3 derniers mois (net des retraits) — repli si aucune contribution prévue. */
function recentMonthlyRate(state: FinoraState, goalId: string, today: ISODate): Cents {
  const from = monthStart(addMonthsToKey(monthKey(today), -2))
  let t = 0
  for (const o of state.operations) {
    if (!isDone(o) || o.goalId !== goalId || !inRange(accDate(o), from, today)) continue
    t += o.kind === 'savings_deposit' ? o.amountCents : o.kind === 'savings_withdrawal' ? -o.amountCents : 0
  }
  return Math.max(0, Math.round(t / 3))
}

/* ----------------------------- Enveloppes ----------------------------- */

/** Solde d'une enveloppe = affectations reçues − sorties − dépenses payées liées. Calculé, jamais stocké. */
export function envelopeBalance(state: FinoraState, envelopeId: string): Cents {
  let t = 0
  for (const m of state.envelopeMovements) {
    if (m.toId === envelopeId) t += m.amountCents
    if (m.fromId === envelopeId) t -= m.amountCents
  }
  for (const o of state.operations) {
    if (isDone(o) && o.envelopeId === envelopeId && o.kind === 'expense') t -= o.amountCents
  }
  return t
}

export function envelopeSpentInMonth(state: FinoraState, envelopeId: string, mk: MonthKey): Cents {
  return sum(
    state.operations
      .filter((o) => isDone(o) && o.kind === 'expense' && o.envelopeId === envelopeId && monthKey(accDate(o)) === mk)
      .map((o) => o.amountCents),
  )
}

/* ----------------------------- Argent disponible ----------------------------- */

export interface ReservationLine {
  id: string
  label: string
  cents: Cents
  origin: string
}

export interface Availability {
  realBalance: Cents
  toPay: Cents // dépenses prévues non payées (échues ou à venir jusqu'à l'horizon)
  reserved: Cents
  reservations: ReservationLine[]
  savingsHeld: Cents
  free: Cents
  horizon: ISODate
}

export function availability(state: FinoraState, today: ISODate, horizon: ISODate = monthEnd(monthKey(today))): Availability {
  const real = realBalance(state, today)
  const planned = state.operations.filter((o) => isPlanned(o) && cmp(o.date, horizon) <= 0)
  const toPay = sum(planned.filter((o) => o.kind === 'expense').map((o) => o.amountCents))
  const familyOn = state.settings.family.exists && state.settings.family.enabled
  const familyPlanned = familyOn ? sum(planned.filter((o) => o.kind === 'family').map((o) => o.amountCents)) : 0
  const plannedSavings = sum(planned.filter((o) => o.kind === 'savings_deposit').map((o) => o.amountCents))
  const held = savingsHeld(state)

  const lines: ReservationLine[] = []
  if (held !== 0) lines.push({ id: 'savings-held', label: 'Épargne constituée', cents: held, origin: 'Argent déjà mis de côté (versements − retraits)' })
  if (plannedSavings) lines.push({ id: 'savings-planned', label: 'Contributions d’épargne prévues', cents: plannedSavings, origin: 'Versements prévus non encore effectués' })
  if (familyPlanned) lines.push({ id: 'family', label: state.settings.family.label, cents: familyPlanned, origin: 'Versements prévus non encore effectués' })

  // Enveloppes : on ne réserve que la part NON déjà couverte par une dépense prévue liée (anti double comptage).
  for (const env of state.envelopes) {
    if (env.kind !== 'normal') continue // "Épargne" (déjà comptée via les objectifs) et "Argent libre" (c'est le libre) exclues
    const bal = envelopeBalance(state, env.id)
    const linked = sum(planned.filter((o) => o.kind === 'expense' && o.envelopeId === env.id).map((o) => o.amountCents))
    const extra = Math.max(0, bal - linked)
    if (extra > 0) lines.push({ id: `env-${env.id}`, label: `Enveloppe ${env.name}`, cents: extra, origin: 'Argent affecté, hors dépenses déjà listées à payer' })
  }
  const reserved = sum(lines.map((l) => l.cents))
  return { realBalance: real, toPay, reserved, reservations: lines, savingsHeld: held, free: real - toPay - reserved, horizon }
}

/* ----------------------------- Budget plaisir ----------------------------- */

export type PleasureLevel = 'none' | 'ok' | 'warning' | 'critical' | 'exceeded'

export interface PleasureStatus {
  limit: Cents
  spent: Cents
  remaining: Cents
  ratio: number
  level: PleasureLevel
}

export function pleasureStatus(state: FinoraState, mk: MonthKey): PleasureStatus {
  const { limitCents, categoryIds } = state.settings.pleasure
  const ids = new Set(categoryIds)
  const spent = sum(
    state.operations
      .filter((o) => isDone(o) && o.kind === 'expense' && o.categoryId && ids.has(o.categoryId) && monthKey(accDate(o)) === mk)
      .map((o) => o.amountCents),
  )
  const ratio = limitCents > 0 ? spent / limitCents : 0
  let level: PleasureLevel = 'none'
  if (limitCents > 0) level = ratio >= 1 ? 'exceeded' : ratio >= 0.9 ? 'critical' : ratio >= 0.75 ? 'warning' : 'ok'
  return { limit: limitCents, spent, remaining: limitCents - spent, ratio, level }
}

/* ----------------------------- Aide familiale ----------------------------- */

export interface FamilyMonth {
  month: MonthKey
  planned: Cents
  paid: Cents
  remaining: Cents
}

export function familyMonth(state: FinoraState, mk: MonthKey): FamilyMonth {
  const ops = state.operations.filter((o) => o.kind === 'family' && o.status !== 'cancelled')
  // Prévu : montant prévu des opérations dont l'échéance tombe dans le mois (qu'elles soient payées ou non).
  const planned = sum(ops.filter((o) => monthKey(o.date) === mk).map((o) => o.plannedCents))
  const paid = sum(ops.filter((o) => isDone(o) && monthKey(accDate(o)) === mk).map((o) => o.amountCents))
  return { month: mk, planned, paid, remaining: Math.max(0, planned - paid) }
}

export function familyTotals(state: FinoraState, year: number, today: ISODate) {
  const done = state.operations.filter((o) => o.kind === 'family' && isDone(o))
  return {
    year: sum(done.filter((o) => accDate(o).startsWith(String(year))).map((o) => o.amountCents)),
    all: sum(done.map((o) => o.amountCents)),
    thisMonth: familyMonth(state, monthKey(today)),
  }
}

/* ----------------------------- Statistiques de période ----------------------------- */

export interface PeriodStats {
  income: Cents
  expense: Cents // dépenses + aide familiale versées
  saved: Cents // versements − retraits confirmés
  endBalance: Cents
  net: Cents
}

export function periodStats(state: FinoraState, from: ISODate, to: ISODate): PeriodStats {
  const done = doneInRange(state, from, to)
  const income = sum(done.filter((o) => o.kind === 'income').map((o) => o.amountCents))
  const expense = sum(done.filter((o) => o.kind === 'expense' || o.kind === 'family').map((o) => o.amountCents))
  const saved = sum(done.map((o) => (o.kind === 'savings_deposit' ? o.amountCents : o.kind === 'savings_withdrawal' ? -o.amountCents : 0)))
  return { income, expense, saved, endBalance: balanceAt(state, to), net: income - expense }
}

/** Charges fixes mensuelles = équivalent mensuel des dépenses récurrentes actives. */
export function fixedMonthlyCharges(state: FinoraState): Cents {
  return sum(state.series.filter((s) => s.kind === 'expense' && s.status === 'active').map(monthlyEquivalent))
}

export interface Forecast {
  plannedIncome: Cents
  plannedExpense: Cents
  forecastBalance: Cents
}

/** Prévisionnel jusqu'à `to` : solde réel + revenus prévus non encaissés − dépenses prévues non payées. */
export function forecast(state: FinoraState, today: ISODate, to: ISODate): Forecast {
  const planned = state.operations.filter((o) => isPlanned(o) && cmp(o.date, to) <= 0)
  const familyOn = state.settings.family.exists && state.settings.family.enabled
  const plannedIncome = sum(planned.filter((o) => o.kind === 'income').map((o) => o.amountCents))
  const plannedExpense = sum(
    planned.filter((o) => o.kind === 'expense' || (o.kind === 'family' && familyOn)).map((o) => o.amountCents),
  )
  // Opérations déjà confirmées mais datées après aujourd'hui : elles ne font pas partie du solde réel du jour,
  // mais bien du prévisionnel (jamais comptées deux fois : elles ne sont plus "prévues").
  const confirmedAhead = cmp(to, today) > 0 ? netDone(state, addDaysISO(today), to) : 0
  return { plannedIncome, plannedExpense, forecastBalance: realBalance(state, today) + confirmedAhead + plannedIncome - plannedExpense }
}

/* ----------------------------- Séries pour les graphiques ----------------------------- */

export interface MonthPoint {
  month: MonthKey
  income: Cents
  expense: Cents
  plannedIncome: Cents
  plannedExpense: Cents
  balance: Cents
  savings: Cents
  saved: Cents
}

export function monthlyPoints(state: FinoraState, from: MonthKey, to: MonthKey, today: ISODate): MonthPoint[] {
  const cur = monthKey(today)
  return monthsBetween(from, to).map((mk) => {
    const start = monthStart(mk)
    const end = monthEnd(mk)
    const st = periodStats(state, start, end)
    const plannedOps = state.operations.filter((o) => isPlanned(o) && monthKey(o.date) === mk)
    const familyOn = state.settings.family.exists && state.settings.family.enabled
    const plannedIncome = sum(plannedOps.filter((o) => o.kind === 'income').map((o) => o.amountCents))
    const plannedExpense = sum(plannedOps.filter((o) => o.kind === 'expense' || (o.kind === 'family' && familyOn)).map((o) => o.amountCents))
    let balance: Cents
    if (mk <= cur) balance = balanceAt(state, mk === cur ? today : end)
    else balance = forecast(state, today, end).forecastBalance
    return {
      month: mk,
      income: st.income,
      expense: st.expense,
      plannedIncome,
      plannedExpense,
      balance,
      savings: savingsHeld(state, end),
      saved: st.saved,
    }
  })
}

export interface CategorySlice {
  categoryId: string
  name: string
  color: string
  cents: Cents
}

export function expenseByCategory(state: FinoraState, from: ISODate, to: ISODate): CategorySlice[] {
  const map = new Map<string, Cents>()
  for (const o of doneInRange(state, from, to)) {
    if (o.kind !== 'expense') continue
    const k = o.categoryId ?? 'none'
    map.set(k, (map.get(k) ?? 0) + o.amountCents)
  }
  return [...map.entries()]
    .map(([id, cents]) => {
      const c = state.categories.find((x) => x.id === id)
      return { categoryId: id, name: c?.name ?? 'Sans catégorie', color: c?.color ?? '#64748b', cents }
    })
    .sort((a, b) => b.cents - a.cents)
}

export function envelopeOf(state: FinoraState, id: string): Envelope | undefined {
  return state.envelopes.find((e) => e.id === id)
}
