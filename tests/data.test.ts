import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import * as A from '../src/domain/actions'
import { realBalance } from '../src/domain/calc'
import { FinoraDB } from '../src/data/db'
import { applyImport, backupToJSON, createSnapshot, listSnapshots, operationsToCSV, restoreSnapshot, validateBackup } from '../src/data/backup'
import { hasData, loadState, replaceAll, saveDiff } from '../src/data/persistence'
import { migrateData } from '../src/data/migrations'
import { emptyState } from '../src/domain/defaults'
import { fresh, TODAY } from './helpers'

let n = 0
const newDb = () => new FinoraDB(`test-${Date.now()}-${n++}`)

function sample() {
  let s = fresh({ opening: 100000 })
  s = A.addOperation(s, { kind: 'income', name: 'Salaire', amountCents: 200000, date: '2026-01-05', frequency: 'monthly', done: true }, TODAY)
  s = A.addOperation(s, { kind: 'expense', name: '=HYPERLINK("x")', amountCents: 1234, date: '2026-01-06', frequency: 'once', done: true, description: 'a;b "c"' }, TODAY)
  s = A.addGoal(s, { name: 'Vacances', targetCents: 100000, monthlyPlannedCents: 5000 }, TODAY)
  s = A.allocateToEnvelope(s, 'env_courses', 3000, TODAY)
  return s
}

describe('persistance IndexedDB', () => {
  it('base vide au départ', async () => {
    const db = newDb()
    expect(await hasData(db)).toBe(false)
    expect((await loadState(db)).operations).toHaveLength(0)
  })
  it('les données survivent à la fermeture / réouverture', async () => {
    const name = `persist-${Date.now()}`
    let db = new FinoraDB(name)
    const s = sample()
    await saveDiff(db, null, s)
    db.close()
    db = new FinoraDB(name) // "réouverture de l'application"
    const back = await loadState(db)
    expect(back.operations).toHaveLength(s.operations.length)
    expect(back.goals).toHaveLength(1)
    expect(back.envelopeMovements).toHaveLength(1)
    expect(realBalance(back, TODAY)).toBe(realBalance(s, TODAY))
  })
  it('saveDiff n’écrit que la différence et gère les suppressions', async () => {
    const db = newDb()
    let s = sample()
    await saveDiff(db, null, s)
    const id = s.operations.find((o) => o.name === 'Salaire')!.id
    const s2 = A.deleteOperation(s, id, 'one', TODAY)
    await saveDiff(db, s, s2)
    const back = await loadState(db)
    expect(back.operations.find((o) => o.id === id)?.status).toBe('cancelled')
    const s3 = A.deleteGoal(s2, s2.goals[0].id)
    await saveDiff(db, s2, s3)
    const back3 = await loadState(db)
    expect(back3.goals).toHaveLength(0)
    expect(back3.operations.filter((o) => o.goalId)).toHaveLength(0)
  })
  it('plusieurs opérations successives persistées dans l’ordre', async () => {
    const db = newDb()
    let s = fresh({ opening: 0 })
    await saveDiff(db, null, s)
    for (let i = 1; i <= 20; i++) {
      const prev = s
      s = A.addOperation(s, { kind: 'income', name: `R${i}`, amountCents: 100 * i, date: '2026-01-10', frequency: 'once', done: true }, TODAY)
      await saveDiff(db, prev, s)
    }
    const back = await loadState(db)
    expect(realBalance(back, TODAY)).toBe(100 * 210)
  })
})

describe('export / import JSON', () => {
  it('aller-retour sans perte', () => {
    const s = sample()
    const rep = validateBackup(backupToJSON(s))
    expect(rep.ok).toBe(true)
    expect(rep.state!.operations).toHaveLength(s.operations.length)
    expect(realBalance(rep.state!, TODAY)).toBe(realBalance(s, TODAY))
    expect(rep.summary!.goals).toBe(1)
  })
  it('refuse un fichier invalide ou étranger', () => {
    expect(validateBackup('pas du json').ok).toBe(false)
    expect(validateBackup('{"foo":1}').ok).toBe(false)
    expect(validateBackup('{"app":"autre","data":{}}').ok).toBe(false)
  })
  it('détecte montants non entiers, dates invalides et doublons', () => {
    const f = JSON.parse(backupToJSON(sample()))
    f.data.operations[0].amountCents = 12.5
    f.data.operations[1].date = '2026-02-30'
    f.data.operations[2].occurrenceKey = f.data.operations[3].occurrenceKey
    const rep = validateBackup(JSON.stringify(f))
    expect(rep.ok).toBe(false)
    expect(rep.errors.some((e) => e.includes('montant'))).toBe(true)
    expect(rep.errors.some((e) => e.includes('date'))).toBe(true)
  })
  it('refuse un schéma plus récent', () => {
    const f = JSON.parse(backupToJSON(sample()))
    f.data.schemaVersion = 99
    const rep = validateBackup(JSON.stringify(f))
    expect(rep.ok).toBe(false)
    expect(rep.errors[0]).toContain('plus récente')
  })
  it('migre une ancienne sauvegarde (v0) sans enveloppes', () => {
    const old = { settings: { ...emptyState().settings, openingBalanceCents: 5000, startDate: '2026-01-01' }, operations: [], categories: [] }
    const m = migrateData(old)
    expect(m.schemaVersion).toBe(1)
    expect(m.envelopes.length).toBeGreaterThan(0)
    expect(m.envelopeMovements).toEqual([])
    const rep = validateBackup(JSON.stringify({ app: 'finora', schemaVersion: 0, exportedAt: 'x', data: old }))
    expect(rep.ok).toBe(true)
  })
  it('l’import ne touche pas aux données tant qu’il n’est pas appliqué ; l’application crée un instantané avant', async () => {
    const db = newDb()
    const mine = sample()
    await saveDiff(db, null, mine)
    const other = fresh({ opening: 777 })
    const rep = validateBackup(backupToJSON(other)) // vérification seule
    expect((await loadState(db)).settings.openingBalanceCents).toBe(100000)
    await applyImport(db, rep) // après confirmation
    expect((await loadState(db)).settings.openingBalanceCents).toBe(777)
    const snaps = await listSnapshots(db)
    expect(snaps[0].reason).toBe('Avant import')
    const restored = await restoreSnapshot(db, snaps[0].id)
    expect(restored.settings.openingBalanceCents).toBe(100000)
    expect((await loadState(db)).operations.length).toBe(mine.operations.length)
  })
  it('instantanés : conserve au plus 10', async () => {
    const db = newDb()
    for (let i = 0; i < 13; i++) await createSnapshot(db, fresh(), `t${i}`)
    expect(await db.snapshots.count()).toBe(10)
  })
  it('replaceAll remplace tout', async () => {
    const db = newDb()
    await saveDiff(db, null, sample())
    await replaceAll(db, fresh({ opening: 1 }))
    const b = await loadState(db)
    expect(b.operations).toHaveLength(0)
    expect(b.goals).toHaveLength(0)
  })
})

describe('export CSV', () => {
  it('format français, BOM, séparateur ; et neutralisation des formules', () => {
    const csv = operationsToCSV(sample())
    expect(csv.startsWith('﻿')).toBe(true)
    const lines = csv.split('\r\n')
    expect(lines[0]).toContain('Montant (EUR)')
    expect(csv).toContain('12,34')
    expect(csv).toContain('05/01/2026')
    expect(csv).toContain(`'=HYPERLINK`) // pas de formule exécutable
    expect(csv).toContain('"a;b ""c"""') // échappement
  })
})
