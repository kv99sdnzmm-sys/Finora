import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMonthShort } from '../domain/dates'
import { formatEuros } from '../domain/money'
import type { CategorySlice, MonthPoint } from '../domain/calc'

const C = { green: '#19C995', gold: '#F2C45E', red: '#fb7185', blue: '#38bdf8', grid: 'rgba(255,255,255,.08)', text: 'rgba(255,255,255,.55)' }
const eur = (v: number) => formatEuros(v * 100)
const tick = { fill: C.text, fontSize: 11 }

function Tip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-white/10 bg-night-700/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1 font-semibold">{label}</div>
      {payload.map((p: any) => <div key={p.dataKey + p.name} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} />{p.name} : <b className="tabular-nums">{eur(p.value)}</b></div>)}
    </div>
  )
}

const wrap = (h: number, children: React.ReactNode) => <div style={{ height: h }} className="w-full">{<ResponsiveContainer width="100%" height="100%">{children as any}</ResponsiveContainer>}</div>
const rows = (pts: MonthPoint[]) => pts.map((p) => ({ ...p, label: formatMonthShort(p.month), income: p.income / 100, expense: p.expense / 100, plannedIncome: p.plannedIncome / 100, plannedExpense: p.plannedExpense / 100, balance: p.balance / 100, savings: p.savings / 100 }))

export function NoData() { return <div className="flex h-full items-center justify-center text-sm text-white/40">Pas encore de données sur cette période.</div> }

export function IncomeVsExpense({ points, h = 260 }: { points: MonthPoint[]; h?: number }) {
  const d = rows(points)
  return wrap(h, <BarChart data={d} margin={{ left: -10, right: 4, top: 8 }}>
    <CartesianGrid stroke={C.grid} vertical={false} /><XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} /><YAxis tick={tick} axisLine={false} tickLine={false} width={50} />
    <Tooltip content={<Tip />} cursor={{ fill: 'rgba(255,255,255,.04)' }} /><Legend wrapperStyle={{ fontSize: 12 }} />
    <Bar dataKey="income" name="Revenus encaissés" fill={C.green} radius={[6, 6, 0, 0]} />
    <Bar dataKey="expense" name="Dépenses réglées" fill={C.red} radius={[6, 6, 0, 0]} />
  </BarChart>)
}

export function MonthCompare({ points, h = 260 }: { points: MonthPoint[]; h?: number }) {
  const d = rows(points)
  return wrap(h, <BarChart data={d} margin={{ left: -10, right: 4, top: 8 }}>
    <CartesianGrid stroke={C.grid} vertical={false} /><XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} /><YAxis tick={tick} axisLine={false} tickLine={false} width={50} />
    <Tooltip content={<Tip />} cursor={{ fill: 'rgba(255,255,255,.04)' }} /><Legend wrapperStyle={{ fontSize: 12 }} />
    <Bar dataKey="income" name="Revenus" fill={C.green} radius={[4, 4, 0, 0]} /><Bar dataKey="plannedIncome" name="Revenus prévus" fill={C.green} fillOpacity={0.35} radius={[4, 4, 0, 0]} />
    <Bar dataKey="expense" name="Dépenses" fill={C.red} radius={[4, 4, 0, 0]} /><Bar dataKey="plannedExpense" name="Dépenses prévues" fill={C.red} fillOpacity={0.35} radius={[4, 4, 0, 0]} />
  </BarChart>)
}

export function LineArea({ points, dataKey, name, color, h = 260 }: { points: MonthPoint[]; dataKey: 'balance' | 'savings'; name: string; color: string; h?: number }) {
  const d = rows(points)
  const id = `g-${dataKey}`
  return wrap(h, <AreaChart data={d} margin={{ left: -10, right: 4, top: 8 }}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.45} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient></defs>
    <CartesianGrid stroke={C.grid} vertical={false} /><XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} /><YAxis tick={tick} axisLine={false} tickLine={false} width={50} />
    <Tooltip content={<Tip />} /><Area type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2.5} fill={`url(#${id})`} dot={{ r: 3, fill: color }} />
  </AreaChart>)
}

export function CategoryPie({ slices, h = 260 }: { slices: CategorySlice[]; h?: number }) {
  if (!slices.length) return <div style={{ height: h }}><NoData /></div>
  const total = slices.reduce((a, s) => a + s.cents, 0)
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <div className="w-full shrink-0 sm:w-[190px]" style={{ height: h }}>
        <ResponsiveContainer width="100%" height="100%"><PieChart>
          <Pie data={slices.map((s) => ({ name: s.name, value: s.cents / 100 }))} dataKey="value" innerRadius="58%" outerRadius="90%" paddingAngle={2} stroke="none">
            {slices.map((s) => <Cell key={s.categoryId} fill={s.color} />)}
          </Pie><Tooltip content={<Tip />} /></PieChart></ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-sm">
        {slices.slice(0, 8).map((s) => (
          <li key={s.categoryId} className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} /><span className="min-w-0 flex-1 truncate">{s.name}</span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-white/60">{Math.round((s.cents / total) * 100)} %</span><span className="shrink-0 whitespace-nowrap text-right font-semibold tabular-nums">{formatEuros(s.cents)}</span></li>
        ))}
      </ul>
    </div>
  )
}

export function BudgetSplit({ parts, h = 220 }: { parts: { name: string; cents: number; color: string }[]; h?: number }) {
  const pos = parts.filter((p) => p.cents > 0)
  if (!pos.length) return <div style={{ height: h }}><NoData /></div>
  const total = pos.reduce((a, s) => a + s.cents, 0)
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <div className="w-full shrink-0 sm:w-[190px]" style={{ height: h }}>
        <ResponsiveContainer width="100%" height="100%"><PieChart>
          <Pie data={pos.map((s) => ({ name: s.name, value: s.cents / 100 }))} dataKey="value" innerRadius="58%" outerRadius="90%" paddingAngle={2} stroke="none">{pos.map((s) => <Cell key={s.name} fill={s.color} />)}</Pie>
          <Tooltip content={<Tip />} /></PieChart></ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-sm">
        {pos.map((s) => <li key={s.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /><span className="flex-1">{s.name}</span><span className="shrink-0 whitespace-nowrap tabular-nums text-white/60">{Math.round((s.cents / total) * 100)} %</span><span className="shrink-0 whitespace-nowrap text-right font-semibold tabular-nums">{formatEuros(s.cents)}</span></li>)}
      </ul>
    </div>
  )
}
export const CHART_COLORS = C
