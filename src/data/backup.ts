import { isValidISODate } from '../domain/dates'
import { formatDateFR } from '../domain/dates'
import { emptyState } from '../domain/defaults'
import { isCents } from '../domain/money'
import type { FinoraState } from '../domain/types'
import { FinoraError, OP_KIND_LABEL, SCHEMA_VERSION } from '../domain/types'
import type { FinoraDB } from './db'
import { migrateData } from './migrations'
import { loadState, replaceAll } from './persistence'

export const APP_ID = 'finora'

export interface BackupFile {
  app: typeof APP_ID
  schemaVersion: number
  exportedAt: string
  data: FinoraState
}

export function exportBackup(state: FinoraState, now = new Date()): BackupFile {
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data: state }
}

export const backupToJSON = (state: FinoraState) => JSON.stringify(exportBackup(state), null, 2)

export interface ImportReport {
  ok: boolean
  errors: string[]
  warnings: string[]
  state?: FinoraState
  summary?: { operations: number; series: number; goals: number; envelopes: number; categories: number; exportedAt?: string; schemaVersion: number }
}

const OP_KINDS = ['income', 'expense', 'savings_deposit', 'savings_withdrawal', 'family']
const OP_STATUS = ['planned', 'done', 'cancelled']
const FREQS = ['weekly', 'monthly', 'yearly', 'custom']
const SER_STATUS = ['active', 'suspended', 'deleted']

/** Vérifie intégralement un fichier AVANT toute écriture : structure, types, montants entiers, dates, références. */
export function validateBackup(text: string): ImportReport {
  const errors: string[] = []
  const warnings: string[] = []
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, errors: ["Le fichier n'est pas un JSON valide."], warnings }
  }
  if (!parsed || typeof parsed !== 'object' || parsed.app !== APP_ID || typeof parsed.data !== 'object' || parsed.data === null)
    return { ok: false, errors: ["Ce fichier n'est pas une sauvegarde Finora."], warnings }

  let data: any
  try {
    data = migrateData({ ...parsed.data, schemaVersion: parsed.data.schemaVersion ?? parsed.schemaVersion })
  } catch (e) {
    return { ok: false, errors: [e instanceof FinoraError ? e.message : 'Migration impossible.'], warnings }
  }

  const arr = (k: string) => {
    if (!Array.isArray(data[k])) { errors.push(`Section « ${k} » manquante ou invalide.`); return [] as any[] }
    return data[k] as any[]
  }
  const ops = arr('operations'), series = arr('series'), goals = arr('goals'), envs = arr('envelopes'), cats = arr('categories'), mvs = arr('envelopeMovements')
  const s = data.settings
  if (!s || typeof s !== 'object') errors.push('Réglages manquants.')
  else {
    if (!isValidISODate(s.startDate)) errors.push('Date de départ invalide dans les réglages.')
    if (!isCents(s.openingBalanceCents)) errors.push('Solde initial invalide.')
    if (!['auto', 'fixed', 'manual'].includes(s.carryMode)) errors.push('Mode de report du solde invalide.')
  }

  const ids = (list: any[], label: string) => {
    const seen = new Set<string>()
    list.forEach((x, i) => {
      if (!x || typeof x.id !== 'string' || !x.id) errors.push(`${label} n°${i + 1} : identifiant manquant.`)
      else if (seen.has(x.id)) errors.push(`${label} : identifiant en double (${x.id}).`)
      else seen.add(x.id)
    })
    return seen
  }
  const opIds = ids(ops, 'Opération'); void opIds
  const serIds = ids(series, 'Récurrence')
  const goalIds = ids(goals, 'Objectif')
  const envIds = ids(envs, 'Enveloppe')
  const catIds = ids(cats, 'Catégorie')
  ids(mvs, 'Mouvement')

  const keys = new Set<string>()
  ops.forEach((o, i) => {
    const w = `Opération n°${i + 1}`
    if (!OP_KINDS.includes(o.kind)) errors.push(`${w} : type inconnu.`)
    if (!OP_STATUS.includes(o.status)) errors.push(`${w} : statut inconnu.`)
    if (!isCents(o.amountCents) || o.amountCents < 0) errors.push(`${w} : montant invalide (centimes entiers attendus).`)
    if (!isCents(o.plannedCents)) errors.push(`${w} : montant prévu invalide.`)
    if (!isValidISODate(o.date)) errors.push(`${w} : date invalide.`)
    if (o.doneDate !== undefined && !isValidISODate(o.doneDate)) errors.push(`${w} : date de règlement invalide.`)
    if (o.status === 'done' && o.doneDate === undefined) warnings.push(`${w} : confirmée sans date de règlement (la date prévue sera utilisée).`)
    if (o.seriesId && !serIds.has(o.seriesId)) warnings.push(`${w} : récurrence d'origine introuvable.`)
    if (o.goalId && !goalIds.has(o.goalId)) warnings.push(`${w} : objectif d'épargne introuvable.`)
    if (o.categoryId && !catIds.has(o.categoryId)) warnings.push(`${w} : catégorie introuvable.`)
    if (o.occurrenceKey) {
      if (keys.has(o.occurrenceKey)) errors.push(`${w} : occurrence en double (${o.occurrenceKey}).`)
      keys.add(o.occurrenceKey)
    }
  })
  series.forEach((x, i) => {
    const w = `Récurrence n°${i + 1}`
    if (!FREQS.includes(x.frequency)) errors.push(`${w} : fréquence inconnue.`)
    if (!SER_STATUS.includes(x.status)) errors.push(`${w} : statut inconnu.`)
    if (!isCents(x.amountCents) || x.amountCents <= 0) errors.push(`${w} : montant invalide.`)
    if (!isValidISODate(x.anchorDate) || !isValidISODate(x.startDate)) errors.push(`${w} : date invalide.`)
  })
  goals.forEach((g, i) => {
    if (!isCents(g.targetCents) || g.targetCents <= 0) errors.push(`Objectif n°${i + 1} : montant cible invalide.`)
    if (!isCents(g.monthlyPlannedCents) || g.monthlyPlannedCents < 0) errors.push(`Objectif n°${i + 1} : contribution invalide.`)
  })
  mvs.forEach((m, i) => {
    if (!isCents(m.amountCents) || m.amountCents <= 0) errors.push(`Mouvement d'enveloppe n°${i + 1} : montant invalide.`)
    if (m.fromId && !envIds.has(m.fromId)) warnings.push(`Mouvement n°${i + 1} : enveloppe source introuvable.`)
    if (m.toId && !envIds.has(m.toId)) warnings.push(`Mouvement n°${i + 1} : enveloppe de destination introuvable.`)
  })

  if (errors.length) return { ok: false, errors: errors.slice(0, 30), warnings: warnings.slice(0, 30) }

  const base = emptyState()
  const state: FinoraState = {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...base.settings, ...data.settings, family: { ...base.settings.family, ...data.settings.family } },
    categories: cats, series, operations: ops.map((o) => (o.status === 'done' && !o.doneDate ? { ...o, doneDate: o.date } : o)),
    goals, envelopes: envs, envelopeMovements: mvs,
  }
  return {
    ok: true, errors, warnings: warnings.slice(0, 30), state,
    summary: { operations: ops.length, series: series.length, goals: goals.length, envelopes: envs.length, categories: cats.length, exportedAt: parsed.exportedAt, schemaVersion: parsed.schemaVersion ?? data.schemaVersion },
  }
}

/* ---------------------------- CSV ---------------------------- */

const STATUS_LABEL: Record<string, string> = { planned: 'Prévu', done: 'Confirmé', cancelled: 'Annulé' }

/** Neutralise l'injection de formules (=, +, -, @) quand le CSV est ouvert dans un tableur. */
function csvCell(v: string | number): string {
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function operationsToCSV(state: FinoraState): string {
  const cat = new Map(state.categories.map((c) => [c.id, c.name]))
  const env = new Map(state.envelopes.map((e) => [e.id, e.name]))
  const head = ['Date prévue', 'Date de règlement', 'Type', 'Nom', 'Catégorie', 'Enveloppe', 'Montant (EUR)', 'Montant prévu (EUR)', 'Statut', 'Récurrente', 'Description']
  const eur = (c: number) => `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`
  const rows = [...state.operations]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((o) => [
      formatDateFR(o.date), o.doneDate ? formatDateFR(o.doneDate) : '', OP_KIND_LABEL[o.kind], o.name, (o.categoryId && cat.get(o.categoryId)) || '',
      (o.envelopeId && env.get(o.envelopeId)) || '', eur(o.amountCents), eur(o.plannedCents), STATUS_LABEL[o.status], o.seriesId ? 'Oui' : 'Non', o.description ?? '',
    ].map((x) => csvCell(x)).join(';'))
  return '﻿' + [head.join(';'), ...rows].join('\r\n')
}

/* ---------------------------- Sauvegardes locales automatiques ---------------------------- */

const MAX_SNAPSHOTS = 10

export async function createSnapshot(db: FinoraDB, state: FinoraState, reason: string): Promise<void> {
  const id = `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  await db.snapshots.put({ id, createdAt: new Date().toISOString(), reason, json: backupToJSON(state) })
  const all = await db.snapshots.orderBy('createdAt').toArray()
  if (all.length > MAX_SNAPSHOTS) await db.snapshots.bulkDelete(all.slice(0, all.length - MAX_SNAPSHOTS).map((s) => s.id))
}

export const listSnapshots = (db: FinoraDB) => db.snapshots.orderBy('createdAt').reverse().toArray()

/** Restaure une sauvegarde locale. Un instantané de l'état actuel est pris AVANT pour ne rien perdre. */
export async function restoreSnapshot(db: FinoraDB, snapshotId: string): Promise<FinoraState> {
  const snap = await db.snapshots.get(snapshotId)
  if (!snap) throw new FinoraError('Sauvegarde introuvable.')
  const rep = validateBackup(snap.json)
  if (!rep.ok || !rep.state) throw new FinoraError('Cette sauvegarde locale est corrompue.')
  await createSnapshot(db, await loadState(db), 'Avant restauration')
  await replaceAll(db, rep.state)
  return rep.state
}

/** Import d'un fichier validé — à appeler UNIQUEMENT après confirmation explicite de l'utilisateur. */
export async function applyImport(db: FinoraDB, report: ImportReport): Promise<FinoraState> {
  if (!report.ok || !report.state) throw new FinoraError("Le fichier n'a pas passé la vérification.")
  await createSnapshot(db, await loadState(db), 'Avant import')
  await replaceAll(db, report.state)
  return report.state
}
