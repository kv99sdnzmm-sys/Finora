import { accDate } from '../domain/calc'
import { monthKey, type MonthKey } from '../domain/dates'
import type { FinoraState, Operation } from '../domain/types'

export const catOf = (s: FinoraState, id?: string) => s.categories.find((c) => c.id === id)
export const goalOf = (s: FinoraState, id?: string) => s.goals.find((g) => g.id === id)

export function groupByMonth<T extends Operation>(ops: T[], dateOf: (o: T) => string = (o) => o.date): [MonthKey, T[]][] {
  const m = new Map<MonthKey, T[]>()
  for (const o of ops) {
    const k = monthKey(dateOf(o))
    m.set(k, [...(m.get(k) ?? []), o])
  }
  return [...m.entries()]
}

export const liveOps = (s: FinoraState) => s.operations.filter((o) => o.status !== 'cancelled')
export const effDate = (o: Operation) => (o.status === 'done' ? accDate(o) : o.date)

export function sortAsc(ops: Operation[]) { return [...ops].sort((a, b) => effDate(a).localeCompare(effDate(b)) || a.createdAt.localeCompare(b.createdAt)) }
export function sortDesc(ops: Operation[]) { return [...ops].sort((a, b) => effDate(b).localeCompare(effDate(a)) || b.createdAt.localeCompare(a.createdAt)) }
