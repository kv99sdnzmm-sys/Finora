import { Fingerprint, Lock, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { biometricAvailable, clearLock, disableBiometric, enrollBiometric, getLockConfig, isValidPin, lockSupported, setAutoLock, setPin, verifyPin } from '../lib/lock'
import { useFinora } from '../store/FinoraProvider'
import { Badge, Button, Field, Input, Modal, Notice, SectionTitle, Select } from './ui'

type Mode = 'set' | 'change' | 'remove' | null

export function SecurityCard({ onLockNow, onChanged }: { onLockNow: () => void; onChanged?: () => void }) {
  const { toast } = useFinora()
  const [cfg, setCfg] = useState(getLockConfig())
  const [mode, setMode] = useState<Mode>(null)
  const [bioOk, setBioOk] = useState(false)
  const refresh = () => { setCfg(getLockConfig()); onChanged?.() }
  useEffect(() => { biometricAvailable().then(setBioOk) }, [])

  const toggleBio = async () => {
    try {
      if (cfg?.bioId) { disableBiometric(); toast('success', 'Déverrouillage biométrique désactivé.') }
      else { await enrollBiometric(); toast('success', 'Déverrouillage biométrique activé. Le code PIN reste toujours disponible.') }
    } catch (e: any) { toast('error', e?.message ?? "Impossible d'activer la biométrie sur cet appareil.") }
    refresh()
  }

  if (!lockSupported()) return <><SectionTitle>Verrouillage</SectionTitle><Notice tone="warn">Le verrouillage nécessite une connexion sécurisée (https) et n'est pas disponible dans ce contexte.</Notice></>

  return (
    <>
      <SectionTitle right={cfg ? <Badge tone="green">Activé</Badge> : <Badge>Désactivé</Badge>}>Verrouillage de l'application</SectionTitle>
      {!cfg ? (
        <div className="space-y-3">
          <p className="text-sm text-white/65">Demandez un code à chaque ouverture de Finora, et quand l'application reste en arrière-plan.</p>
          <Button variant="primary" onClick={() => setMode('set')}><Lock className="h-4 w-4" />Activer le code PIN</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={onLockNow}><Lock className="h-4 w-4" />Verrouiller maintenant</Button>
            <Button onClick={() => setMode('change')}>Changer le code</Button>
            <Button variant="danger" onClick={() => setMode('remove')}>Désactiver</Button>
          </div>
          <Field label="Reverrouiller automatiquement">
            <Select value={cfg.autoLockSec} onChange={(e) => { setAutoLock(Number(e.target.value)); refresh(); toast('success', 'Réglage enregistré.') }}>
              <option value={0}>Dès que je quitte l'application</option><option value={60}>Après 1 minute</option><option value={300}>Après 5 minutes</option><option value={900}>Après 15 minutes</option>
            </Select>
          </Field>
          {bioOk && <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 p-3"><div className="flex items-center gap-2 text-sm"><Fingerprint className="h-5 w-5 text-emerald-fin" />Empreinte / Face ID / code de l'appareil</div><Button size="sm" onClick={toggleBio}>{cfg.bioId ? 'Désactiver' : 'Activer'}</Button></div>}
        </div>
      )}
      <Notice tone="info" className="mt-3"><ShieldAlert className="mr-1 inline h-4 w-4" />Ce verrou bloque l'accès à l'application mais <b>ne chiffre pas</b> les données stockées dans le navigateur. Verrouillez aussi votre appareil. En cas d'oubli du code, il est impossible de le récupérer : gardez une sauvegarde JSON.</Notice>
      <PinDialog mode={mode} onClose={() => setMode(null)} onDone={(msg) => { toast('success', msg); refresh() }} />
    </>
  )
}

function PinDialog({ mode, onClose, onDone }: { mode: Mode; onClose: () => void; onDone: (msg: string) => void }) {
  const [cur, setCur] = useState(''); const [a, setA] = useState(''); const [b, setB] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [seen, setSeen] = useState<Mode>(null)
  if (mode !== seen) { setSeen(mode); setCur(''); setA(''); setB(''); setErr('') }
  if (!mode) return null
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6)
  const needCur = mode !== 'set'; const needNew = mode !== 'remove'
  const submit = async () => {
    setErr('')
    if (needCur) { const r = await verifyPin(cur); if (!r.ok) { setErr(r.waitSec ? `Trop d'essais, patientez ${r.waitSec} s.` : 'Le code actuel est incorrect.'); return } }
    if (needNew) {
      if (!isValidPin(a)) { setErr('Le nouveau code doit comporter 4 à 6 chiffres.'); return }
      if (a !== b) { setErr('Les deux codes ne correspondent pas.'); return }
      if (/^(\d)\1+$/.test(a) || '0123456789'.includes(a) || '9876543210'.includes(a)) { setErr('Ce code est trop simple (ex. 1234, 0000). Choisissez-en un autre.'); return }
    }
    setBusy(true)
    try {
      if (mode === 'remove') { clearLock(); onDone('Verrouillage désactivé.') }
      else { await setPin(a); onDone(mode === 'set' ? 'Code activé. Il sera demandé à la prochaine ouverture.' : 'Code modifié.') }
      onClose()
    } catch (e: any) { setErr(e?.message ?? 'Une erreur est survenue.') } finally { setBusy(false) }
  }
  const field = (label: string, v: string, set: (x: string) => void, auto?: boolean) => (
    <Field label={label}><Input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={v} autoFocus={auto} onChange={(e) => set(digits(e.target.value))} placeholder="••••" /></Field>
  )
  return (
    <Modal open onClose={onClose} title={mode === 'set' ? 'Créer un code PIN' : mode === 'change' ? 'Changer le code' : 'Désactiver le verrouillage'} footer={<><Button onClick={onClose}>Annuler</Button><Button variant={mode === 'remove' ? 'danger' : 'primary'} loading={busy} onClick={submit}>{mode === 'remove' ? 'Désactiver' : 'Enregistrer'}</Button></>}>
      <div className="space-y-3.5">
        {needCur && field('Code actuel', cur, setCur, true)}
        {needNew && <>{field(needCur ? 'Nouveau code (4 à 6 chiffres)' : 'Code (4 à 6 chiffres)', a, setA, !needCur)}{field('Confirmer le code', b, setB)}</>}
        {mode === 'remove' && <p className="text-sm text-white/65">Finora s'ouvrira de nouveau sans code.</p>}
        {err && <Notice tone="danger">{err}</Notice>}
      </div>
    </Modal>
  )
}
