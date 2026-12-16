/** Logo Finora : image officielle fournie (cadre arrondi inclus). Version compacte pour les petits écrans. */
const base = import.meta.env.BASE_URL
export function Logo({ size = 40, compact = false, className = '' }: { size?: number; compact?: boolean; className?: string }) {
  return <img src={`${base}${compact ? 'logo-mark.png' : 'logo.png'}`} width={size} height={size} alt="Finora" className={`rounded-[22%] ${className}`} draggable={false} />
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <Logo size={38} />
      <div className="leading-tight">
        <div className="text-lg font-extrabold tracking-tight">Finora</div>
        <div className="hidden text-[10px] text-white/45 xl:block">Gérez · Épargnez · Réalisez vos projets</div>
      </div>
    </div>
  )
}
