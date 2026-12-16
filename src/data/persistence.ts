import { emptyState } from '../domain/defaults'
import type { FinoraState } from '../domain/types'
import { SCHEMA_VERSION } from '../domain/types'
import type { FinoraDB } from './db'

type TableKey = 'categories' | 'series' | 'operations' | 'goals' | 'envelopes' | 'envelopeMovements'
const TABLES: TableKey[] = ['categories', 'series', 'operations', 'goals', 'envelopes', 'envelopeMovements']

export async function hasData(db: FinoraDB): Promise<boolean> {
  return (await db.meta.get('settings')) !== undefined
}

export async function loadState(db: FinoraDB): Promise<FinoraState> {
  const settings = (await db.meta.get('settings'))?.value
  if (!settings) return emptyState()
  const base = emptyState()
  const [categories, series, operations, goals, envelopes, envelopeMovements] = await Promise.all(TABLES.map((t) => (db as any)[t].toArray()))
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...base.settings, ...settings, family: { ...base.settings.family, ...settings.family } },
    categories, series, operations, goals, envelopes, envelopeMovements,
  }
}

/**
 * Persiste uniquement la DIFFÉRENCE entre deux états (les objets inchangés gardent leur référence).
 * Une seule transaction : tout est écrit ou rien (pas d'état à moitié sauvegardé).
 */
export async function saveDiff(db: FinoraDB, prev: FinoraState | null, next: FinoraState): Promise<void> {
  await db.transaction('rw', [db.meta, db.categories, db.series, db.operations, db.goals, db.envelopes, db.envelopeMovements], async () => {
    if (!prev || prev.settings !== next.settings) await db.meta.put({ key: 'settings', value: next.settings })
    for (const t of TABLES) {
      const before = new Map<string, unknown>((prev?.[t] ?? []).map((x: any) => [x.id, x]))
      const after = next[t] as { id: string }[]
      const table = (db as any)[t]
      const nextIds = new Set(after.map((x) => x.id))
      const toDelete = [...before.keys()].filter((id) => !nextIds.has(id))
      const toPut = after.filter((x) => before.get(x.id) !== x)
      if (toDelete.length) await table.bulkDelete(toDelete)
      if (toPut.length) await table.bulkPut(toPut)
    }
  })
}

/** Remplace TOUTES les données (restauration / import confirmé). */
export async function replaceAll(db: FinoraDB, next: FinoraState): Promise<void> {
  await db.transaction('rw', [db.meta, db.categories, db.series, db.operations, db.goals, db.envelopes, db.envelopeMovements], async () => {
    for (const t of TABLES) await (db as any)[t].clear()
    await db.meta.put({ key: 'settings', value: next.settings })
    for (const t of TABLES) if ((next[t] as unknown[]).length) await (db as any)[t].bulkAdd(next[t])
  })
}

/** Sérialise les écritures pour qu'elles s'exécutent dans l'ordre, une par une. */
export function createWriteQueue() {
  let chain: Promise<unknown> = Promise.resolve()
  return <T>(job: () => Promise<T>): Promise<T> => {
    const run = chain.then(job, job)
    chain = run.catch(() => undefined)
    return run
  }
}
