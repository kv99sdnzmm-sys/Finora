import { Download, FileJson, FileSpreadsheet, History as HistoryIcon, Share2, ShieldCheck, Smartphone, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { applyImport, backupToJSON, listSnapshots, operationsToCSV, restoreSnapshot, validateBackup, type ImportReport } from '../data/backup'
import { setCarryMode, setFamilyHidden, setManualStart, updateSettings } from '../domain/actions'
import { addMonthsToKey, formatDateFR, formatMonthFR, monthKey } from '../domain/dates'
import { loadDemo, removeDemo } from '../domain/demo'
import { emptyState } from '../domain/defaults'
import { centsToInput, formatEuros, type Cents } from '../domain/money'
import type { CarryMode } from '../domain/types'
import { Badge, Button, Card, ConfirmDialog, Field, Input, Modal, MoneyInput, Notice, PageHeader, SectionTitle, Select } from '../components/ui'
import { downloadText } from '../lib/download'
import { canInstall, isStandalone, promptInstall, subscribePWA } from '../lib/pwa'
import { monthOpening } from '../domain/calc'
import { useFinora } from '../store/FinoraProvider'
import { SecurityCard } from '../components/SecurityCard'

export default function SettingsPage({ onLockNow = () => {} }: { onLockNow?: () => void }) {
  const { state, today, act, db, adopt, overwrite, toast } = useFinora()
  const s = state.settings
  const fileRef = useRef<HTMLInputElement>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [snaps, setSnaps] = useState<{ id: string; createdAt: string; reason: string }[]>([])
  const [restoreId, setRestoreId] = useState<string | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetText, setResetText] = useState('')
  const [demoOff, setDemoOff] = useState(false)
  const [, force] = useState(0)
  const [open, setOpen] = useState<Cents | null>(s.openingBalanceCents); const [start, setStart] = useState(s.startDate)
  const [fixed, setFixed] = useState<Cents | null>(s.fixedStartCents)
  const mk = monthKey(today)
  const [manMonth, setManMonth] = useState(addMonthsToKey(mk, 1)); const [manVal, setManVal] = useState<Cents | null>(null)

  useEffect(() => subscribePWA(() => force((x) => x + 1)), [])
  const refreshSnaps = () => listSnapshots(db).then((l) => setSnaps(l.map(({ id, createdAt, reason }) => ({ id, createdAt, reason })))).catch(() => setSnaps([]))
  useEffect(() => { refreshSnaps() }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  const exportJson = () => { downloadText(`finora-sauvegarde-${today}.json`, backupToJSON(state)); act((st) => updateSettings(st, { lastBackupAt: new Date().toISOString() }), 'Sauvegarde exportée. Conservez ce fichier en lieu sûr : il contient vos données financières.') }
  const exportCsv = () => { downloadText(`finora-operations-${today}.csv`, operationsToCSV(state), 'text/csv;charset=utf-8'); toast('success', 'Opérations exportées en CSV.') }
  const pick = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 25 * 1024 * 1024) { setReport({ ok: false, errors: ['Fichier trop volumineux (25 Mo max).'], warnings: [] }); return }
    setReport(validateBackup(await f.text()))
    if (fileRef.current) fileRef.current.value = ''
  }
  const confirmImport = async () => {
    if (!report) return
    try { adopt(await applyImport(db, report)); toast('success', "Import terminé. Une sauvegarde de vos anciennes données a été conservée (restaurable ci-dessous)."); setReport(null); refreshSnaps() }
    catch (e: any) { toast('error', e?.message ?? "L'import a échoué. Vos données n'ont pas été modifiées.") }
  }
  const doRestore = async () => { try { adopt(await restoreSnapshot(db, restoreId!)); toast('success', 'Sauvegarde restaurée.'); refreshSnaps() } catch (e: any) { toast('error', e?.message ?? 'Restauration impossible.') } }
  const doReset = async () => { try { const { createSnapshot } = await import('../data/backup'); await createSnapshot(db, state, 'Avant effacement complet'); await overwrite({ ...emptyState(today), settings: { ...emptyState(today).settings, onboardingDone: false } }); toast('success', 'Toutes les données ont été effacées.') } catch { toast('error', "L'effacement a échoué.") } }

  return (
    <>
      <PageHeader title="Paramètres" subtitle="Solde, sauvegardes, modules et installation." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Point de départ</SectionTitle>
          <div className="grid grid-cols-2 gap-3"><Field label="Solde initial"><MoneyInput value={open} onChange={setOpen} /></Field><Field label="Date de départ"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field></div>
          <Button className="mt-3" variant="primary" onClick={() => act((st) => updateSettings(st, { openingBalanceCents: open ?? 0, startDate: start }), 'Point de départ enregistré.')}>Enregistrer</Button>
          <p className="mt-2 text-[11px] text-white/40">Les opérations antérieures à la date de départ ne comptent pas dans le solde réel.</p>
        </Card>

        <Card>
          <SectionTitle>Report du solde au changement de mois</SectionTitle>
          <Select value={s.carryMode} onChange={(e) => act((st) => setCarryMode(st, e.target.value as CarryMode, fixed ?? 0))} aria-label="Mode de report">
            <option value="auto">Reporter automatiquement le solde réel</option><option value="fixed">Repartir d'un solde défini chaque mois</option><option value="manual">Choisir manuellement le montant de départ</option></Select>
          {s.carryMode === 'fixed' && <div className="mt-3 flex items-end gap-2"><div className="flex-1"><Field label="Solde de départ de chaque mois"><MoneyInput value={fixed} onChange={setFixed} /></Field></div><Button onClick={() => act((st) => setCarryMode(st, 'fixed', fixed ?? 0), 'Solde de départ enregistré.')}>OK</Button></div>}
          {s.carryMode === 'manual' && <div className="mt-3 space-y-2"><div className="flex flex-wrap items-end gap-2"><Field label="Mois"><Input type="month" value={manMonth} onChange={(e) => setManMonth(e.target.value)} /></Field><div className="w-36"><Field label="Montant de départ"><MoneyInput value={manVal} onChange={setManVal} /></Field></div><Button onClick={() => { if (manVal !== null && act((st) => setManualStart(st, manMonth, manVal), 'Montant de départ enregistré.')) setManVal(null) }}>Définir</Button></div>
            {Object.entries(s.manualStarts).sort().map(([m, v]) => <div key={m} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5 text-sm"><span className="capitalize">{formatMonthFR(m)}</span><span className="flex items-center gap-2 tabular-nums">{formatEuros(v)}<button aria-label="Retirer" className="text-white/40 hover:text-rose-300" onClick={() => act((st) => setManualStart(st, m, null), 'Retiré : report automatique pour ce mois.')}><Trash2 className="h-3.5 w-3.5" /></button></span></div>)}
            <p className="text-[11px] text-white/40">Sans montant défini, le mois reprend le solde reporté automatiquement.</p></div>}
          <p className="mt-3 text-[11px] text-white/40">Solde d'ouverture de {formatMonthFR(mk)} : <b className="text-white/70">{formatEuros(monthOpening(state, mk))}</b>. Un report ne crée jamais de revenu.</p>
        </Card>

        <Card className="lg:col-span-2"><SecurityCard onLockNow={onLockNow} /></Card>

        <Card className="lg:col-span-2">
          <SectionTitle>Sauvegarde et données</SectionTitle>
          <Notice tone="ok" className="mb-3"><ShieldCheck className="mr-1 inline h-4 w-4" />Vos données sont stockées uniquement sur cet appareil (IndexedDB). Elles ne sont envoyées à aucun serveur et <b>ne se synchronisent pas</b> entre vos appareils : utilisez l'export / import pour les déplacer.</Notice>
          {!s.lastBackupAt || Date.now() - new Date(s.lastBackupAt).getTime() > 30 * 86400000 ? <Notice tone="warn" className="mb-3">{s.lastBackupAt ? `Dernier export : ${formatDateFR(s.lastBackupAt.slice(0, 10))}.` : "Vous n'avez jamais exporté de sauvegarde."} Pensez à en faire une régulièrement : en cas de nettoyage du navigateur ou de perte de l'appareil, c'est votre seule copie externe.</Notice> : <p className="mb-3 text-xs text-white/45">Dernier export : {formatDateFR(s.lastBackupAt.slice(0, 10))}</p>}
          <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={exportJson}><FileJson className="h-4 w-4" />Exporter tout (JSON)</Button><Button onClick={exportCsv}><FileSpreadsheet className="h-4 w-4" />Exporter les opérations (CSV)</Button><Button onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Importer une sauvegarde…</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => pick(e.target.files?.[0])} /></div>
          <div className="mt-5"><div className="mb-2 flex items-center gap-2 text-sm font-semibold"><HistoryIcon className="h-4 w-4" />Sauvegardes locales automatiques</div>
            {snaps.length === 0 ? <p className="text-xs text-white/40">Aucune pour l'instant (une est créée à l'ouverture, au plus une par jour, et avant chaque import).</p> : <ul className="divide-y divide-white/5 text-sm">{snaps.map((sn) => <li key={sn.id} className="flex items-center justify-between gap-2 py-2"><span>{new Date(sn.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} <span className="text-xs text-white/45">· {sn.reason}</span></span><Button size="sm" onClick={() => setRestoreId(sn.id)}>Restaurer</Button></li>)}</ul>}</div>
        </Card>

        <Card>
          <SectionTitle>Modules</SectionTitle>
          <div className="flex items-center justify-between gap-2"><div><div className="text-sm font-semibold">Aide familiale — Maman</div><div className="text-xs text-white/45">{s.family.exists ? (s.family.enabled ? (s.family.hidden ? 'Activé, masqué du menu' : 'Activé') : 'Désactivé') : 'Non configuré'}</div></div>
            {s.family.exists ? <Button size="sm" onClick={() => act((st) => setFamilyHidden(st, !s.family.hidden), s.family.hidden ? 'Module visible dans le menu.' : 'Module masqué du menu.')}>{s.family.hidden ? 'Afficher dans le menu' : 'Masquer du menu'}</Button> : <Button size="sm" onClick={() => { window.location.hash = '/aide-familiale' }}>Configurer</Button>}</div>
        </Card>

        <Card>
          <SectionTitle>Données de démonstration</SectionTitle>
          {s.demoData ? <><p className="mb-2 text-sm text-white/65">Des données de démonstration (marquées « [démo] ») sont présentes.</p><Button variant="danger" onClick={() => setDemoOff(true)}><Trash2 className="h-4 w-4" />Supprimer les données de démo</Button></>
            : <><p className="mb-2 text-sm text-white/65">Chargez un exemple pour découvrir Finora. Supprimable en un clic.</p><Button onClick={() => act((st, t) => loadDemo(st, t), 'Démo chargée.')} disabled={state.operations.length > 0}>Charger la démo</Button>{state.operations.length > 0 && <p className="mt-1 text-[11px] text-white/40">Disponible uniquement tant qu'aucune opération n'est saisie.</p>}</>}
        </Card>

        <Card className="lg:col-span-2"><InstallCard /></Card>

        <Card className="lg:col-span-2 border-rose-400/20">
          <SectionTitle>Zone sensible</SectionTitle>
          <p className="mb-3 text-sm text-white/60">Efface toutes vos données de cet appareil (une sauvegarde locale est conservée juste avant).</p>
          <Button variant="danger" onClick={() => { setResetText(''); setResetOpen(true) }}><Trash2 className="h-4 w-4" />Effacer toutes mes données</Button>
        </Card>
      </div>
      <p className="mt-6 text-center text-[11px] text-white/30">Finora 1.0 · Aucune connexion bancaire · Données 100 % locales</p>

      <ImportDialog report={report} onClose={() => setReport(null)} onConfirm={confirmImport} />
      <ConfirmDialog open={!!restoreId} onClose={() => setRestoreId(null)} confirmLabel="Restaurer" title="Restaurer cette sauvegarde ?" message="Vos données actuelles seront remplacées. Un instantané de l'état actuel est conservé juste avant pour pouvoir revenir en arrière." onConfirm={doRestore} />
      <ConfirmDialog open={demoOff} onClose={() => setDemoOff(false)} danger confirmLabel="Supprimer la démo" title="Supprimer les données de démo ?" message="Seules les opérations, objectifs et mouvements marqués « [démo] » sont supprimés." onConfirm={() => act((st) => removeDemo(st), 'Données de démo supprimées.')} />
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title="Effacer toutes les données ?" footer={<><Button onClick={() => setResetOpen(false)}>Annuler</Button><Button variant="danger" disabled={resetText.trim().toUpperCase() !== 'EFFACER'} onClick={() => { setResetOpen(false); doReset() }}>Effacer définitivement</Button></>}>
        <p className="mb-3 text-sm text-white/70">Cette action supprime vos revenus, dépenses, objectifs, enveloppes et réglages. Pensez à exporter une sauvegarde avant. Tapez <b>EFFACER</b> pour confirmer.</p><Input value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="EFFACER" /></Modal>
    </>
  )
}

function ImportDialog({ report, onClose, onConfirm }: { report: ImportReport | null; onClose: () => void; onConfirm: () => void }) {
  const { state } = useFinora()
  if (!report) return null
  const sm = report.summary
  return (
    <Modal open onClose={onClose} title="Vérification de l'import" footer={<><Button onClick={onClose}>Annuler</Button>{report.ok && <Button variant="danger" onClick={onConfirm}>Remplacer mes données</Button>}</>}>
      {report.ok ? <div className="space-y-3">
        <Notice tone="ok">Le fichier est valide.</Notice>
        {sm && <ul className="text-sm text-white/75"><li>{sm.operations} opérations · {sm.series} récurrences · {sm.goals} objectifs · {sm.envelopes} enveloppes</li>{sm.exportedAt && <li className="text-xs text-white/45">Exporté le {new Date(sm.exportedAt).toLocaleString('fr-FR')}</li>}</ul>}
        {report.warnings.length > 0 && <Notice tone="warn"><b>Avertissements ({report.warnings.length})</b><ul className="mt-1 list-disc pl-4 text-xs">{report.warnings.slice(0, 6).map((w, i) => <li key={i}>{w}</li>)}</ul></Notice>}
        <Notice tone="danger">L'import <b>remplace toutes vos données actuelles</b> ({state.operations.length} opérations). Une sauvegarde locale de l'état actuel est créée juste avant, et restaurable depuis les Paramètres.</Notice>
      </div> : <div className="space-y-3"><Notice tone="danger"><b>Import impossible</b> — vos données n'ont pas été modifiées.<ul className="mt-1 list-disc pl-4 text-xs">{report.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></Notice></div>}
    </Modal>
  )
}

function InstallCard() {
  const [ok, setOk] = useState(canInstall())
  useEffect(() => subscribePWA(() => setOk(canInstall())), [])
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return (
    <>
      <SectionTitle>Installer Finora</SectionTitle>
      {isStandalone() ? <Badge tone="green">Application installée</Badge> : (
        <div className="space-y-2 text-sm text-white/70">
          {ok && <Button variant="primary" onClick={() => promptInstall()}><Smartphone className="h-4 w-4" />Installer l'application</Button>}
          {ios ? <p><Share2 className="mr-1 inline h-4 w-4" />Sur iPhone / iPad : ouvrez dans <b>Safari</b>, touchez <b>Partager</b>, puis <b>Sur l'écran d'accueil</b>.</p>
            : !ok && <p>Sur Android (Chrome) : menu ⋮ → <b>Installer l'application</b>. Sur ordinateur (Chrome / Edge) : icône d'installation dans la barre d'adresse.</p>}
          <p className="text-xs text-white/40">Finora fonctionne hors connexion une fois chargée une première fois.</p>
        </div>)}
    </>
  )
}
void Download; void centsToInput
