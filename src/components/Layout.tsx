import { Lock, BarChart3, CalendarDays, Gauge, HandCoins, HeartHandshake, History, Menu, Mail, PiggyBank, Plus, Settings, Sparkles, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useFinora } from '../store/FinoraProvider'
import { useUI } from '../store/UIProvider'
import { Logo, Wordmark } from './Logo'
import { Notice } from './ui'
import { applyUpdate, pwaState, subscribePWA } from '../lib/pwa'

export interface NavItem { id: string; label: string; icon: typeof Gauge; family?: boolean }
export const NAV: NavItem[] = [
  { id: 'tableau-de-bord', label: 'Tableau de bord', icon: BarChart3 },
  { id: 'revenus', label: 'Revenus', icon: TrendingUp },
  { id: 'depenses', label: 'Dépenses', icon: TrendingDown },
  { id: 'calendrier', label: 'Calendrier', icon: CalendarDays },
  { id: 'epargne', label: 'Épargne', icon: PiggyBank },
  { id: 'enveloppes', label: 'Enveloppes', icon: Wallet },
  { id: 'budget-plaisir', label: 'Budget plaisir', icon: Sparkles },
  { id: 'aide-familiale', label: 'Aide familiale', icon: HeartHandshake, family: true },
  { id: 'historique', label: 'Historique', icon: History },
  { id: 'parametres', label: 'Paramètres', icon: Settings },
]
void Gauge; void HandCoins; void Mail

export function useVisibleNav(): NavItem[] {
  const { state } = useFinora()
  const f = state.settings.family
  return NAV.filter((n) => !n.family || (f.exists && f.enabled && !f.hidden))
}

function usePwa() {
  const [, force] = useState(0)
  useEffect(() => subscribePWA(() => force((x) => x + 1)), [])
  return pwaState()
}

export function Layout({ route, go, children, onLock }: { route: string; go: (p: string) => void; children: ReactNode; onLock?: () => void }) {
  const { saveError } = useFinora()
  const ui = useUI()
  const nav = useVisibleNav()
  const [menu, setMenu] = useState(false)
  const pwa = usePwa()
  const mobileMain = nav.filter((n) => ['tableau-de-bord', 'calendrier', 'epargne'].includes(n.id))
  const mobileMore = nav.filter((n) => !mobileMain.includes(n) && n.id !== 'depenses' && n.id !== 'revenus')

  return (
    <div className="flex min-h-full">
      {/* Barre latérale (ordinateur / tablette large) */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/10 bg-night/80 p-4 backdrop-blur lg:flex">
        <button className="mb-6 px-2 text-left" onClick={() => go('tableau-de-bord')} aria-label="Accueil"><Wordmark /></button>
        <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Navigation principale">
          {nav.map((n) => (
            <button key={n.id} onClick={() => go(n.id)} aria-current={route === n.id ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${route === n.id ? 'bg-emerald-fin/15 text-emerald-fin' : 'text-white/65 hover:bg-white/5 hover:text-white'}`}>
              <n.icon className="h-[18px] w-[18px]" />{n.label}
            </button>
          ))}
        </nav>
        <button onClick={() => ui.openQuickAdd()} className="btn-primary mt-3 w-full"><Plus className="h-4 w-4" />Ajouter une opération</button>
        {onLock && <button onClick={onLock} className="btn-ghost mt-2 w-full"><Lock className="h-4 w-4" />Verrouiller</button>}
        <p className="mt-3 px-1 text-[10px] leading-snug text-white/35">Vos données restent sur cet appareil. Aucune connexion bancaire.</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre du haut (mobile) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-night/90 px-4 py-2.5 pt-safe backdrop-blur lg:hidden">
          <button onClick={() => go('tableau-de-bord')} className="flex items-center gap-2" aria-label="Accueil">
            <Logo size={34} compact /><span className="text-lg font-extrabold tracking-tight">Finora</span>
          </button>
          <div className="flex items-center">
            {onLock && <button aria-label="Verrouiller l'application" onClick={onLock} className="rounded-xl p-2 text-white/80 hover:bg-white/10"><Lock className="h-5 w-5" /></button>}
            <button aria-label="Menu" onClick={() => setMenu(true)} className="rounded-xl p-2 text-white/80 hover:bg-white/10"><Menu className="h-6 w-6" /></button>
          </div>
        </header>

        {(pwa.needRefresh || saveError) && (
          <div className="space-y-2 px-4 pt-3 sm:px-6 lg:px-8">
            {saveError && <Notice tone="danger">{saveError}</Notice>}
            {pwa.needRefresh && (
              <Notice tone="info"><span className="mr-3">Une nouvelle version de Finora est disponible.</span>
                <button className="font-bold underline" onClick={() => applyUpdate()}>Mettre à jour maintenant</button></Notice>
            )}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>
      </div>

      {/* Navigation basse (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-night/95 pb-safe backdrop-blur lg:hidden" aria-label="Navigation mobile">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pt-1.5">
          {[mobileMain[0], mobileMain[1]].map((n) => <TabBtn key={n.id} n={n} active={route === n.id} onClick={() => go(n.id)} />)}
          <div className="flex justify-center">
            <button aria-label="Ajouter une opération" onClick={() => ui.openQuickAdd()} className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-fin text-night shadow-lg shadow-emerald-fin/30 active:scale-95"><Plus className="h-7 w-7" /></button>
          </div>
          <TabBtn n={mobileMain[2]} active={route === mobileMain[2].id} onClick={() => go(mobileMain[2].id)} />
          <button onClick={() => setMenu(true)} className="flex flex-col items-center gap-0.5 py-1.5 text-[10px] font-medium text-white/55"><Menu className="h-5 w-5" />Plus</button>
        </div>
      </nav>

      {/* Menu complet (mobile) */}
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMenu(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl border border-white/10 bg-night-800 p-4 pb-safe animate-fadeUp">
            <div className="mb-3 flex items-center justify-between"><Wordmark /><button aria-label="Fermer" onClick={() => setMenu(false)} className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button></div>
            <div className="grid grid-cols-2 gap-2">
              {[...nav.filter((n) => ['revenus', 'depenses'].includes(n.id)), ...mobileMain, ...mobileMore].map((n) => (
                <button key={n.id} onClick={() => { setMenu(false); go(n.id) }} className={`flex items-center gap-3 rounded-xl border p-3 text-sm font-medium ${route === n.id ? 'border-emerald-fin/50 bg-emerald-fin/10 text-emerald-fin' : 'border-white/10 bg-white/5'}`}><n.icon className="h-5 w-5" />{n.label}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function TabBtn({ n, active, onClick }: { n: NavItem; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-current={active ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-1.5 text-[10px] font-medium ${active ? 'text-emerald-fin' : 'text-white/55'}`}>
      <n.icon className="h-5 w-5" />{n.label === 'Tableau de bord' ? 'Accueil' : n.label}
    </button>
  )
}
