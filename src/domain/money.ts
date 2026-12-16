/**
 * Montants : toujours des ENTIERS en centimes (jamais de flottants stockés).
 */
export type Cents = number

export function isCents(n: unknown): n is Cents {
  return typeof n === 'number' && Number.isSafeInteger(n)
}

/**
 * Convertit une saisie utilisateur ("12,50", "1 200.5", "12,5 €") en centimes.
 * Retourne null si la saisie est invalide. Pas de passage par parseFloat pour les centimes :
 * on découpe la partie entière / décimale.
 */
export function parseEuros(input: string): Cents | null {
  if (typeof input !== 'string') return null
  const s = input.replace(/[€\s  ]/g, '').replace(',', '.')
  if (!/^-?\d*\.?\d*$/.test(s) || s === '' || s === '-' || s === '.') return null
  const neg = s.startsWith('-')
  const [intPart, decPartRaw = ''] = s.replace('-', '').split('.')
  if (decPartRaw.length > 2) return null
  const dec = (decPartRaw + '00').slice(0, 2)
  const cents = Number(intPart || '0') * 100 + Number(dec)
  if (!Number.isSafeInteger(cents)) return null
  return neg ? -cents : cents
}

const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

export function formatEuros(c: Cents): string {
  return fmt.format(c / 100)
}

/** Centimes → valeur éditable "12,50" */
export function centsToInput(c: Cents): string {
  const neg = c < 0
  const a = Math.abs(c)
  const s = `${Math.floor(a / 100)},${String(a % 100).padStart(2, '0')}`
  return neg ? `-${s}` : s
}

/** Répartit un montant proportionnellement sans perdre de centime (utile pour les arrondis). */
export function sum(values: Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0)
}
