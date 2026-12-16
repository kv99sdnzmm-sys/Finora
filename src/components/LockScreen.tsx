import { Delete, Fingerprint, Lock } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createSnapshot } from '../data/backup'
import { biometricUnlock, clearLock, getLockConfig, remainingWaitSec, verifyPin } from '../lib/lock'
import { emptyState } from '../domain/defaults'
import { useFinora } from '../store/FinoraProvider'
import { Logo } from './Logo'
import { Button, Input, Modal, Notice } from './ui'

/** Écran affiché avant toute donnée financière tant que le code n'a pas été saisi. */
export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { db, overwrite, toast } = useFinora()
  const cfg = getLockConfig()
  const len = cfg?.length ?? 4
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(remainingWaitSec())
  const [forgot, setForgot] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const tried = useRef(false)

  useEffect(() => {
    if (wait <= 0) return
    const i = setInterval(() => { const w = remainingWaitSec(); setWait(w); if (w <= 0) setError('') }, 500)
    return () => clearInterval(i)
  }, [wait])

  const bio = useCallback(async () => { if (await biometricUnlock()) onUnlock() }, [onUnlock])
  useEffect(() => { if (cfg?.bioId && !tried.current && wait <= 0) { tried.current = true; bio() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(async (value: string) => {
    setBusy(true)
    const r = await verifyPin(value)
    setBusy(false)
    if (r.ok) { onUnlock(); return }
    setPin(''); setShake(true); setTimeout(() => setShake(false), 450)
    setWait(r.waitSec)
    setError(r.waitSec > 0 ? 'Trop d’essais. Patientez avant de réessayer.' : `Code incorrect. ${r.triesLeft} essai${r.triesLeft > 1 ? 's' : ''} avant un blocage temporaire.`)
  }, [onUnlock])

  const press = useCallback((d: string) => {
    if (busy || wait > 0) return
    setError('')
    setPin((p) => {
      if (p.length >= len) return p
      const n = p + d
      if (n.length === len) setTimeout(() => submit(n), 120)
      return n
    })
  }, [busy, wait, len, submit])
  const back = useCallback(() => setPin((p) => p.slice(0, -1)), [])

  useEffect(() => {
    if (forgot) return
    const k = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') back() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [press, back, forgot])

  const doReset = async () => {
    try {
      await db.snapshots.clear() // les sauvegardes locales ne doivent pas permettre de contourner le verrou
      await overwrite({ ...emptyState(), settings: { ...emptyState().settings, onboardingDone: false } })
      clearLock()
      toast('success', 'Données effacées. Vous pouvez réimporter votre sauvegarde JSON depuis les Paramètres.')
      onUnlock()
    } catch { toast('error', "L'effacement a échoué.") }
  }
  void createSnapshot

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-y-auto bg-night px-6 py-8 pt-safe pb-safe" role="dialog" aria-modal="true" aria-label="Application verrouillée"
      style={{ background: 'radial-gradient(600px 420px at 50% 20%, rgba(25,201,149,.14), transparent 70%), #071329' }}>
      <Logo size={72} />
      <div className="mt-3 flex items-center gap-2 text-xl font-extrabold"><Lock className="h-5 w-5 text-gold-fin" />Finora verrouillé</div>
      <p className="mt-1 text-sm text-white/55">Saisissez votre code pour continuer</p>

      <div className={`mt-6 flex gap-3 ${shake ? 'lock-shake' : ''}`} aria-label={`${pin.length} chiffres saisis sur ${len}`}>
        {Array.from({ length: len }, (_, i) => <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 transition ${i < pin.length ? 'border-emerald-fin bg-emerald-fin scale-110' : 'border-white/30'}`} />)}
      </div>
      <div className="mt-3 min-h-[2.5rem] max-w-xs text-center text-sm" role="alert">
        {wait > 0 ? <span className="text-gold-fin">Réessayez dans {wait >= 60 ? `${Math.floor(wait / 60)} min ${wait % 60} s` : `${wait} s`}</span> : error && <span className="text-rose-300">{error}</span>}
      </div>

      <div className="mt-2 grid w-64 grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <Key key={d} onClick={() => press(d)} disabled={wait > 0}>{d}</Key>)}
        {cfg?.bioId ? <Key onClick={bio} label="Déverrouiller avec la biométrie"><Fingerprint className="h-6 w-6 text-emerald-fin" /></Key> : <span />}
        <Key onClick={() => press('0')} disabled={wait > 0}>0</Key>
        <Key onClick={back} label="Effacer"><Delete className="h-6 w-6 text-white/70" /></Key>
      </div>

      <button className="mt-8 text-xs text-white/45 underline" onClick={() => { setConfirmText(''); setForgot(true) }}>Code oublié ?</button>

      <Modal open={forgot} onClose={() => setForgot(false)} title="Code oublié" footer={<><Button onClick={() => setForgot(false)}>Retour</Button><Button variant="danger" disabled={confirmText.trim().toUpperCase() !== 'EFFACER'} onClick={doReset}>Effacer et recommencer</Button></>}>
        <div className="space-y-3 text-sm text-white/70">
          <Notice tone="warn">Il n'existe aucun moyen de récupérer le code : vos données ne sont envoyées nulle part, personne ne peut le réinitialiser pour vous.</Notice>
          <p>Si vous avez un fichier de sauvegarde JSON exporté, vous pourrez le réimporter après avoir effacé les données de cet appareil.</p>
          <p>Pour confirmer l'effacement de <b>toutes les données de cet appareil</b>, tapez <b>EFFACER</b> :</p>
          <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="EFFACER" />
        </div>
      </Modal>
    </div>
  )
}

function Key({ children, onClick, disabled, label }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
      className="flex h-16 w-16 items-center justify-center justify-self-center rounded-full border border-white/10 bg-white/5 text-2xl font-semibold tabular-nums transition active:scale-90 active:bg-emerald-fin/20 disabled:opacity-40">
      {children}
    </button>
  )
}
