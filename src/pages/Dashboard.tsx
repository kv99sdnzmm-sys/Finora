import { ArrowRight, CalendarClock, Lock, PiggyBank, Plus, Sparkles, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useMemo } from 'react'
import { BudgetSplit, CategoryPie, CHART_COLORS, IncomeVsExpense, LineArea, MonthCompare, NoData } from '../components/Charts'
import { OperationRow } from '../components/OperationRow'
import { usePeriod } from '../components/PeriodPicker'
import { Badge, Button, Card, Empty, Money, Notice, PageHeader, ProgressBar, SectionTitle } from '../components/ui'
import { availability, envelopeBalance, expenseByCategory, fixedMonthlyCharges, forecast, monthlyPoints, periodStats, pleasureStatus, realBalance, savingsHeld } from '../domain/calc'
import { monthEnd, monthKey } from '../domain/dates'
import { sortDesc } from '../lib/select'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'

function Kpi({ label, cents, icon: Icon, tone, hint, big }: { label: string; cents: number; icon: any; tone?: 'green' | 'gold' | 'red'; hint?: string; big?: boolean }) {
  const col = tone === 'gold' ? '#F2C45E' : tone === 'red' ? '#fb7185' : '#19C995'
  return (
    <Card className="animate-fadeUp">
      <div className="flex items-start justify-between gap-2"><span className="text-xs font-medium text-white/55">{label}</span><span className="rounded-lg p-1.5" style={{ background: `${col}22`, color: col }}><Icon className="h-4 w-4" /></span></div>
      <Money cents={cents} className={`mt-2 block font-extrabold ${big ? 'text-3xl' : 'text-xl'} ${cents < 0 ? 'text-rose-300' : ''}`} />
      {hint && <div className="mt-1 text-[11px] text-white/40">{hint}</div>}
    </Card>
  )
}

export default function Dashboard({ go }: { go: (p: string) => void }) {
  const { state, today } = useFinora()
  const ui = useUI()
  const { period, ui: picker } = usePeriod(today)
  const mk = monthKey(today)
  const mStart = `${mk}-01`, mEnd = monthEnd(mk)

  const d = useMemo(() => {
    const av = availability(state, today)
    const month = periodStats(state, mStart, mEnd)
    const fc = forecast(state, today, mEnd)
    const pl = pleasureStatus(state, mk)
    const pts = monthlyPoints(state, period.fromMonth, period.toMonth, today)
    return { av, month, fc, pl, pts, cats: expenseByCategory(state, period.from, period.to), fixed: fixedMonthlyCharges(state), saved: savingsHeld(state), real: realBalance(state, today) }
  }, [state, today, period.from, period.to, period.fromMonth, period.toMonth, mStart, mEnd, mk])

  const recent = useMemo(() => sortDesc(state.operations.filter((o) => o.status === 'done')).slice(0, 5), [state.operations])
  const upcoming = useMemo(() => state.operations.filter((o) => o.status === 'planned' && o.date <= monthEnd(mk) && (o.kind !== 'family' || (state.settings.family.enabled))).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5), [state.operations, state.settings.family.enabled, mk])
  const budgetSplit = [
    { name: 'À régler', cents: d.av.toPay, color: CHART_COLORS.red },
    ...d.av.reservations.map((r, i) => ({ name: r.label, cents: r.cents, color: [CHART_COLORS.gold, CHART_COLORS.blue, '#a78bfa', '#14b8a6', '#f97316'][i % 5] })),
    { name: 'Argent libre', cents: Math.max(0, d.av.free), color: CHART_COLORS.green },
  ]
  const empty = state.operations.length === 0 && state.goals.length === 0
  const envReserved = state.envelopes.reduce((a, e) => a + (e.kind === 'normal' ? Math.max(0, envelopeBalance(state, e.id)) : 0), 0)
  void envReserved

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle="Vue d'ensemble calculée automatiquement à partir de vos saisies." actions={<Button variant="primary" onClick={() => ui.openQuickAdd()}><Plus className="h-4 w-4" />Ajouter</Button>} />
      {empty && <Empty icon={<Wallet className="h-10 w-10" />} title="Bienvenue dans Finora" text="Ajoutez votre premier revenu ou votre première dépense pour voir apparaître vos indicateurs." action={<div className="flex gap-2"><Button variant="primary" onClick={() => go('revenus')}>Ajouter un revenu</Button><Button onClick={() => go('depenses')}>Ajouter une dépense</Button></div>} />}
      {!empty && <>
        {d.pl.level === 'warning' || d.pl.level === 'critical' || d.pl.level === 'exceeded' ? <PleasureAlert level={d.pl.level} ratio={d.pl.ratio} go={go} /> : null}
        {d.av.free < 0 && <Notice tone="warn" className="mb-4">Votre argent libre est négatif : vos dépenses à régler et vos réservations dépassent votre solde réel.</Notice>}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-2"><Kpi big label="Solde réel actuel" cents={d.real} icon={Wallet} hint="Solde initial + revenus encaissés − dépenses réglées" /></div>
          <div className="col-span-2 lg:col-span-2"><Kpi big label="Argent disponible (libre)" cents={d.av.free} icon={Sparkles} tone="gold" hint={`Jusqu'au ${mEnd.split('-').reverse().join('/')} · solde − à régler − réservé`} /></div>
          <Kpi label="Revenus du mois" cents={d.month.income} icon={TrendingUp} hint="Encaissés" />
          <Kpi label="Dépenses du mois" cents={d.month.expense} icon={TrendingDown} tone="red" hint="Réglées" />
          <Kpi label="Charges fixes mensuelles" cents={d.fixed} icon={CalendarClock} tone="gold" hint="Récurrences actives" />
          <Kpi label="Épargne totale réelle" cents={d.saved} icon={PiggyBank} hint="Versements − retraits" />
          <Kpi label="Argent réservé" cents={d.av.reserved} icon={Lock} tone="gold" hint="Épargne, enveloppes, aide" />
          <Kpi label="Budget plaisir restant" cents={d.pl.limit > 0 ? d.pl.remaining : 0} icon={Sparkles} hint={d.pl.limit > 0 ? `Plafond ${(d.pl.limit / 100).toLocaleString('fr-FR')} €` : 'Plafond non défini'} />
          <Kpi label="Revenus prévisionnels" cents={d.fc.plannedIncome} icon={TrendingUp} hint="Prévus, non encaissés" />
          <Kpi label="Dépenses prévisionnelles" cents={d.fc.plannedExpense} icon={TrendingDown} tone="red" hint="Prévues, non réglées" />
        </div>

        <Card className="mt-4">
          <SectionTitle>Détail de l'argent disponible</SectionTitle>
          <dl className="space-y-1.5 text-sm">
            <Line l="Solde réel" c={d.av.realBalance} />
            <Line l="− Dépenses restant à régler (jusqu'à fin de mois)" c={-d.av.toPay} />
            {d.av.reservations.map((r) => <Line key={r.id} l={`− ${r.label}`} sub={r.origin} c={-r.cents} />)}
            <div className="mt-2 border-t border-white/10 pt-2"><Line l="= Argent libre" c={d.av.free} strong /></div>
          </dl>
          <p className="mt-3 text-[11px] text-white/40">Les dépenses déjà réglées et les versements d'épargne déjà effectués ne sont jamais déduits deux fois. Un revenu prévu n'augmente jamais votre solde réel.</p>
        </Card>

        <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Analyses</h2>{picker}</div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><SectionTitle>Revenus contre dépenses</SectionTitle>{d.pts.length ? <IncomeVsExpense points={d.pts} /> : <NoData />}</Card>
          <Card><SectionTitle>Évolution du solde</SectionTitle><LineArea points={d.pts} dataKey="balance" name="Solde" color={CHART_COLORS.green} /><p className="mt-1 text-[11px] text-white/40">Mois à venir : solde prévisionnel.</p></Card>
          <Card><SectionTitle>Évolution de l'épargne</SectionTitle><LineArea points={d.pts} dataKey="savings" name="Épargne" color={CHART_COLORS.gold} /></Card>
          <Card><SectionTitle>Répartition des dépenses · {period.label}</SectionTitle><CategoryPie slices={d.cats} /></Card>
          <Card><SectionTitle>Répartition du budget (jusqu'à fin de mois)</SectionTitle><BudgetSplit parts={budgetSplit} /></Card>
          <Card><SectionTitle>Comparaison des mois</SectionTitle><MonthCompare points={d.pts} /><p className="mt-1 text-[11px] text-white/40">Teintes claires : prévu, non confirmé.</p></Card>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card><SectionTitle right={<button className="text-xs text-emerald-fin" onClick={() => go('historique')}>Tout voir <ArrowRight className="inline h-3 w-3" /></button>}>Activité récente</SectionTitle>
            {recent.length ? recent.map((o) => <OperationRow key={o.id} op={o} />) : <p className="py-6 text-center text-sm text-white/40">Aucune opération confirmée pour l'instant.</p>}</Card>
          <Card><SectionTitle right={<button className="text-xs text-emerald-fin" onClick={() => go('calendrier')}>Calendrier <ArrowRight className="inline h-3 w-3" /></button>}>À venir ce mois-ci</SectionTitle>
            {upcoming.length ? upcoming.map((o) => <OperationRow key={o.id} op={o} />) : <p className="py-6 text-center text-sm text-white/40">Rien d'à venir d'ici la fin du mois.</p>}</Card>
        </div>
      </>}
    </>
  )
}

function Line({ l, c, sub, strong }: { l: string; c: number; sub?: string; strong?: boolean }) {
  return <div className={`flex items-baseline justify-between gap-3 ${strong ? 'text-base font-extrabold' : ''}`}><dt className="min-w-0"><span>{l}</span>{sub && <span className="block text-[11px] text-white/40">{sub}</span>}</dt><dd><Money cents={c} className={c < 0 && !strong ? 'text-white/70' : ''} tone={strong} /></dd></div>
}

export function PleasureAlert({ level, ratio, go }: { level: string; ratio: number; go?: (p: string) => void }) {
  const tone = level === 'exceeded' ? 'danger' : level === 'critical' ? 'danger' : 'warn'
  const msg = level === 'exceeded' ? `Budget plaisir atteint ou dépassé (${Math.round(ratio * 100)} %).` : level === 'critical' ? `Attention : 90 % du budget plaisir est utilisé (${Math.round(ratio * 100)} %).` : `Vous avez utilisé 75 % de votre budget plaisir (${Math.round(ratio * 100)} %).`
  return <Notice tone={tone} className="mb-4">{msg}{go && <button className="ml-2 underline" onClick={() => go('budget-plaisir')}>Voir</button>}</Notice>
}
void Badge; void ProgressBar
