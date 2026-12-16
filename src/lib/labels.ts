import type { Operation, OpKind } from '../domain/types'

/** Vocabulaire : dépense → "Réglée" ; revenu → "Encaissé" ; épargne / aide → "Versé". */
export function doneWord(kind: OpKind): string {
  return kind === 'income' ? 'Encaissé' : kind === 'expense' ? 'Réglée' : 'Versé'
}
export function plannedWord(kind: OpKind): string {
  return kind === 'expense' ? 'À régler' : 'Prévu'
}
export function statusLabel(o: Operation): string {
  if (o.status === 'cancelled') return 'Annulée'
  return o.status === 'done' ? doneWord(o.kind) : plannedWord(o.kind)
}
/** Libellé de l'action de confirmation. */
export function confirmVerb(kind: OpKind): string {
  return kind === 'income' ? 'Encaissé' : kind === 'expense' ? 'Réglé' : 'Versé'
}
export const KIND_COLOR: Record<OpKind, string> = {
  income: '#19C995',
  expense: '#fb7185',
  savings_deposit: '#38bdf8',
  savings_withdrawal: '#38bdf8',
  family: '#a78bfa',
}
