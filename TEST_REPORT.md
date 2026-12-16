# Finora — Rapport de tests

Exécuté le 2026-12-16 — Node v22.23.5.

## Résultat global

```
 Test Files  4 passed (4)
      Tests  73 passed (73)
```

Typage TypeScript strict : `npx tsc --noEmit` → aucune erreur. Build de production : `npm run build` → OK, service worker généré.

## Tests automatisés (Vitest) — détail

- `lock` — verrouillage par PIN > inactif par défaut ; actif après définition du code
- `lock` — verrouillage par PIN > le PIN n’est jamais stocké en clair
- `lock` — verrouillage par PIN > bon code accepté, mauvais code refusé
- `lock` — verrouillage par PIN > refuse les codes invalides
- `lock` — verrouillage par PIN > blocage temporaire après 5 erreurs, même avec le bon code, puis déblocage
- `lock` — verrouillage par PIN > le délai augmente à chaque nouvelle série d’erreurs
- `lock` — verrouillage par PIN > changer le code conserve le réglage de reverrouillage ; supprimer le verrou le désactive
- `data` — persistance IndexedDB > base vide au départ
- `data` — persistance IndexedDB > les données survivent à la fermeture / réouverture
- `data` — persistance IndexedDB > saveDiff n’écrit que la différence et gère les suppressions
- `data` — persistance IndexedDB > plusieurs opérations successives persistées dans l’ordre
- `data` — export / import JSON > aller-retour sans perte
- `data` — export / import JSON > refuse un fichier invalide ou étranger
- `data` — export / import JSON > détecte montants non entiers, dates invalides et doublons
- `data` — export / import JSON > refuse un schéma plus récent
- `data` — export / import JSON > migre une ancienne sauvegarde (v0) sans enveloppes
- `data` — export / import JSON > l’import ne touche pas aux données tant qu’il n’est pas appliqué ; l’application crée un instantané avant
- `data` — export / import JSON > instantanés : conserve au plus 10
- `data` — export / import JSON > replaceAll remplace tout
- `data` — export CSV > format français, BOM, séparateur ; et neutralisation des formules
- `calc` — montants > conversion saisie ↔ centimes sans flottant
- `calc` — montants > 0,1 + 0,2 reste exact
- `calc` — solde réel > revenu prévu : le solde ne bouge pas ; encaissé : il augmente une fois
- `calc` — solde réel > dépense prévue : pas de baisse ; réglée : baisse une fois ; annulation du règlement
- `calc` — solde réel > montant réel différent du prévu
- `calc` — solde réel > plusieurs opérations successives
- `calc` — solde réel > opérations antérieures à la date de départ ignorées
- `calc` — report du solde > auto : le solde est reporté sans créer de revenu
- `calc` — report du solde > fixed : repart d’un solde défini chaque mois
- `calc` — report du solde > manual : montant choisi pour un mois, sinon report automatique
- `calc` — report du solde > changement d’année
- `calc` — argent libre > formule : solde − à régler − réservations, sans double comptage
- `calc` — argent libre > épargne : réservée une seule fois, versement confirmé ne diminue pas le solde
- `calc` — argent libre > contribution prévue ≠ épargne réelle, mais elle est réservée ; confirmée → comptée une fois
- `calc` — argent libre > revenu prévu jamais compté comme argent libre
- `calc` — argent libre > enveloppe + dépense liée : pas de double déduction
- `calc` — enveloppes > transfert : ni revenu ni dépense, solde réel inchangé
- `calc` — enveloppes > refuse un transfert supérieur au solde de l’enveloppe, ou vers la même enveloppe
- `calc` — enveloppes > suppression d’une enveloppe : aucun faux revenu/dépense
- `calc` — enveloppes > créer et renommer
- `calc` — objectifs d’épargne > statistiques : progression, reste, rythme et date estimée
- `calc` — objectifs d’épargne > retrait : décrémente, refuse un retrait trop élevé
- `calc` — objectifs d’épargne > objectif atteint
- `calc` — objectifs d’épargne > modifier la contribution recrée la série sans doublon ; supprimer l’objectif libère l’argent
- `calc` — budget plaisir > seuils 75 / 90 / 100 %
- `calc` — budget plaisir > seules les dépenses réglées du mois comptent ; plafond 0 = aucune alerte
- `calc` — aide familiale > prévue : réservée mais ne diminue pas le solde ; versée : diminue une fois
- `calc` — aide familiale > versement exceptionnel et totaux
- `calc` — aide familiale > désactivation : historique conservé, plus de réservation ni de génération
- `calc` — aide familiale > masquer / réafficher / supprimer
- `calc` — agrégats et graphiques > charges fixes mensuelles : équivalent mensuel des récurrences actives
- `calc` — agrégats et graphiques > points mensuels et répartition par catégorie
- `calc` — agrégats et graphiques > catégories : suppression → reclassement en "Autres"
- `recurrence` — dates > années bissextiles
- `recurrence` — dates > mois de 28, 29, 30 et 31 jours
- `recurrence` — dates > ancre au 31 : pas de dérive après février
- `recurrence` — dates > changement d’année
- `recurrence` — génération des dates > mensuelle sur 14 mois à travers le changement d’année
- `recurrence` — génération des dates > annuelle au 29 février
- `recurrence` — génération des dates > hebdomadaire et personnalisée
- `recurrence` — génération des dates > respecte la date de fin
- `recurrence` — récurrences dans l’état > génère les échéances futures, toutes prévues (jamais réglées automatiquement)
- `recurrence` — récurrences dans l’état > aucun doublon quand on relance la génération plusieurs fois
- `recurrence` — récurrences dans l’état > application non ouverte pendant des mois : rattrapage en "prévu", jamais réglé
- `recurrence` — récurrences dans l’état > modifier UNE occurrence ne touche pas les autres
- `recurrence` — récurrences dans l’état > modifier les occurrences FUTURES : le passé et le réglé restent intacts
- `recurrence` — récurrences dans l’état > modification future depuis une occurrence réglée : commence à la suivante
- `recurrence` — récurrences dans l’état > modification future avec changement de date conserve le jour d’ancrage correct
- `recurrence` — récurrences dans l’état > suspension : plus de nouvelle occurrence, historique conservé ; reprise sans doublon
- `recurrence` — récurrences dans l’état > suppression d’une récurrence : l’historique réglé reste
- `recurrence` — récurrences dans l’état > supprimer une seule occurrence ne la régénère pas
- `recurrence` — récurrences dans l’état > supprimer "cette occurrence et les suivantes"
- `recurrence` — récurrences dans l’état > validations


## Parcours vérifié dans un vrai navigateur (Chromium, build de production)
Script : `scripts/e2e-smoke.cjs` (nécessite Playwright ; lancé manuellement, ce n'est pas un test `npm test`).

| Vérification | Résultat |
|---|---|
| Assistant de configuration, ignorer les étapes | OK |
| Création d'une dépense mensuelle (Wi-Fi 30 €) → 20 échéances générées | OK |
| Revenu de 2 000 € marqué encaissé → solde réel 2 000,00 € | OK |
| Dépense Wi-Fi **prévue** : solde réel inchangé | OK |
| Dépense Wi-Fi marquée **réglée** → solde réel 1 970,00 € | OK |
| Parcours des 10 pages sans erreur | OK |
| Rechargement de la page : données conservées (1 970,00 €) | OK |
| Mode **hors connexion** : l'application s'ouvre | OK |
| Requêtes réseau : uniquement l'hôte de l'application | OK (aucune donnée ne sort) |
| Erreurs JavaScript / console | Aucune |
| Verrouillage : PIN créé, rechargement → écran verrouillé, aucun contenu derrière, mauvais code refusé, bon code déverrouille | OK |
| Animation d'ouverture (3 images capturées) | OK |
| Rendu mobile 390 px (tableau de bord, navigation basse, verrouillage) | Contrôlé visuellement |

## Non vérifié (honnêteté)
- Déverrouillage biométrique (empreinte / Face ID) : nécessite un appareil réel.
- Installation effective sur iPhone et Android : le manifeste, les icônes et le service worker sont générés et le fonctionnement hors connexion est vérifié, mais l'installation sur un vrai téléphone n'a pas été testée ici.
- Déploiement GitHub Pages : workflow fourni, non exécuté (pas d'accès au dépôt).

## Défauts trouvés puis corrigés pendant les tests
- Fenêtre de détail restée ouverte après avoir confirmé un règlement → elle se ferme.
- Graphiques en anneau invisibles et légende tronquée sur le tableau de bord → corrigés.
- Prévisionnel : opérations déjà confirmées mais datées dans le futur → incluses sans double comptage.
- Police chargée depuis un serveur externe → supprimée (aucune requête externe).
