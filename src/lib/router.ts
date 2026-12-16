import { useEffect, useState } from 'react'

/** Routage par hash (#/revenus) : fonctionne sur GitHub Pages sans configuration serveur et hors connexion. */
export function useHashRoute(): [string, (p: string) => void] {
  const get = () => window.location.hash.replace(/^#\/?/, '') || 'tableau-de-bord'
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo({ top: 0 }) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return [route, (p) => { window.location.hash = `/${p}` }]
}
