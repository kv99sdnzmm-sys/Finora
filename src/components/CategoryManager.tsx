import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { addCategory, deleteCategory, updateCategory } from '../domain/actions'
import { useFinora } from '../store/FinoraProvider'
import { Button, ConfirmDialog, Input, Modal } from './ui'

const COLORS = ['#19C995', '#F2C45E', '#38bdf8', '#a78bfa', '#fb7185', '#f97316', '#14b8a6', '#eab308', '#ec4899', '#94a3b8']

export function CategoryManager({ open, onClose, kind }: { open: boolean; onClose: () => void; kind: 'income' | 'expense' }) {
  const { state, act } = useFinora()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [editId, setEditId] = useState<string | null>(null)
  const [delId, setDelId] = useState<string | null>(null)
  const list = state.categories.filter((c) => c.kind === kind)
  const reset = () => { setName(''); setEditId(null) }
  const save = () => {
    const ok = editId ? act((s) => updateCategory(s, editId, { name, color }), 'Catégorie modifiée.') : act((s) => addCategory(s, { name, kind, color }), 'Catégorie créée.')
    if (ok) reset()
  }
  return (
    <Modal open={open} onClose={onClose} title={kind === 'expense' ? 'Catégories de dépenses' : 'Catégories de revenus'}>
      <div className="mb-4 space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-3">
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de la catégorie" maxLength={40} onKeyDown={(e) => e.key === 'Enter' && save()} />
          <Button variant="primary" onClick={save}>{editId ? 'OK' : <Plus className="h-4 w-4" />}</Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {COLORS.map((c) => <button key={c} aria-label={`Couleur ${c}`} onClick={() => setColor(c)} className={`h-6 w-6 rounded-full border-2 ${color === c ? 'border-white' : 'border-transparent'}`} style={{ background: c }} />)}
        </div>
        {editId && <button className="text-xs text-white/50 underline" onClick={reset}>Annuler la modification</button>}
      </div>
      <ul className="divide-y divide-white/5">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2">
            <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
            <span className="flex-1 text-sm">{c.name}</span>
            <button aria-label="Modifier" className="rounded p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={() => { setEditId(c.id); setName(c.name); setColor(c.color) }}><Pencil className="h-4 w-4" /></button>
            <button aria-label="Supprimer" className="rounded p-1.5 text-white/50 hover:bg-rose-500/20 hover:text-rose-300" onClick={() => setDelId(c.id)}><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={!!delId} onClose={() => setDelId(null)} danger confirmLabel="Supprimer" title="Supprimer la catégorie ?"
        message="Les opérations de cette catégorie ne sont pas supprimées : elles sont reclassées dans « Autres »."
        onConfirm={() => act((s) => deleteCategory(s, delId!), 'Catégorie supprimée.')} />
    </Modal>
  )
}
