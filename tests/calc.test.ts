import { describe, expect, it } from 'vitest'
import * as A from '../src/domain/actions'
import { availability, balanceAt, envelopeBalance, familyMonth, familyTotals, fixedMonthlyCharges, forecast, goalStats, monthlyPoints, pleasureStatus, realBalance, savingsHeld, periodStats, expenseByCategory } from '../src/domain/calc'
import { parseEuros, formatEuros, centsToInput } from '../src/domain/money'
import { fresh, opsOf, TODAY } from './helpers'

const income = (s: any, name: string, cents: number, date: string, done = false, freq: any = 'once') =>
  A.addOperation(s, { kind: 'income', name, amountCents: cents, date, frequency: freq, done }, TODAY)
const expense = (s: any, name: string, cents: number, date: string, done = false, extra: any = {}) =>
  A.addOperation(s, { kind: 'expense', name, amountCents: cents, date, frequency: 'once', done, ...extra }, TODAY)

describe('montants', () => {
  it('conversion saisie ↔ centimes sans flottant', () => {
    expect(parseEuros('12,50')).toBe(1250)
    expect(parseEuros('1 200.5 €')).toBe(120050)
    expect(parseEuros('0,07')).toBe(7)
    expect(parseEuros('19,99')).toBe(1999)
    expect(parseEuros('abc')).toBeNull()
    expect(parseEuros('1,234')).toBeNull()
    expect(parseEuros('')).toBeNull()
    expect(centsToInput(1250)).toBe('12,50')
    expect(formatEuros(123456)).toContain('1')
  })
  it('0,1 + 0,2 reste exact', () => {
    expect(parseEuros('0,1')! + parseEuros('0,2')!).toBe(30)
  })
})

describe('solde réel', () => {
  it('revenu prévu : le solde ne bouge pas ; encaissé : il augmente une fois', () => {
    let s = income(fresh({ opening: 10000 }), 'Salaire', 200000, '2026-01-28')
    expect(realBalance(s, TODAY)).toBe(10000)
    s = A.markDone(s, s.operations[0].id, {}, TODAY)
    expect(realBalance(s, TODAY)).toBe(210000)
    s = A.markDone(s, s.operations[0].id, {}, TODAY) // idempotent
    expect(realBalance(s, TODAY)).toBe(210000)
  })
  it('dépense prévue : pas de baisse ; réglée : baisse une fois ; annulation du règlement', () => {
    let s = expense(fresh({ opening: 50000 }), 'Internet', 3000, '2026-01-05')
    expect(realBalance(s, TODAY)).toBe(50000)
    s = A.markDone(s, s.operations[0].id, {}, TODAY)
    expect(realBalance(s, TODAY)).toBe(47000)
    s = A.markPlanned(s, s.operations[0].id)
    expect(realBalance(s, TODAY)).toBe(50000)
  })
  it('montant réel différent du prévu', () => {
    let s = expense(fresh({ opening: 10000 }), 'EDF', 6000, '2026-01-10')
    s = A.markDone(s, s.operations[0].id, { amountCents: 6420 }, TODAY)
    expect(realBalance(s, TODAY)).toBe(10000 - 6420)
    expect(s.operations[0].plannedCents).toBe(6000)
  })
  it('plusieurs opérations successives', () => {
    let s = fresh({ opening: 100000 })
    s = income(s, 'Salaire', 200000, '2026-01-02', true)
    s = expense(s, 'Loyer', 70000, '2026-01-03', true)
    s = expense(s, 'Courses', 8550, '2026-01-04', true)
    s = expense(s, 'Resto', 4000, '2026-01-20')
    s = income(s, 'Prime', 30000, '2026-01-30')
    expect(realBalance(s, TODAY)).toBe(100000 + 200000 - 70000 - 8550)
    const f = forecast(s, TODAY, '2026-01-31')
    expect(f.plannedIncome).toBe(30000)
    expect(f.plannedExpense).toBe(4000)
    expect(f.forecastBalance).toBe(100000 + 200000 - 70000 - 8550 + 30000 - 4000)
  })
  it('opérations antérieures à la date de départ ignorées', () => {
    let s = fresh({ opening: 1000, start: '2026-01-10' })
    s = expense(s, 'Ancien', 500, '2026-01-02', true)
    expect(realBalance(s, TODAY)).toBe(1000)
  })
})

describe('report du solde', () => {
  const build = () => {
    let s = fresh({ opening: 100000 })
    s = income(s, 'Salaire janvier', 200000, '2026-01-05', true)
    s = expense(s, 'Dépense janvier', 50000, '2026-01-10', true)
    s = income(s, 'Salaire février', 200000, '2026-02-05', true)
    return s
  }
  it('auto : le solde est reporté sans créer de revenu', () => {
    const s = build()
    expect(balanceAt(s, '2026-01-31')).toBe(250000)
    expect(balanceAt(s, '2026-02-28')).toBe(450000)
    expect(periodStats(s, '2026-02-01', '2026-02-28').income).toBe(200000) // pas de revenu de report
  })
  it('fixed : repart d’un solde défini chaque mois', () => {
    const s = A.setCarryMode(build(), 'fixed', 30000)
    expect(balanceAt(s, '2026-01-31')).toBe(250000)
    expect(balanceAt(s, '2026-02-28')).toBe(230000)
  })
  it('manual : montant choisi pour un mois, sinon report automatique', () => {
    let s = A.setCarryMode(build(), 'manual')
    expect(balanceAt(s, '2026-02-28')).toBe(450000)
    s = A.setManualStart(s, '2026-02', 100000)
    expect(balanceAt(s, '2026-02-28')).toBe(300000)
    expect(balanceAt(s, '2026-03-31')).toBe(450000) // mars : report auto depuis l’historique, aucun double comptage
  })
  it('changement d’année', () => {
    let s = fresh({ opening: 0, start: '2026-12-01' })
    s = income(s, 'Salaire', 100000, '2026-12-28', true)
    s = expense(s, 'Janvier', 20000, '2027-01-03', true)
    expect(balanceAt(s, '2026-12-31')).toBe(100000)
    expect(balanceAt(s, '2027-01-31')).toBe(80000)
  })
})

describe('argent libre', () => {
  it('formule : solde − à régler − réservations, sans double comptage', () => {
    let s = fresh({ opening: 100000 })
    s = expense(s, 'Loyer', 40000, '2026-01-20') // à régler
    s = expense(s, 'Déjà réglé', 10000, '2026-01-05', true) // déjà déduit du solde
    const a = availability(s, TODAY, '2026-01-31')
    expect(a.realBalance).toBe(90000)
    expect(a.toPay).toBe(40000)
    expect(a.free).toBe(50000)
  })
  it('épargne : réservée une seule fois, versement confirmé ne diminue pas le solde', () => {
    let s = fresh({ opening: 100000 })
    s = A.addGoal(s, { name: 'Vacances', targetCents: 100000, monthlyPlannedCents: 0 }, TODAY)
    const g = s.goals[0]
    s = A.depositSavings(s, g.id, 20000, '2026-01-10')
    expect(realBalance(s, TODAY)).toBe(100000)
    expect(savingsHeld(s)).toBe(20000)
    expect(availability(s, TODAY).free).toBe(80000)
  })
  it('contribution prévue ≠ épargne réelle, mais elle est réservée ; confirmée → comptée une fois', () => {
    let s = fresh({ opening: 100000 })
    s = A.addGoal(s, { name: 'Projet', targetCents: 500000, monthlyPlannedCents: 10000, contributionDay: 20 }, TODAY)
    expect(savingsHeld(s)).toBe(0)
    const planned = opsOf(s, 'Épargne — Projet')[0]
    expect(planned.date).toBe('2026-01-20')
    expect(availability(s, TODAY, '2026-01-31').free).toBe(90000) // réservée via "prévue"
    s = A.markDone(s, planned.id, {}, TODAY)
    expect(savingsHeld(s)).toBe(10000)
    expect(availability(s, TODAY, '2026-01-31').free).toBe(90000) // toujours une seule déduction
    expect(realBalance(s, TODAY)).toBe(100000)
  })
  it('revenu prévu jamais compté comme argent libre', () => {
    const s = income(fresh({ opening: 1000 }), 'Prime', 99999, '2026-01-20')
    expect(availability(s, TODAY).free).toBe(1000)
  })
  it('enveloppe + dépense liée : pas de double déduction', () => {
    let s = fresh({ opening: 100000 })
    s = A.allocateToEnvelope(s, 'env_factures', 30000, TODAY)
    s = expense(s, 'Électricité', 12000, '2026-01-25', false, { envelopeId: 'env_factures' })
    const a = availability(s, TODAY, '2026-01-31')
    // déduit : 12 000 (à régler) + 18 000 (reste de l'enveloppe) = 30 000
    expect(a.free).toBe(100000 - 30000)
    s = A.markDone(s, s.operations[0].id, {}, TODAY)
    expect(envelopeBalance(s, 'env_factures')).toBe(18000)
    expect(realBalance(s, TODAY)).toBe(88000)
    expect(availability(s, TODAY, '2026-01-31').free).toBe(88000 - 18000)
  })
})

describe('enveloppes', () => {
  it('transfert : ni revenu ni dépense, solde réel inchangé', () => {
    let s = fresh({ opening: 100000 })
    s = A.allocateToEnvelope(s, 'env_courses', 20000, TODAY)
    s = A.transferBetweenEnvelopes(s, 'env_courses', 'env_loisirs', 5000, TODAY)
    expect(envelopeBalance(s, 'env_courses')).toBe(15000)
    expect(envelopeBalance(s, 'env_loisirs')).toBe(5000)
    expect(realBalance(s, TODAY)).toBe(100000)
    const st = periodStats(s, '2026-01-01', '2026-01-31')
    expect(st.income).toBe(0)
    expect(st.expense).toBe(0)
    expect(s.operations).toHaveLength(0)
  })
  it('refuse un transfert supérieur au solde de l’enveloppe, ou vers la même enveloppe', () => {
    const s = A.allocateToEnvelope(fresh(), 'env_courses', 1000, TODAY)
    expect(() => A.transferBetweenEnvelopes(s, 'env_courses', 'env_loisirs', 2000, TODAY)).toThrow()
    expect(() => A.transferBetweenEnvelopes(s, 'env_courses', 'env_courses', 100, TODAY)).toThrow()
    expect(() => A.allocateToEnvelope(s, 'env_courses', 0, TODAY)).toThrow()
  })
  it('suppression d’une enveloppe : aucun faux revenu/dépense', () => {
    let s = A.allocateToEnvelope(fresh({ opening: 5000 }), 'env_courses', 1000, TODAY)
    s = A.deleteEnvelope(s, 'env_courses')
    expect(realBalance(s, TODAY)).toBe(5000)
    expect(s.envelopeMovements).toHaveLength(0)
  })
  it('créer et renommer', () => {
    let s = A.addEnvelope(fresh(), { name: 'Voyage' })
    expect(() => A.addEnvelope(s, { name: 'voyage' })).toThrow()
    const id = s.envelopes.find((e) => e.name === 'Voyage')!.id
    s = A.updateEnvelope(s, id, { name: 'Grand voyage', budgetCents: 50000 })
    expect(s.envelopes.find((e) => e.id === id)!.budgetCents).toBe(50000)
  })
})

describe('objectifs d’épargne', () => {
  it('statistiques : progression, reste, rythme et date estimée', () => {
    let s = A.addGoal(fresh({ opening: 500000 }), { name: 'Voiture', targetCents: 120000, deadline: '2026-06-30', monthlyPlannedCents: 20000 }, TODAY)
    const g = s.goals[0]
    s = A.depositSavings(s, g.id, 30000, '2026-01-10')
    const st = goalStats(s, g, TODAY)
    expect(st.saved).toBe(30000)
    expect(st.remaining).toBe(90000)
    expect(st.progress).toBeCloseTo(0.25)
    expect(st.neededMonthly).toBe(15000) // 6 mois (janv → juin)
    expect(st.etaDate).toBe('2026-06-30') // 90 000 / 20 000 → 5 versements (févr. → juin)
  })
  it('retrait : décrémente, refuse un retrait trop élevé', () => {
    let s = A.addGoal(fresh(), { name: 'Urgence', targetCents: 100000, monthlyPlannedCents: 0 }, TODAY)
    const g = s.goals[0]
    s = A.depositSavings(s, g.id, 10000, TODAY)
    s = A.withdrawSavings(s, g.id, 4000, TODAY)
    expect(savingsHeld(s)).toBe(6000)
    expect(() => A.withdrawSavings(s, g.id, 7000, TODAY)).toThrow()
  })
  it('objectif atteint', () => {
    let s = A.addGoal(fresh(), { name: 'Petit', targetCents: 1000, monthlyPlannedCents: 0 }, TODAY)
    s = A.depositSavings(s, s.goals[0].id, 1500, TODAY)
    expect(goalStats(s, s.goals[0], TODAY).achieved).toBe(true)
    expect(goalStats(s, s.goals[0], TODAY).progress).toBe(1)
  })
  it('modifier la contribution recrée la série sans doublon ; supprimer l’objectif libère l’argent', () => {
    let s = A.addGoal(fresh({ opening: 100000 }), { name: 'X', targetCents: 100000, monthlyPlannedCents: 5000 }, TODAY)
    const id = s.goals[0].id
    s = A.updateGoal(s, id, { name: 'X', targetCents: 100000, monthlyPlannedCents: 8000 }, TODAY)
    const planned = s.operations.filter((o) => o.goalId === id && o.status === 'planned')
    expect(new Set(planned.map((o) => o.date)).size).toBe(planned.length)
    expect(planned.every((o) => o.amountCents === 8000)).toBe(true)
    s = A.depositSavings(s, id, 2000, TODAY)
    s = A.deleteGoal(s, id)
    expect(savingsHeld(s)).toBe(0)
    expect(s.operations).toHaveLength(0)
  })
})

describe('budget plaisir', () => {
  it('seuils 75 / 90 / 100 %', () => {
    let s = A.setPleasure(fresh({ opening: 100000 }), 10000)
    const lvl = () => pleasureStatus(s, '2026-01').level
    expect(lvl()).toBe('ok')
    s = expense(s, 'Ciné', 7500, '2026-01-05', true, { categoryId: 'cat_loisirs' })
    expect(lvl()).toBe('warning')
    s = expense(s, 'Jeu', 1500, '2026-01-06', true, { categoryId: 'cat_loisirs' })
    expect(lvl()).toBe('critical')
    s = expense(s, 'Bar', 1000, '2026-01-07', true, { categoryId: 'cat_loisirs' })
    expect(lvl()).toBe('exceeded')
    expect(pleasureStatus(s, '2026-01').remaining).toBe(0)
    s = expense(s, 'Encore', 500, '2026-01-08', true, { categoryId: 'cat_loisirs' })
    expect(pleasureStatus(s, '2026-01').remaining).toBe(-500)
  })
  it('seules les dépenses réglées du mois comptent ; plafond 0 = aucune alerte', () => {
    let s = A.setPleasure(fresh(), 10000)
    s = expense(s, 'Prévu', 9000, '2026-01-20', false, { categoryId: 'cat_loisirs' })
    s = expense(s, 'Mois passé', 9000, '2025-12-20', true, { categoryId: 'cat_loisirs' })
    expect(pleasureStatus(s, '2026-01').spent).toBe(0)
    expect(pleasureStatus(A.setPleasure(s, 0), '2026-01').level).toBe('none')
    expect(() => A.setPleasure(s, -1)).toThrow()
  })
})

describe('aide familiale', () => {
  const cfg = { monthlyBudgetCents: 20000, plannedAmountCents: 20000, frequency: 'monthly' as const, plannedDay: 10 }
  it('prévue : réservée mais ne diminue pas le solde ; versée : diminue une fois', () => {
    let s = A.setupFamily(fresh({ opening: 100000 }), cfg, TODAY)
    const jan = familyMonth(s, '2026-01')
    expect(jan.planned).toBe(0) // démarre le prochain 10 → 10 janv. est passé : première échéance en février
    const fev = opsOf(s, s.settings.family.label)[0]
    expect(fev.date).toBe('2026-02-10')
    expect(realBalance(s, TODAY)).toBe(100000)
    expect(availability(s, TODAY, '2026-02-28').free).toBe(80000)
    s = A.markDone(s, fev.id, { amountCents: 15000, doneDate: '2026-02-10' }, '2026-02-10')
    expect(balanceAt(s, '2026-02-28')).toBe(85000)
    const m = familyMonth(s, '2026-02')
    expect(m.planned).toBe(20000)
    expect(m.paid).toBe(15000)
    expect(m.remaining).toBe(5000)
  })
  it('versement exceptionnel et totaux', () => {
    let s = A.setupFamily(fresh({ opening: 100000 }), cfg, TODAY)
    s = A.addFamilyPayment(s, 5000, '2026-01-12', true)
    s = A.addFamilyPayment(s, 20000, '2026-01-13', false)
    const t = familyTotals(s, 2026, TODAY)
    expect(t.year).toBe(25000)
    expect(t.all).toBe(25000)
    expect(realBalance(s, TODAY)).toBe(75000)
  })
  it('désactivation : historique conservé, plus de réservation ni de génération', () => {
    let s = A.setupFamily(fresh({ opening: 100000 }), cfg, TODAY)
    s = A.addFamilyPayment(s, 5000, '2026-01-12', true)
    s = A.disableFamily(s, TODAY)
    expect(s.operations.filter((o) => o.kind === 'family' && o.status === 'done')).toHaveLength(1)
    expect(availability(s, TODAY, '2027-06-30').reservations.find((r) => r.id === 'family')).toBeUndefined()
    s = A.ensureHorizon(s, '2028-01-01')
    expect(s.operations.filter((o) => o.kind === 'family' && o.status === 'planned')).toHaveLength(0)
    s = A.enableFamily(s, TODAY)
    expect(s.operations.filter((o) => o.kind === 'family' && o.status === 'planned').length).toBeGreaterThan(0)
    const keys = s.operations.map((o) => o.occurrenceKey).filter(Boolean)
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('masquer / réafficher / supprimer', () => {
    let s = A.setupFamily(fresh(), cfg, TODAY)
    s = A.setFamilyHidden(s, true)
    expect(s.settings.family.hidden).toBe(true)
    s = A.deleteFamilyModule(s)
    expect(s.settings.family.exists).toBe(false)
    expect(s.operations.filter((o) => o.kind === 'family')).toHaveLength(0)
  })
})

describe('agrégats et graphiques', () => {
  it('charges fixes mensuelles : équivalent mensuel des récurrences actives', () => {
    let s = fresh()
    s = A.addOperation(s, { kind: 'expense', name: 'Wi-Fi', amountCents: 3000, date: '2026-01-05', frequency: 'monthly' }, TODAY)
    s = A.addOperation(s, { kind: 'expense', name: 'Assurance', amountCents: 12000, date: '2026-03-01', frequency: 'yearly' }, TODAY)
    expect(fixedMonthlyCharges(s)).toBe(3000 + 1000)
  })
  it('points mensuels et répartition par catégorie', () => {
    let s = fresh({ opening: 0 })
    s = income(s, 'Salaire', 200000, '2026-01-02', true)
    s = expense(s, 'Courses', 5000, '2026-01-03', true, { categoryId: 'cat_courses' })
    s = expense(s, 'Courses 2', 2500, '2026-02-03', true, { categoryId: 'cat_courses' })
    const pts = monthlyPoints(s, '2026-01', '2026-03', TODAY)
    expect(pts.map((p) => p.expense)).toEqual([5000, 2500, 0])
    expect(pts[0].balance).toBe(195000) // mois courant : solde réel à la date du jour (15 janv.)
    expect(pts[1].balance).toBe(195000 - 2500 + 0) // mois futur : prévisionnel (opération de février déjà réglée dans l'état)
    const cats = expenseByCategory(s, '2026-01-01', '2026-02-28')
    expect(cats[0]).toMatchObject({ categoryId: 'cat_courses', cents: 7500 })
  })
  it('catégories : suppression → reclassement en "Autres"', () => {
    let s = expense(fresh(), 'Truc', 100, '2026-01-02', true, { categoryId: 'cat_sport' })
    s = A.deleteCategory(s, 'cat_sport')
    expect(s.operations[0].categoryId).toBe('cat_autres')
    s = A.addCategory(s, { name: 'Animaux', kind: 'expense', color: '#fff' })
    expect(() => A.addCategory(s, { name: 'animaux', kind: 'expense', color: '#fff' })).toThrow()
    expect(() => A.deleteCategory(s, 'cat_autres')).toThrow()
  })
})
