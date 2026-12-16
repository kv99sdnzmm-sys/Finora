/**
 * Moteur de récurrence — fonctions pures.
 *
 * Principes :
 *  - Chaque occurrence est une Operation avec son propre id et son propre statut.
 *  - `occurrenceKey = seriesId|date théorique` rend la génération idempotente (zéro doublon),
 *    y compris si l'utilisateur a déplacé l'occurrence ou l'a annulée (tombstone "cancelled").
 *  - Une occurrence générée est TOUJOURS "planned" : on ne marque jamais payé automatiquement,
 *    même si l'application n'a pas été ouverte pendant des mois.
 */
import {
  addDays, addMonthsClamped, cmp, isValidISODate, type ISODate,
} from './dates'
import type { Operation, OpKind, Series, SeriesKind } from './types'
import { FinoraError } from './types'

export const SERIES_TO_OP_KIND: Record<SeriesKind, OpKind> = {
  income: 'income',
  expense: 'expense',
  savings_deposit: 'savings_deposit',
  family: 'family',
}

/** n-ième date théorique (n >= 0) calculée depuis l'ancre. */
export function nthDate(s: Series, n: number): ISODate {
  switch (s.frequency) {
    case 'weekly':
      return addDays(s.anchorDate, 7 * n)
    case 'monthly':
      return addMonthsClamped(s.anchorDate, n)
    case 'yearly':
      return addMonthsClamped(s.anchorDate, 12 * n)
    case 'custom': {
      const k = Math.max(1, Math.floor(s.customInterval ?? 1))
      const unit = s.customUnit ?? 'days'
      if (unit === 'days') return addDays(s.anchorDate, k * n)
      if (unit === 'weeks') return addDays(s.anchorDate, 7 * k * n)
      return addMonthsClamped(s.anchorDate, k * n)
    }
  }
}

/** Dates théoriques d'une récurrence comprises dans [from, to] (bornées par startDate / endDate). */
export function occurrenceDates(s: Series, from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = []
  const lower = cmp(from, s.startDate) > 0 ? from : s.startDate
  const upper = s.endDate && cmp(s.endDate, to) < 0 ? s.endDate : to
  if (cmp(lower, upper) > 0) return out
  let guard = 0
  for (let n = 0; guard++ < 20000; n++) {
    const d = nthDate(s, n)
    if (cmp(d, upper) > 0) break
    if (cmp(d, lower) >= 0) out.push(d)
  }
  return out
}

export const occurrenceKey = (seriesId: string, date: ISODate) => `${seriesId}|${date}`

export function newId(prefix = 'id'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${rnd}`
}

export function nowStamp(): string {
  return new Date().toISOString()
}

export function validateSeries(s: Pick<Series, 'amountCents' | 'anchorDate' | 'startDate' | 'endDate' | 'frequency' | 'customInterval' | 'name'>): void {
  if (!s.name?.trim()) throw new FinoraError('Le nom est obligatoire.')
  if (!Number.isSafeInteger(s.amountCents) || s.amountCents <= 0) throw new FinoraError('Le montant doit être supérieur à 0.')
  if (!isValidISODate(s.anchorDate) || !isValidISODate(s.startDate)) throw new FinoraError('Date invalide.')
  if (s.endDate && (!isValidISODate(s.endDate) || cmp(s.endDate, s.startDate) < 0))
    throw new FinoraError('La date de fin doit être postérieure à la date de début.')
  if (s.frequency === 'custom' && (!s.customInterval || s.customInterval < 1 || !Number.isInteger(s.customInterval)))
    throw new FinoraError("L'intervalle personnalisé doit être un entier supérieur ou égal à 1.")
}

/**
 * Génère les occurrences manquantes jusqu'à `horizon` (inclus).
 * Ne touche jamais aux occurrences existantes. Ignore les séries suspendues / supprimées.
 * `isActive` permet d'écarter certaines séries (ex. module Aide familiale désactivé).
 */
export function generateMissing(
  series: Series[],
  existing: Operation[],
  horizon: ISODate,
  isActive: (s: Series) => boolean = () => true,
): Operation[] {
  const keys = new Set<string>()
  for (const o of existing) if (o.occurrenceKey) keys.add(o.occurrenceKey)
  const created: Operation[] = []
  for (const s of series) {
    if (s.status !== 'active' || !isActive(s)) continue
    for (const d of occurrenceDates(s, s.startDate, horizon)) {
      const key = occurrenceKey(s.id, d)
      if (keys.has(key)) continue
      keys.add(key)
      created.push(buildOccurrence(s, d))
    }
  }
  return created
}

export function buildOccurrence(s: Series, date: ISODate): Operation {
  return {
    id: newId('op'),
    kind: SERIES_TO_OP_KIND[s.kind],
    name: s.name,
    amountCents: s.amountCents,
    plannedCents: s.amountCents,
    categoryId: s.categoryId,
    envelopeId: s.envelopeId,
    goalId: s.goalId,
    date,
    status: 'planned',
    description: s.description,
    seriesId: s.id,
    occurrenceKey: occurrenceKey(s.id, date),
    createdAt: nowStamp(),
  }
}

/** Date théorique d'origine d'une occurrence (clé), même si elle a été déplacée. */
export function originalDate(op: Operation): ISODate {
  return op.occurrenceKey ? op.occurrenceKey.split('|')[1] : op.date
}

/** Première date théorique strictement postérieure à `after`. */
export function nextOccurrenceAfter(s: Series, after: ISODate): ISODate | null {
  for (let n = 0; n < 20000; n++) {
    const d = nthDate(s, n)
    if (s.endDate && cmp(d, s.endDate) > 0) return null
    if (cmp(d, after) > 0) return d
  }
  return null
}

/** Équivalent mensuel d'une récurrence (pour "charges fixes mensuelles"). */
export function monthlyEquivalent(s: Series): number {
  switch (s.frequency) {
    case 'monthly': return s.amountCents
    case 'yearly': return Math.round(s.amountCents / 12)
    case 'weekly': return Math.round((s.amountCents * 52) / 12)
    case 'custom': {
      const k = Math.max(1, s.customInterval ?? 1)
      const unit = s.customUnit ?? 'days'
      const perYear = unit === 'days' ? 365 / k : unit === 'weeks' ? 52 / k : 12 / k
      return Math.round((s.amountCents * perYear) / 12)
    }
  }
}
