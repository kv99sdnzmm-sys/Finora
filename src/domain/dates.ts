/**
 * Utilitaires de dates SANS fuseau horaire.
 * Toutes les dates métier sont des chaînes ISO "YYYY-MM-DD" ; le calcul passe par l'UTC
 * pour éviter tout décalage dû à l'heure d'été ou au fuseau de l'appareil.
 */

export type ISODate = string // YYYY-MM-DD
export type MonthKey = string // YYYY-MM

const pad = (n: number, l = 2) => String(n).padStart(l, '0')

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

export function daysInMonth(y: number, m: number): number {
  // m : 1..12
  if (m === 2) return isLeapYear(y) ? 29 : 28
  return [4, 6, 9, 11].includes(m) ? 30 : 31
}

export function isValidISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

export function parseISO(s: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = s.split('-').map(Number)
  return { y, m, d }
}

export function toISO(y: number, m: number, d: number): ISODate {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function addDays(s: ISODate, n: number): ISODate {
  const { y, m, d } = parseISO(s)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

export function diffDays(a: ISODate, b: ISODate): number {
  const A = parseISO(a)
  const B = parseISO(b)
  return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 86400000)
}

/**
 * Ajoute n mois à l'ancre en conservant le jour d'ancrage (borné au dernier jour du mois).
 * Calculé depuis l'ancre (et non de proche en proche) pour ne jamais "dériver" :
 * ancre 31 janvier → 28/29 février → 31 mars → 30 avril…
 */
export function addMonthsClamped(anchor: ISODate, n: number): ISODate {
  const { y, m, d } = parseISO(anchor)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return toISO(ny, nm, Math.min(d, daysInMonth(ny, nm)))
}

export function monthKey(s: ISODate): MonthKey {
  return s.slice(0, 7)
}

export function monthStart(k: MonthKey): ISODate {
  return `${k}-01`
}

export function monthEnd(k: MonthKey): ISODate {
  const [y, m] = k.split('-').map(Number)
  return toISO(y, m, daysInMonth(y, m))
}

export function addMonthsToKey(k: MonthKey, n: number): MonthKey {
  const [y, m] = k.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${pad(Math.floor(total / 12), 4)}-${pad((total % 12) + 1)}`
}

export function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = []
  let k = from
  let guard = 0
  while (k <= to && guard++ < 1200) {
    out.push(k)
    k = addMonthsToKey(k, 1)
  }
  return out
}

export function startOfWeek(s: ISODate): ISODate {
  // Semaine commençant le lundi
  const { y, m, d } = parseISO(s)
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return addDays(s, -dow)
}

export function cmp(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function inRange(s: ISODate, from: ISODate, to: ISODate): boolean {
  return s >= from && s <= to
}

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export const DAYS_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']

/** 2026-03-05 → 05/03/2026 */
export function formatDateFR(s: ISODate | undefined | null): string {
  if (!s) return '—'
  const { y, m, d } = parseISO(s)
  return `${pad(d)}/${pad(m)}/${y}`
}

/** 2026-03 → "mars 2026" */
export function formatMonthFR(k: MonthKey): string {
  const [y, m] = k.split('-').map(Number)
  return `${MONTHS_FR[m - 1]} ${y}`
}

export function formatMonthShort(k: MonthKey): string {
  const [y, m] = k.split('-').map(Number)
  return `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`
}

export function formatDayLongFR(s: ISODate): string {
  const { y, m, d } = parseISO(s)
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  const names = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
  return `${names[dow]} ${d} ${MONTHS_FR[m - 1]} ${y}`
}
