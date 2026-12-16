import { addOperation, addGoal, allocateToEnvelope, depositSavings, markDone, setPleasure, updateSettings } from './actions'
import { addMonthsToKey, monthKey, toISO, parseISO, type ISODate } from './dates'
import type { FinoraState, Operation } from './types'

/** Données de démonstration FACULTATIVES : toutes marquées (démo) et supprimables en un clic. */
export const DEMO_TAG = '[démo]'

export function loadDemo(state: FinoraState, today: ISODate): FinoraState {
  const { y, m } = parseISO(today)
  const first = toISO(y, m, 1)
  const d = (n: number) => toISO(y, m, n)
  let s = updateSettings(state, { startDate: addMonthsToKey(monthKey(first), -2) + '-01', openingBalanceCents: 120000, demoData: true })
  const add = (kind: 'income' | 'expense', name: string, cents: number, date: ISODate, freq: any, categoryId: string, done = false) => {
    s = addOperation(s, { kind, name: `${name} ${DEMO_TAG}`, amountCents: cents, date, frequency: freq, categoryId, done }, today)
  }
  const back2 = addMonthsToKey(monthKey(first), -2) + '-01'
  add('income', 'Salaire', 215000, back2.slice(0, 8) + '28', 'monthly', 'cat_salaire')
  add('expense', 'Loyer', 62000, back2.slice(0, 8) + '03', 'monthly', 'cat_logement')
  add('expense', 'Wi-Fi', 3000, back2.slice(0, 8) + '05', 'monthly', 'cat_internet')
  add('expense', 'Téléphone', 2000, back2.slice(0, 8) + '08', 'monthly', 'cat_telephone')
  add('expense', 'Salle de sport', 3500, back2.slice(0, 8) + '10', 'monthly', 'cat_sport')
  // Confirme les échéances passées de la démo pour avoir un historique crédible
  const past = s.operations.filter((o: Operation) => o.name.endsWith(DEMO_TAG) && o.date < today)
  for (const o of past) s = markDone(s, o.id, {}, today)
  add('expense', 'Courses', 8200, d(Math.max(1, parseISO(today).d - 3)), 'once', 'cat_courses', true)
  add('expense', 'Cinéma', 2400, d(Math.max(1, parseISO(today).d - 2)), 'once', 'cat_loisirs', true)
  s = addGoal(s, { name: `Vacances ${DEMO_TAG}`, targetCents: 150000, monthlyPlannedCents: 20000, deadline: toISO(y + 1, 6, 30) }, today)
  s = depositSavings(s, s.goals[s.goals.length - 1].id, 35000, d(1))
  s = allocateToEnvelope(s, 'env_courses', 25000, d(1), 'démo')
  s = setPleasure(s, 15000)
  return s
}

export function removeDemo(state: FinoraState): FinoraState {
  const demoSeries = new Set(state.series.filter((x) => x.name.includes(DEMO_TAG) || (x.goalId && state.goals.find((g) => g.id === x.goalId)?.name.includes(DEMO_TAG))).map((x) => x.id))
  const demoGoals = new Set(state.goals.filter((g) => g.name.includes(DEMO_TAG)).map((g) => g.id))
  return {
    ...state,
    series: state.series.filter((x) => !demoSeries.has(x.id)),
    operations: state.operations.filter((o) => !o.name.includes(DEMO_TAG) && !(o.seriesId && demoSeries.has(o.seriesId)) && !(o.goalId && demoGoals.has(o.goalId))),
    goals: state.goals.filter((g) => !demoGoals.has(g.id)),
    envelopeMovements: state.envelopeMovements.filter((mv) => mv.note !== 'démo'),
    settings: { ...state.settings, demoData: false, openingBalanceCents: 0, pleasure: { ...state.settings.pleasure, limitCents: 0 } },
  }
}
