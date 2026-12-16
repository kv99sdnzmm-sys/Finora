import { emptyState } from '../src/domain/defaults'
import { ensureHorizon } from '../src/domain/actions'
import type { FinoraState } from '../src/domain/types'

export const TODAY = '2026-01-15'

export function fresh(opts: { opening?: number; start?: string } = {}): FinoraState {
  const s = emptyState(opts.start ?? '2026-01-01')
  s.settings.startDate = opts.start ?? '2026-01-01'
  s.settings.openingBalanceCents = opts.opening ?? 0
  s.settings.onboardingDone = true
  return s
}

export const opsOf = (s: FinoraState, name: string) => s.operations.filter((o) => o.name === name).sort((a, b) => a.date.localeCompare(b.date))
export { ensureHorizon }
