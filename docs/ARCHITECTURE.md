# Finora — Architecture et règles de calcul

## Principes
- **Montants en centimes entiers** (`Cents`), jamais de nombre décimal stocké. Saisie « 12,50 » → 1250 via `parseEuros`.
- **Dates sans fuseau** : chaînes `YYYY-MM-DD`, calculs via l'UTC (aucun décalage heure d'été).
- **Domaine pur** (`src/domain`) : fonctions sans React ni base de données, entièrement testées.
- **Une action = une transition d'état** `(état, saisie) → nouvel état`, qui valide et lève une erreur lisible. La couche données (`src/data`) n'écrit en IndexedDB que la différence, dans une transaction unique.

## Structure
```
src/domain   dates, money, types, recurrence (moteur), calc (règles), actions, defaults, demo
src/data     db (Dexie), persistence, migrations, backup (JSON/CSV/import/instantanés)
src/lib      lock (PIN), pwa, router, labels, select, download
src/store    FinoraProvider (état + persistance), UIProvider (fenêtres)
src/components, src/pages   interface
tests        recurrence, calc, data, lock
```

## Modèles
| Entité | Rôle |
|---|---|
| `Operation` | Une occurrence (ponctuelle ou issue d'une récurrence). `kind` : income, expense, savings_deposit, savings_withdrawal, family. `status` : planned, done, cancelled. `amountCents` (réel) et `plannedCents` (prévu). |
| `Series` | Une récurrence : ancre, fréquence (hebdo/mensuelle/annuelle/personnalisée), début, fin, statut active/suspended/deleted. |
| `SavingsGoal` | Objectif : cible, date limite, contribution mensuelle (génère une `Series` de versements *prévus*). |
| `Envelope`, `EnvelopeMovement` | Enveloppes et mouvements virtuels. Le solde d'une enveloppe est **calculé**, jamais stocké. |
| `Settings` | Départ, mode de report, plafond plaisir, module Aide familiale. |

## Règles de calcul (`src/domain/calc.ts`)
- **Solde réel** = solde initial + revenus *encaissés* − dépenses *réglées* − aide familiale *versée* (opérations datées entre la date de départ et la date voulue).
- **Prévu ne compte jamais** : une opération `planned` n'a aucun effet sur le solde réel ; `cancelled` est ignorée partout.
- **L'épargne reste dans le solde** : un versement n'est pas une sortie, c'est de l'argent *mis de côté*. Il est donc compté en « réservé » (jamais soustrait deux fois).
- **Épargne réelle** = versements confirmés − retraits. Une contribution *prévue* n'est pas de l'épargne.
- **Argent libre** = solde réel − dépenses à régler (jusqu'à l'horizon, fin de mois par défaut) − réservations. Réservations : épargne constituée, contributions d'épargne prévues, aide familiale prévue (module actif), et pour chaque enveloppe la part **non déjà couverte** par une dépense prévue qui lui est liée.
- **Prévisionnel** = solde réel + opérations confirmées postérieures à aujourd'hui + revenus prévus − dépenses prévues.
- **Enveloppes** : un transfert ne crée ni revenu ni dépense. Une dépense *réglée* liée à une enveloppe la diminue ; supprimer une enveloppe libère son solde.
- **Budget plaisir** : dépenses *réglées* des catégories suivies dans le mois ; paliers 75 % / 90 % / 100 %.
- **Aide familiale** : prévu = `plannedCents` des échéances du mois ; versé = montants confirmés ; restant = prévu − versé (min 0). Désactiver supprime les échéances futures prévues, conserve l'historique, et exclut le module de tous les calculs de réservation.
- **Report du solde** : `auto` (solde réel cumulé), `fixed` (repart d'un montant), `manual` (montant par mois, sinon auto). Aucun report ne crée de revenu ; chaque mois est calculé depuis la date de départ, sans double comptage.

## Moteur de récurrence (`src/domain/recurrence.ts`)
- La n-ième date se calcule **depuis l'ancre** (jour 31 → 28/29 février → 31 mars → 30 avril : pas de dérive). Années bissextiles et changement d'année gérés.
- **Idempotence** : chaque occurrence porte `occurrenceKey = seriesId|date théorique` (index unique en base). Régénérer n'ajoute jamais de doublon, même si l'occurrence a été déplacée ou supprimée (supprimée = statut `cancelled`, qui occupe la clé).
- Les occurrences sont **toujours créées « prévues »**, même après des mois sans ouvrir l'application. Horizon : 18 mois, recalculé à chaque ouverture.
- **Modifier une occurrence** : seule cette ligne change (`overridden`). **Modifier les suivantes** : la série est *coupée* — l'ancienne se termine la veille (historique intact), une nouvelle démarre ; les occurrences déjà confirmées/annulées sont rattachées à la nouvelle sans doublon.
- **Suspendre** : retire les échéances futures encore prévues, plus aucune génération. **Supprimer** : idem, historique confirmé conservé.

## Protections contre les pertes de données
Transactions IndexedDB atomiques, file d'écriture ordonnée, instantanés locaux (10 max, avant import/restauration/effacement et 1 par jour), import validé intégralement avant toute écriture (montants entiers, dates, doublons, références, version de schéma) et soumis à confirmation, migrations de schéma versionnées, demande de stockage persistant au navigateur.
