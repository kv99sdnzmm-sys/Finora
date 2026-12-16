import type { Cents } from './money'
import type { ISODate, MonthKey } from './dates'

export const SCHEMA_VERSION = 1

export type OpKind = 'income' | 'expense' | 'savings_deposit' | 'savings_withdrawal' | 'family'
export type OpStatus = 'planned' | 'done' | 'cancelled'
export type Frequency = 'once' | 'weekly' | 'monthly' | 'yearly' | 'custom'
export type CustomUnit = 'days' | 'weeks' | 'months'
export type SeriesStatus = 'active' | 'suspended' | 'deleted'
export type SeriesKind = 'income' | 'expense' | 'savings_deposit' | 'family'

export interface Category {
  id: string
  name: string
  kind: 'income' | 'expense'
  color: string
  builtin?: boolean
}

/** Modèle d'une récurrence. Les occurrences sont des Operation indépendantes. */
export interface Series {
  id: string
  kind: SeriesKind
  name: string
  amountCents: Cents
  categoryId?: string
  envelopeId?: string
  goalId?: string
  description?: string
  frequency: Exclude<Frequency, 'once'>
  customInterval?: number
  customUnit?: CustomUnit
  /** Date d'ancrage : fixe le jour du mois / de la semaine (évite la dérive 31 → 28 → 28). */
  anchorDate: ISODate
  /** Première occurrence générée (>= anchorDate). */
  startDate: ISODate
  endDate?: ISODate
  status: SeriesStatus
  createdAt: string
}

/** Une occurrence ponctuelle ou issue d'une récurrence. */
export interface Operation {
  id: string
  kind: OpKind
  name: string
  /** Montant effectif (égal au montant prévu tant que non confirmé / modifié). */
  amountCents: Cents
  /** Montant initialement prévu (conservé quand le montant réel diffère). */
  plannedCents: Cents
  categoryId?: string
  envelopeId?: string
  goalId?: string
  /** Date prévue / d'échéance. */
  date: ISODate
  /** Date de réalisation (encaissement / paiement). */
  doneDate?: ISODate
  status: OpStatus
  description?: string
  seriesId?: string
  /** Clé d'idempotence "seriesId|date d'origine" : empêche les doublons même si la date est modifiée. */
  occurrenceKey?: string
  /** Occurrence modifiée individuellement : exclue des modifications "toutes les futures". */
  overridden?: boolean
  exceptional?: boolean
  createdAt: string
}

export interface SavingsGoal {
  id: string
  name: string
  targetCents: Cents
  deadline?: ISODate
  monthlyPlannedCents: Cents
  contributionDay: number
  description?: string
  status: 'active' | 'achieved' | 'archived'
  seriesId?: string
  createdAt: string
}

export type EnvelopeKind = 'normal' | 'savings' | 'free'

export interface Envelope {
  id: string
  name: string
  kind: EnvelopeKind
  budgetCents: Cents
  color: string
  createdAt: string
}

/** Mouvement virtuel entre enveloppes : jamais un revenu ni une dépense. */
export interface EnvelopeMovement {
  id: string
  /** null = argent non affecté (solde général) */
  fromId: string | null
  toId: string | null
  amountCents: Cents
  date: ISODate
  note?: string
  createdAt: string
}

export type CarryMode = 'auto' | 'fixed' | 'manual'

export interface FamilyModule {
  exists: boolean
  enabled: boolean
  hidden: boolean
  label: string
  monthlyBudgetCents: Cents
  plannedAmountCents: Cents
  frequency: Exclude<Frequency, 'once'>
  plannedDay: number
  startDate?: ISODate
  seriesId?: string
}

export interface Settings {
  onboardingDone: boolean
  startDate: ISODate
  openingBalanceCents: Cents
  carryMode: CarryMode
  fixedStartCents: Cents
  manualStarts: Record<MonthKey, Cents>
  pleasure: { limitCents: Cents; categoryIds: string[] }
  family: FamilyModule
  demoData: boolean
  lastBackupAt?: string
}

export interface FinoraState {
  schemaVersion: number
  settings: Settings
  categories: Category[]
  series: Series[]
  operations: Operation[]
  goals: SavingsGoal[]
  envelopes: Envelope[]
  envelopeMovements: EnvelopeMovement[]
}

export class FinoraError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FinoraError'
  }
}

export const OP_KIND_LABEL: Record<OpKind, string> = {
  income: 'Revenu',
  expense: 'Dépense',
  savings_deposit: "Versement d'épargne",
  savings_withdrawal: "Retrait d'épargne",
  family: 'Aide familiale',
}

export const FREQ_LABEL: Record<Frequency, string> = {
  once: 'Ponctuelle',
  weekly: 'Hebdomadaire',
  monthly: 'Mensuelle',
  yearly: 'Annuelle',
  custom: 'Personnalisée',
}
