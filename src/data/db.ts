import Dexie, { type Table } from 'dexie'
import type { Category, Envelope, EnvelopeMovement, Operation, SavingsGoal, Series, Settings } from '../domain/types'

export interface MetaRow { key: string; value: Settings }
export interface SnapshotRow { id: string; createdAt: string; reason: string; json: string }

/**
 * Base IndexedDB locale. Les données ne quittent jamais l'appareil.
 * Versionnage Dexie : toute évolution de schéma = nouvelle version + upgrade() (voir migrations.ts pour les sauvegardes JSON).
 */
export class FinoraDB extends Dexie {
  meta!: Table<MetaRow, string>
  categories!: Table<Category, string>
  series!: Table<Series, string>
  operations!: Table<Operation, string>
  goals!: Table<SavingsGoal, string>
  envelopes!: Table<Envelope, string>
  envelopeMovements!: Table<EnvelopeMovement, string>
  snapshots!: Table<SnapshotRow, string>

  constructor(name = 'finora') {
    super(name)
    this.version(1).stores({
      meta: 'key',
      categories: 'id',
      series: 'id, kind, status',
      operations: 'id, date, status, seriesId, kind, &occurrenceKey',
      goals: 'id',
      envelopes: 'id',
      envelopeMovements: 'id, date',
      snapshots: 'id, createdAt',
    })
  }
}
