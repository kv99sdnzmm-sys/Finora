/**
 * Verrouillage de l'application par code PIN (4 à 6 chiffres).
 *
 * - Le PIN n'est JAMAIS stocké : seulement un hachage PBKDF2-SHA256 (150 000 itérations) avec sel aléatoire.
 * - Anti-devinette : après 5 erreurs, délai d'attente croissant (30 s, 1 min, 2 min… 1 h max).
 * - Biométrie (empreinte / Face ID) : confort optionnel, via l'authentificateur de l'appareil (WebAuthn).
 *
 * Limite à connaître : c'est un VERROU D'ÉCRAN. Il empêche d'ouvrir Finora, mais ne chiffre pas les données
 * stockées dans le navigateur (quelqu'un maîtrisant les outils développeur du navigateur pourrait les lire).
 * Pour une protection forte, verrouillez aussi votre téléphone / ordinateur.
 */
const KEY = 'finora.lock.v1'
const ITER = 150_000
export const MAX_FREE_TRIES = 5

export interface LockConfig {
  v: 1
  salt: string
  hash: string
  iter: number
  length: number
  /** Délai avant reverrouillage quand l'application passe en arrière-plan (secondes ; 0 = immédiat). */
  autoLockSec: number
  bioId?: string
  fails: number
  until: number
}

const enc = new TextEncoder()
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))

function read(): LockConfig | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const c = JSON.parse(raw)
    return c && c.v === 1 && typeof c.hash === 'string' && typeof c.salt === 'string' ? (c as LockConfig) : null
  } catch { return null }
}
function write(c: LockConfig | null) {
  try { c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY) } catch { /* stockage indisponible */ }
}

export const getLockConfig = (): LockConfig | null => read()
export const isLockEnabled = (): boolean => read() !== null
export const lockSupported = (): boolean => typeof crypto !== 'undefined' && !!crypto.subtle && typeof localStorage !== 'undefined'
export const isValidPin = (p: string): boolean => /^\d{4,6}$/.test(p)

async function derive(pin: string, salt: Uint8Array, iter: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, key, 256)
  return new Uint8Array(bits)
}
function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]
  return d === 0
}

export async function setPin(pin: string, opts: { autoLockSec?: number } = {}): Promise<void> {
  if (!lockSupported()) throw new Error("Le verrouillage nécessite une connexion sécurisée (https) et n'est pas disponible ici.")
  if (!isValidPin(pin)) throw new Error('Le code doit comporter entre 4 et 6 chiffres.')
  const prev = read()
  const salt = rand(16)
  const hash = await derive(pin, salt, ITER)
  write({ v: 1, salt: b64(salt), hash: b64(hash), iter: ITER, length: pin.length, autoLockSec: opts.autoLockSec ?? prev?.autoLockSec ?? 60, bioId: prev?.bioId, fails: 0, until: 0 })
}

export function remainingWaitSec(now = Date.now()): number {
  const c = read()
  return c && c.until > now ? Math.ceil((c.until - now) / 1000) : 0
}

export type VerifyResult = { ok: true } | { ok: false; waitSec: number; triesLeft: number }

export async function verifyPin(pin: string, now = Date.now()): Promise<VerifyResult> {
  const c = read()
  if (!c) return { ok: true }
  const wait = remainingWaitSec(now)
  if (wait > 0) return { ok: false, waitSec: wait, triesLeft: 0 }
  const good = isValidPin(pin) && equal(await derive(pin, unb64(c.salt), c.iter), unb64(c.hash))
  if (good) { write({ ...c, fails: 0, until: 0 }); return { ok: true } }
  const fails = c.fails + 1
  const over = fails - MAX_FREE_TRIES
  const until = over >= 0 ? now + Math.min(30 * 2 ** over, 3600) * 1000 : 0
  write({ ...c, fails, until })
  return { ok: false, waitSec: until ? Math.ceil((until - now) / 1000) : 0, triesLeft: Math.max(0, MAX_FREE_TRIES - fails) }
}

export function setAutoLock(sec: number) { const c = read(); if (c) write({ ...c, autoLockSec: sec }) }

/** Retire le verrouillage (l'appelant doit avoir vérifié le PIN, ou confirmé l'effacement des données). */
export function clearLock() { write(null) }

/* ----------------------------- Biométrie (confort) ----------------------------- */

export async function biometricAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.()) === true
  } catch { return false }
}

export async function enrollBiometric(): Promise<void> {
  const c = read()
  if (!c) throw new Error("Activez d'abord le code PIN.")
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: rand(32) as BufferSource,
      rp: { name: 'Finora' },
      user: { id: rand(16) as BufferSource, name: 'finora', displayName: 'Finora' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error("L'enregistrement biométrique a été annulé.")
  write({ ...c, bioId: b64(new Uint8Array(cred.rawId)) })
}

export function disableBiometric() { const c = read(); if (c) write({ ...c, bioId: undefined }) }

/** Déverrouillage par l'appareil. Retourne true si l'utilisateur s'est authentifié (empreinte / visage / code appareil). */
export async function biometricUnlock(): Promise<boolean> {
  const c = read()
  if (!c?.bioId) return false
  try {
    const r = await navigator.credentials.get({
      publicKey: { challenge: rand(32) as BufferSource, allowCredentials: [{ type: 'public-key', id: unb64(c.bioId) as BufferSource }], userVerification: 'required', timeout: 60000 },
    })
    return !!r
  } catch { return false }
}
