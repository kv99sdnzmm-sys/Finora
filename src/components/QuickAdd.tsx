import { ArrowDownLeft, ArrowUpRight, HeartHandshake, PiggyBank } from 'lucide-react'
import { useUI } from '../store/UIProvider'
import { useFinora } from '../store/FinoraProvider'
import { Modal } from './ui'

export function QuickAdd({ req, onClose }: { req: { date?: string } | null; onClose: () => void }) {
  const ui = useUI()
  const { state } = useFinora()
  if (!req) return null
  const fam = state.settings.family.exists && state.settings.family.enabled
  const items = [
    { label: 'Revenu', hint: 'Salaire, prime, remboursement…', icon: ArrowDownLeft, color: '#19C995', run: () => ui.openForm({ kind: 'income', date: req.date }) },
    { label: 'Dépense', hint: 'Facture, abonnement, achat…', icon: ArrowUpRight, color: '#fb7185', run: () => ui.openForm({ kind: 'expense', date: req.date }) },
    { label: "Versement d'épargne", hint: 'Mettre de côté pour un objectif', icon: PiggyBank, color: '#38bdf8', run: () => ui.openSavingsMove({ mode: 'deposit', date: req.date }) },
    ...(fam ? [{ label: 'Aide familiale', hint: 'Versement exceptionnel', icon: HeartHandshake, color: '#a78bfa', run: () => ui.openForm({ kind: 'family', date: req.date }) }] : []),
  ]
  return (
    <Modal open onClose={onClose} title={req.date ? 'Ajouter à cette date' : 'Ajouter une opération'}>
      <div className="grid gap-2.5">
        {items.map((i) => (
          <button key={i.label} onClick={() => { onClose(); i.run() }} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5 text-left transition hover:bg-white/10">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${i.color}22`, color: i.color }}><i.icon className="h-5 w-5" /></span>
            <span><span className="block text-sm font-semibold">{i.label}</span><span className="block text-xs text-white/50">{i.hint}</span></span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
