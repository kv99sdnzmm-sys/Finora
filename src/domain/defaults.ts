import type { Category, Envelope, FinoraState, Settings } from './types'
import { SCHEMA_VERSION } from './types'
import { todayISO } from './dates'

const stamp = () => new Date().toISOString()

const exp = (id: string, name: string, color: string): Category => ({ id, name, kind: 'expense', color, builtin: true })
const inc = (id: string, name: string, color: string): Category => ({ id, name, kind: 'income', color, builtin: true })

export const DEFAULT_CATEGORIES: Category[] = [
  exp('cat_logement', 'Logement', '#6366f1'),
  exp('cat_sport', 'Salle de sport', '#f97316'),
  exp('cat_telephone', 'Téléphone / Orange', '#0ea5e9'),
  exp('cat_internet', 'Internet / Wi-Fi', '#06b6d4'),
  exp('cat_abonnements', 'Abonnements', '#a855f7'),
  exp('cat_courses', 'Courses', '#19C995'),
  exp('cat_transport', 'Transport', '#eab308'),
  exp('cat_shopping', 'Shopping', '#ec4899'),
  exp('cat_restaurants', 'Restaurants', '#ef4444'),
  exp('cat_loisirs', 'Loisirs', '#F2C45E'),
  exp('cat_sante', 'Santé', '#14b8a6'),
  exp('cat_factures', 'Factures', '#64748b'),
  exp('cat_autres', 'Autres', '#94a3b8'),
  inc('cat_salaire', 'Salaire', '#19C995'),
  inc('cat_primes', 'Primes', '#F2C45E'),
  inc('cat_remboursements', 'Remboursements', '#38bdf8'),
  inc('cat_aides', 'Aides', '#a78bfa'),
  inc('cat_exceptionnel', 'Revenus exceptionnels', '#fb923c'),
  inc('cat_autres_revenus', 'Autres revenus', '#94a3b8'),
]

export const FALLBACK_EXPENSE_CATEGORY = 'cat_autres'
export const FALLBACK_INCOME_CATEGORY = 'cat_autres_revenus'

export function defaultEnvelopes(): Envelope[] {
  const t = stamp()
  const e = (id: string, name: string, kind: Envelope['kind'], color: string): Envelope => ({
    id, name, kind, budgetCents: 0, color, createdAt: t,
  })
  return [
    e('env_factures', 'Factures', 'normal', '#64748b'),
    e('env_courses', 'Courses', 'normal', '#19C995'),
    e('env_epargne', 'Épargne', 'savings', '#F2C45E'),
    e('env_loisirs', 'Loisirs', 'normal', '#a855f7'),
    e('env_imprevus', 'Imprévus', 'normal', '#ef4444'),
    e('env_libre', 'Argent libre', 'free', '#38bdf8'),
  ]
}

export function defaultSettings(today = todayISO()): Settings {
  return {
    onboardingDone: false,
    startDate: today,
    openingBalanceCents: 0,
    carryMode: 'auto',
    fixedStartCents: 0,
    manualStarts: {},
    pleasure: { limitCents: 0, categoryIds: ['cat_loisirs'] },
    family: {
      exists: false,
      enabled: false,
      hidden: false,
      label: 'Aide familiale — Maman',
      monthlyBudgetCents: 0,
      plannedAmountCents: 0,
      frequency: 'monthly',
      plannedDay: 1,
    },
    demoData: false,
  }
}

export function emptyState(today = todayISO()): FinoraState {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: defaultSettings(today),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    series: [],
    operations: [],
    goals: [],
    envelopes: defaultEnvelopes(),
    envelopeMovements: [],
  }
}
