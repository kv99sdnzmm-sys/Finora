# Finora — Gérez · Épargnez · Réalisez vos projets

Application de gestion financière personnelle, **100 % locale**, installable (PWA) sur ordinateur, Android, iPhone et tablette.

- **Aucune connexion bancaire** : vous saisissez vos revenus, dépenses et économies ; Finora calcule le reste.
- **Données privées** : stockées sur votre appareil (IndexedDB). Aucun serveur, aucun compte, aucune requête externe (police et ressources incluses).
- **Hors connexion** après le premier chargement.
- **Verrouillage par code PIN** (et empreinte / Face ID si disponible), animation d'ouverture.

> ⚠️ Les données **ne se synchronisent pas** entre vos appareils. Pour les déplacer : *Paramètres → Exporter (JSON)* puis *Importer*.

## Fonctionnalités
Tableau de bord (11 indicateurs, 6 graphiques interactifs, période mois/année/personnalisée) · Revenus · Dépenses (catégories personnalisables) · Récurrences automatiques sans doublon · Calendrier mensuel/hebdomadaire · Épargne (objectifs, retraits, rythme nécessaire, date estimée) · Enveloppes virtuelles · Argent réellement disponible (avec détail des réservations) · Budget plaisir (alertes 75/90/100 %) · Aide familiale — Maman (module facultatif) · Historique filtrable + export CSV · Report du solde (3 modes) · Assistant de configuration · Sauvegarde/import JSON vérifié · Restauration · Données de démo supprimables.

Vocabulaire : un revenu est **encaissé**, une dépense est **réglée** (jamais « payé »), un versement d'épargne ou d'aide est **versé**.

## Installation et lancement local
Prérequis : Node.js 20 ou plus récent.
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 73 tests automatisés
npm run build      # build de production dans dist/ (typage + PWA)
npm run preview    # sert dist/ sur http://localhost:4173
```

## Publier sur GitHub
1. Créez un dépôt **vide** sur github.com (ex. `finora`).
2. Dans le dossier du projet :
   ```bash
   git init && git add . && git commit -m "Finora"
   git branch -M main
   git remote add origin https://github.com/VOTRE-NOM/finora.git
   git push -u origin main
   ```
3. Aucune donnée personnelle n'est dans le code ; le `.gitignore` exclut aussi vos exports (`finora-sauvegarde*.json`, `*.csv`). **Ne publiez jamais vos fichiers de sauvegarde.**

## Déployer (GitHub Pages — fourni)
Le workflow `.github/workflows/deploy.yml` exécute les tests, construit avec le bon chemin de base et publie.
1. Sur GitHub : *Settings → Pages → Build and deployment → Source : **GitHub Actions***.
2. Poussez sur `main` : l'application est en ligne sur `https://VOTRE-NOM.github.io/finora/` (https obligatoire pour la PWA et le verrouillage).

Build manuel avec chemin de base : `BASE_PATH=/finora/ npm run build`.
Autres hébergeurs (Netlify, Vercel, Cloudflare Pages) : commande `npm run build`, dossier `dist`, sans `BASE_PATH`. La navigation par `#/` ne demande aucune règle de redirection.

## Installer sur téléphone / ordinateur
- **Android (Chrome)** : ouvrez l'adresse → menu ⋮ → *Installer l'application* (ou bouton dans *Paramètres → Installer Finora*).
- **iPhone / iPad (Safari uniquement)** : bouton *Partager* → *Sur l'écran d'accueil*. **Installez-la** : Safari peut effacer les données d'un site non installé après une longue inactivité.
- **Ordinateur (Chrome / Edge)** : icône d'installation dans la barre d'adresse.

Mises à jour : une bannière propose « Mettre à jour maintenant » quand une nouvelle version est publiée.

## Sauvegarde et sécurité
- Exportez régulièrement un JSON (Paramètres) et gardez-le hors de l'appareil. Finora vous le rappelle après 30 jours.
- Sauvegardes locales automatiques (10 dernières) et avant chaque import/restauration/effacement.
- L'import vérifie tout le fichier, affiche un résumé et **n'écrase jamais sans confirmation**.
- **Verrouillage** : code 4–6 chiffres, jamais stocké en clair (PBKDF2), blocage temporaire après 5 erreurs. C'est un **verrou d'écran** : il n'**chiffre pas** les données du navigateur. Verrouillez aussi votre appareil. Un code oublié ne peut pas être récupéré (« Code oublié ? » efface les données de l'appareil — réimportez votre JSON).
- La biométrie est un confort : l'appareil authentifie, le PIN reste la référence.

## Documentation technique
Modèles, règles de calcul, moteur de récurrence et protections anti-double comptage : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Résultats des tests : [`TEST_REPORT.md`](TEST_REPORT.md).

## Limites connues
- Pas de synchronisation entre appareils (voulu : aucune donnée ne quitte l'appareil).
- Le verrou n'est pas un chiffrement (voir ci-dessus).
- Les récurrences sont générées jusqu'à 18 mois à l'avance.
- Le déverrouillage biométrique n'a pas pu être testé ici (matériel requis) ; le PIN, lui, est testé.
