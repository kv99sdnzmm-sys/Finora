import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { OperationDetail } from '../components/OperationDetail'
import { OperationForm, type FormRequest } from '../components/OperationForm'
import { QuickAdd } from '../components/QuickAdd'
import { SavingsMoveModal, type SavingsMoveRequest } from '../components/SavingsMoveModal'

interface UICtx {
  openOperation: (id: string, confirm?: boolean) => void
  openForm: (req: FormRequest) => void
  openQuickAdd: (date?: string) => void
  openSavingsMove: (req: SavingsMoveRequest) => void
}
const Ctx = createContext<UICtx | null>(null)
export const useUI = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useUI hors UIProvider')
  return c
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [detail, setDetail] = useState<{ id: string; confirm: boolean } | null>(null)
  const [form, setForm] = useState<FormRequest | null>(null)
  const [quick, setQuick] = useState<{ date?: string } | null>(null)
  const [move, setMove] = useState<SavingsMoveRequest | null>(null)
  const openOperation = useCallback((id: string, confirm = false) => setDetail({ id, confirm }), [])
  const openForm = useCallback((r: FormRequest) => setForm(r), [])
  const openQuickAdd = useCallback((date?: string) => setQuick({ date }), [])
  const openSavingsMove = useCallback((r: SavingsMoveRequest) => setMove(r), [])
  const value = useMemo(() => ({ openOperation, openForm, openQuickAdd, openSavingsMove }), [openOperation, openForm, openQuickAdd, openSavingsMove])
  return (
    <Ctx.Provider value={value}>
      {children}
      <OperationDetail id={detail?.id ?? null} startConfirm={detail?.confirm} onClose={() => setDetail(null)} />
      <OperationForm req={form} onClose={() => setForm(null)} />
      <QuickAdd req={quick} onClose={() => setQuick(null)} />
      <SavingsMoveModal req={move} onClose={() => setMove(null)} />
    </Ctx.Provider>
  )
}
