// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'

const mem = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
const L = await import('../src/lib/lock')

beforeEach(() => mem.clear())

describe('verrouillage par PIN', () => {
  it('inactif par défaut ; actif après définition du code', async () => {
    expect(L.isLockEnabled()).toBe(false)
    await L.setPin('1234')
    expect(L.isLockEnabled()).toBe(true)
  })
  it('le PIN n’est jamais stocké en clair', async () => {
    await L.setPin('482915')
    const raw = mem.get('finora.lock.v1')!
    expect(raw).not.toContain('482915')
    expect(L.getLockConfig()!.length).toBe(6)
  })
  it('bon code accepté, mauvais code refusé', async () => {
    await L.setPin('1234')
    expect((await L.verifyPin('1234')).ok).toBe(true)
    const r = await L.verifyPin('4321')
    expect(r.ok).toBe(false)
    expect((r as any).triesLeft).toBe(4)
  })
  it('refuse les codes invalides', async () => {
    await expect(L.setPin('12')).rejects.toThrow()
    await expect(L.setPin('abcd')).rejects.toThrow()
    await expect(L.setPin('1234567')).rejects.toThrow()
    expect(L.isLockEnabled()).toBe(false)
  })
  it('blocage temporaire après 5 erreurs, même avec le bon code, puis déblocage', async () => {
    await L.setPin('1234')
    const t0 = 1_000_000
    for (let i = 0; i < 5; i++) await L.verifyPin('0000', t0)
    const blocked = await L.verifyPin('1234', t0 + 1000)
    expect(blocked.ok).toBe(false)
    expect((blocked as any).waitSec).toBeGreaterThan(0)
    const after = await L.verifyPin('1234', t0 + 31_000)
    expect(after.ok).toBe(true)
    expect(L.getLockConfig()!.fails).toBe(0)
  })
  it('le délai augmente à chaque nouvelle série d’erreurs', async () => {
    await L.setPin('1234')
    const t = 5_000_000
    for (let i = 0; i < 5; i++) await L.verifyPin('0000', t)
    const w1 = L.remainingWaitSec(t)
    await L.verifyPin('0000', t + 40_000)
    const w2 = L.remainingWaitSec(t + 40_000)
    expect(w2).toBeGreaterThan(w1)
  })
  it('changer le code conserve le réglage de reverrouillage ; supprimer le verrou le désactive', async () => {
    await L.setPin('1234', { autoLockSec: 300 })
    await L.setPin('5678')
    expect(L.getLockConfig()!.autoLockSec).toBe(300)
    expect((await L.verifyPin('1234')).ok).toBe(false)
    expect((await L.verifyPin('5678')).ok).toBe(true)
    L.clearLock()
    expect(L.isLockEnabled()).toBe(false)
  })
})
