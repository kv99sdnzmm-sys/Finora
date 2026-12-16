import { describe, expect, it } from 'vitest'
import { addOperation, deleteOperation, deleteSeries, ensureHorizon, markDone, resumeSeries, suspendSeries, updateOperation } from '../src/domain/actions'
import { nthDate, occurrenceDates } from '../src/domain/recurrence'
import { addMonthsClamped, daysInMonth, isLeapYear } from '../src/domain/dates'
import type { Series } from '../src/domain/types'
import { fresh, opsOf, TODAY } from './helpers'

const monthly = (anchor: string, extra: Partial<Series> = {}): Series => ({
  id: 's', kind: 'expense', name: 'x', amountCents: 100, frequency: 'monthly', anchorDate: anchor, startDate: anchor, status: 'active', createdAt: '', ...extra,
})

describe('dates', () => {
  it('années bissextiles', () => {
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2026)).toBe(false)
    expect(isLeapYear(1900)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
  })
  it('mois de 28, 29, 30 et 31 jours', () => {
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 4)).toBe(30)
    expect(daysInMonth(2026, 1)).toBe(31)
  })
  it("ancre au 31 : pas de dérive après février", () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsClamped('2026-01-31', 2)).toBe('2026-03-31')
    expect(addMonthsClamped('2026-01-31', 3)).toBe('2026-04-30')
    expect(addMonthsClamped('2028-01-31', 1)).toBe('2028-02-29')
  })
  it('changement d’année', () => {
    expect(addMonthsClamped('2026-11-15', 2)).toBe('2027-01-15')
    expect(addMonthsClamped('2026-12-31', 2)).toBe('2027-02-28')
  })
})

describe('génération des dates', () => {
  it('mensuelle sur 14 mois à travers le changement d’année', () => {
    const d = occurrenceDates(monthly('2026-01-31'), '2026-01-01', '2027-02-28')
    expect(d).toHaveLength(14)
    expect(d[1]).toBe('2026-02-28')
    expect(d[2]).toBe('2026-03-31')
    expect(d[11]).toBe('2026-12-31')
    expect(d[12]).toBe('2027-01-31')
    expect(d[13]).toBe('2027-02-28')
  })
  it('annuelle au 29 février', () => {
    const s = monthly('2028-02-29', { frequency: 'yearly' })
    expect(nthDate(s, 1)).toBe('2029-02-28')
    expect(nthDate(s, 4)).toBe('2032-02-29')
  })
  it('hebdomadaire et personnalisée', () => {
    const w = monthly('2026-01-05', { frequency: 'weekly' })
    expect(occurrenceDates(w, '2026-01-01', '2026-01-31')).toEqual(['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26'])
    const c = monthly('2026-01-01', { frequency: 'custom', customInterval: 10, customUnit: 'days' })
    expect(occurrenceDates(c, '2026-01-01', '2026-01-31')).toEqual(['2026-01-01', '2026-01-11', '2026-01-21', '2026-01-31'])
    const c2 = monthly('2026-01-15', { frequency: 'custom', customInterval: 3, customUnit: 'months' })
    expect(occurrenceDates(c2, '2026-01-01', '2026-12-31')).toEqual(['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15'])
  })
  it('respecte la date de fin', () => {
    const d = occurrenceDates(monthly('2026-01-10', { endDate: '2026-03-10' }), '2026-01-01', '2026-12-31')
    expect(d).toEqual(['2026-01-10', '2026-02-10', '2026-03-10'])
  })
})

describe('récurrences dans l’état', () => {
  const wifi = (s = fresh()) => addOperation(s, { kind: 'expense', name: 'Wi-Fi', amountCents: 3000, date: '2026-01-05', frequency: 'monthly' }, TODAY)

  it('génère les échéances futures, toutes prévues (jamais réglées automatiquement)', () => {
    const s = wifi()
    const ops = opsOf(s, 'Wi-Fi')
    expect(ops.length).toBeGreaterThanOrEqual(18)
    expect(ops.every((o) => o.status === 'planned')).toBe(true)
    expect(new Set(ops.map((o) => o.id)).size).toBe(ops.length) // ids uniques
  })
  it('aucun doublon quand on relance la génération plusieurs fois', () => {
    let s = wifi()
    const n = s.operations.length
    for (let i = 0; i < 5; i++) s = ensureHorizon(s, TODAY)
    expect(s.operations.length).toBe(n)
    expect(new Set(s.operations.map((o) => o.occurrenceKey)).size).toBe(n)
  })
  it('application non ouverte pendant des mois : rattrapage en "prévu", jamais réglé', () => {
    const s0 = wifi()
    const later = ensureHorizon(s0, '2026-09-20')
    const past = opsOf(later, 'Wi-Fi').filter((o) => o.date < '2026-09-20')
    expect(past.length).toBe(9)
    expect(past.every((o) => o.status === 'planned')).toBe(true)
    expect(later.operations.length).toBeGreaterThan(s0.operations.length) // horizon repoussé
  })
  it('modifier UNE occurrence ne touche pas les autres', () => {
    let s = wifi()
    const mars = opsOf(s, 'Wi-Fi').find((o) => o.date === '2026-03-05')!
    s = updateOperation(s, mars.id, { amountCents: 4500 }, 'one', TODAY)
    const amounts = opsOf(s, 'Wi-Fi').map((o) => o.amountCents)
    expect(amounts.filter((a) => a === 4500)).toHaveLength(1)
    expect(amounts.filter((a) => a === 3000).length).toBe(amounts.length - 1)
    const again = ensureHorizon(s, TODAY)
    expect(again.operations.length).toBe(s.operations.length)
  })
  it('modifier les occurrences FUTURES : le passé et le réglé restent intacts', () => {
    let s = wifi()
    const jan = opsOf(s, 'Wi-Fi')[0]
    const fev = opsOf(s, 'Wi-Fi')[1]
    s = markDone(s, jan.id, {}, TODAY)
    s = updateOperation(s, fev.id, { amountCents: 3500 }, 'future', TODAY)
    const list = opsOf(s, 'Wi-Fi')
    expect(list[0].amountCents).toBe(3000)
    expect(list[0].status).toBe('done')
    expect(list.slice(1).every((o) => o.amountCents === 3500)).toBe(true)
    expect(new Set(list.map((o) => o.occurrenceKey)).size).toBe(list.length) // pas de doublon
    expect(list.filter((o) => o.date === '2026-02-05')).toHaveLength(1)
  })
  it('modification future depuis une occurrence réglée : commence à la suivante', () => {
    let s = wifi()
    const [jan, fev] = opsOf(s, 'Wi-Fi')
    s = markDone(s, jan.id, {}, TODAY)
    s = updateOperation(s, jan.id, { amountCents: 2500 }, 'future', TODAY)
    const list = opsOf(s, 'Wi-Fi')
    expect(list[0].amountCents).toBe(3000)
    expect(list[1].id === fev.id || list[1].amountCents === 2500).toBe(true)
    expect(list[1].amountCents).toBe(2500)
  })
  it('modification future avec changement de date conserve le jour d’ancrage correct', () => {
    let s = addOperation(fresh(), { kind: 'expense', name: 'Loyer', amountCents: 50000, date: '2026-01-31', frequency: 'monthly' }, TODAY)
    const fev = opsOf(s, 'Loyer')[1]
    expect(fev.date).toBe('2026-02-28')
    s = updateOperation(s, fev.id, { amountCents: 51000 }, 'future', TODAY)
    const mars = opsOf(s, 'Loyer')[2]
    expect(mars.date).toBe('2026-03-31') // l'ancre 31 n'a pas dérivé vers 28
    expect(mars.amountCents).toBe(51000)
  })
  it('suspension : plus de nouvelle occurrence, historique conservé ; reprise sans doublon', () => {
    let s = wifi()
    const jan = opsOf(s, 'Wi-Fi')[0]
    s = markDone(s, jan.id, {}, TODAY)
    const sid = jan.seriesId!
    s = suspendSeries(s, sid, TODAY)
    expect(opsOf(s, 'Wi-Fi').filter((o) => o.date >= TODAY)).toHaveLength(0)
    s = ensureHorizon(s, '2027-06-01')
    expect(opsOf(s, 'Wi-Fi').filter((o) => o.date >= TODAY)).toHaveLength(0)
    expect(opsOf(s, 'Wi-Fi').some((o) => o.status === 'done')).toBe(true)
    s = resumeSeries(s, sid, TODAY)
    const keys = s.operations.map((o) => o.occurrenceKey)
    expect(new Set(keys).size).toBe(keys.length)
    expect(opsOf(s, 'Wi-Fi').some((o) => o.date > TODAY)).toBe(true)
  })
  it('suppression d’une récurrence : l’historique réglé reste', () => {
    let s = wifi()
    const jan = opsOf(s, 'Wi-Fi')[0]
    s = markDone(s, jan.id, {}, TODAY)
    s = deleteSeries(s, jan.seriesId!, TODAY)
    const rest = opsOf(s, 'Wi-Fi')
    expect(rest.filter((o) => o.status === 'done')).toHaveLength(1)
    expect(rest.filter((o) => o.date >= TODAY)).toHaveLength(0)
    s = ensureHorizon(s, '2028-01-01')
    expect(opsOf(s, 'Wi-Fi').filter((o) => o.date >= TODAY)).toHaveLength(0)
  })
  it('supprimer une seule occurrence ne la régénère pas', () => {
    let s = wifi()
    const mars = opsOf(s, 'Wi-Fi').find((o) => o.date === '2026-03-05')!
    s = deleteOperation(s, mars.id, 'one', TODAY)
    s = ensureHorizon(s, '2027-12-01')
    expect(opsOf(s, 'Wi-Fi').filter((o) => o.date === '2026-03-05' && o.status !== 'cancelled')).toHaveLength(0)
  })
  it('supprimer "cette occurrence et les suivantes"', () => {
    let s = wifi()
    const mai = opsOf(s, 'Wi-Fi').find((o) => o.date === '2026-05-05')!
    s = deleteOperation(s, mai.id, 'future', TODAY)
    s = ensureHorizon(s, '2028-01-01')
    expect(opsOf(s, 'Wi-Fi').every((o) => o.date < '2026-05-05')).toBe(true)
  })
  it('validations', () => {
    expect(() => addOperation(fresh(), { kind: 'expense', name: '', amountCents: 100, date: '2026-01-01', frequency: 'once' }, TODAY)).toThrow()
    expect(() => addOperation(fresh(), { kind: 'expense', name: 'x', amountCents: 0, date: '2026-01-01', frequency: 'once' }, TODAY)).toThrow()
    expect(() => addOperation(fresh(), { kind: 'expense', name: 'x', amountCents: 1.5 as number, date: '2026-01-01', frequency: 'once' }, TODAY)).toThrow()
    expect(() => addOperation(fresh(), { kind: 'expense', name: 'x', amountCents: 100, date: '2026-02-30', frequency: 'once' }, TODAY)).toThrow()
    expect(() => addOperation(fresh(), { kind: 'expense', name: 'x', amountCents: 100, date: '2026-02-01', frequency: 'monthly', endDate: '2026-01-01' }, TODAY)).toThrow()
  })
})
