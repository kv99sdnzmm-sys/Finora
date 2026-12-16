import { Logo } from './Logo'

/** Animation d'ouverture : halo, anneau doré qui se dessine, logo, nom et signature. */
export function SplashScreen({ leaving }: { leaving?: boolean }) {
  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-night transition-opacity duration-500 ${leaving ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      role="status" aria-label="Chargement de Finora"
      style={{ background: 'radial-gradient(600px 420px at 50% 42%, rgba(25,201,149,.16), transparent 70%), radial-gradient(500px 360px at 80% 90%, rgba(242,196,94,.10), transparent 70%), #071329' }}
    >
      <div className="relative flex h-44 w-44 items-center justify-center">
        <div className="splash-glow absolute inset-6 rounded-full bg-emerald-fin/40 blur-3xl" />
        <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 120 120" fill="none" aria-hidden="true">
          <circle className="splash-ring" cx="60" cy="60" r="54" stroke="#F2C45E" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="splash-spark absolute right-3 top-3 text-gold-fin" aria-hidden="true">✦</span>
        <div className="splash-logo"><Logo size={112} /></div>
      </div>
      <div className="splash-title mt-6 text-4xl font-extrabold tracking-tight">Finora</div>
      <div className="splash-tag mt-2 text-sm text-white/60">Gérez · Épargnez · Réalisez vos projets</div>
      <div className="splash-tag mt-10 h-1 w-44 overflow-hidden rounded-full bg-white/10"><div className="splash-bar h-full w-full rounded-full bg-gradient-to-r from-emerald-fin to-gold-fin" /></div>
    </div>
  )
}
