/**
 * Migrations des sauvegardes JSON (indépendantes des migrations Dexie).
 * Chaque version de schéma a une fonction qui amène les données à la version suivante.
 */
import { emptyState } from '../domain/defaults'
import { SCHEMA_VERSION, FinoraError } from '../domain/types'

type Raw = Record<string, any>

const steps: Record<number, (d: Raw) => Raw> = {
  // v0 → v1 : anciennes sauvegardes sans enveloppes / mouvements / module famille
  0: (d) => {
    const base = emptyState()
    return {
      ...d,
      schemaVersion: 1,
      envelopes: d.envelopes ?? base.envelopes,
      envelopeMovements: d.envelopeMovements ?? [],
      series: d.series ?? [],
      goals: d.goals ?? [],
      categories: d.categories ?? base.categories,
      settings: { ...base.settings, ...(d.settings ?? {}), family: { ...base.settings.family, ...(d.settings?.family ?? {}) } },
    }
  },
}

export function migrateData(data: Raw): Raw {
  let v = Number.isInteger(data?.schemaVersion) ? data.schemaVersion : 0
  if (v > SCHEMA_VERSION) throw new FinoraError(`Cette sauvegarde provient d'une version plus récente de Finora (schéma ${v}). Mettez l'application à jour.`)
  let d = data
  while (v < SCHEMA_VERSION) {
    const step = steps[v]
    if (!step) throw new FinoraError(`Migration introuvable pour le schéma ${v}.`)
    d = step(d)
    v = d.schemaVersion
  }
  return d
}
