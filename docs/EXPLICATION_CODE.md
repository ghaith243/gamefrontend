# Explication rapide du code

Ce document sert d'aide pour l'oral. L'idée du projet est de garder une architecture simple, avec un rôle clair pour chaque dossier.

## Rôle des dossiers

- `js/core/` : logique principale du jeu (Game, Rules, Combat, AI).
- `js/models/` : objets métier simples (`Player`, `Unit`, `Cell`).
- `js/ui/` : affichage et interactions d'interface (Board, HUD, Menu, Placement, Modal, CombatModal, VictoryModal, Animation).
- `js/services/` : services transverses (Logger, AudioService, StorageService, TurnTimer).
- `css/` : styles séparés par responsabilité (base, layout, composants, plateau, animations).

## Rôle des fichiers principaux

- `Game.js` : point d'entrée métier. Il orchestre la partie, les phases, les tours, le placement, le déplacement, le combat, la victoire, les événements aléatoires, les objectifs et le système de moral.
- `Rules.js` : valide les actions autorisées (placements, déplacements, attaques).
- `Combat.js` : calcule le résultat d'un combat avec les dés, la force des unités et les bonus éventuels. Retourne un objet `CombatResult` enrichi (scores détaillés, vainqueur, égalité).
- `AI.js` : choisit les actions du PC selon trois niveaux de difficulté. Difficile : rush centre + élimination prioritaire. Normal : attaque > capture > avance. Facile : 45 % d'actions aléatoires.
- `TurnTimer.js` : minuteur par tour. Appelle un callback à chaque seconde et un callback d'expiration. Pausé lorsqu'une modale est ouverte.
- `Logger.js` : journal de partie avec types visuels (`system`, `p1`, `p2`, `combat`, `warning`, `victory`, `ai`, `timer`) et horodatage.
- `StorageService.js` : sauvegarde locale complète avec `localStorage` (plateau, joueurs, unités, temps restant, préférences audio) ; gère aussi l'historique des parties (20 entrées max).

## Nouveaux fichiers UI

- `PlacementView.js` : gère la réserve de placement côté droit. Affiche les tokens d'unités disponibles avec drag & drop natif (`draggable`, `dragstart`, `dragover`, `drop`). Permet aussi la sélection par clic puis clic sur plateau.
- `CombatModal.js` : modale cinématique qui s'affiche à chaque combat. Anime les dés (défilement chiffres), affiche les scores détaillés de chaque camp, puis révèle le vainqueur avant de laisser la main au joueur.
- `VictoryModal.js` : modale de fin de partie. Affiche le vainqueur, les barres de territoire animées, les statistiques (tours, combats, survivants, éliminés), le MVP (unité avec le plus de kills) et les listes de pertes par joueur.

## Comment circule une action utilisateur

Le chemin est volontairement simple :

1. L'utilisateur clique sur une cellule du plateau ou glisse une unité en phase de placement.
2. `BoardView` détecte l'événement (`onCellClick` ou `onCellDrop`) et transmet seulement les coordonnées.
3. `main.js` appelle `handlePlacement(row, col, type, snapshot)` pour le placement — une seule fonction gère le clic et le drag & drop — ou `handlePlayingClick(row, col, snapshot)` pendant le jeu.
4. `Game` s'appuie sur `Rules.js` pour valider et sur `Combat.js` si une attaque a lieu.
5. `Game` met à jour l'état (`state.js`).
6. Les vues (`BoardView`, `HudView`, `Logger`) réaffichent le nouvel état via `refreshGameView()`.
7. Si un combat a lieu, `main.js` ouvre `CombatModal` en passant le résultat ; le jeu reprend quand le joueur clique « Continuer ».
8. Si la partie est terminée, `main.js` ouvre `VictoryModal` et sauvegarde l'entrée dans l'historique.

Ainsi, la vue ne décide pas des règles du jeu, et les règles ne manipulent pas directement le DOM.

`main.js` reste le chef d'orchestre : c'est lui qui relie les événements DOM au moteur, qui lance l'IA, qui met à jour le timer, qui joue les sons et qui déclenche la sauvegarde après les actions importantes.

## Système de moral et de bonus

`Game.js` maintient un niveau de moral (0–5, départ à 3) pour chaque joueur via `#updateMorale()`. Un moral ≥ 4 octroie +1 ATK à l'attaquant et +1 DEF au défenseur dans `#computeAttackBonuses()`. Capturer deux cases en 6 tours consécutifs (`captureHistory`) octroie +1 ATK via `#getCaptureStreakBonus()`, consommé après usage.

## Cases spéciales et événements

À l'initialisation, des cases bonus ATK, bonus DEF et pièges sont placés aléatoirement en zone centrale. Tous les 3 tours, un événement aléatoire peut ajouter une nouvelle case spéciale ou déclencher un boost moral sur le joueur actif. Les événements sont affichés dans la bannière d'événement en jeu.

## Brouillard de guerre

Quand l'option est activée, `BoardView` masque les cases non visibles (`.cell--fog`). La visibilité est calculée à partir de chaque unité du joueur actif — les cases à plus de 2 cases de Manhattan sont masquées. Les unités ennemies dans le brouillard ne sont pas affichées.

## Fonctionnalités bonus

- **Lancer de dé initial** : modale animée au démarrage, détermine qui commence la phase de placement.
- **Army builder** : avant chaque partie, chaque joueur compose librement son armée de 5 unités.
- **Drag & drop placement** : glisser-déposer natif pour poser les unités sur le plateau.
- **Minuteur de tour** : passage automatique (action automatique ou passe) si le temps expire.
- **Difficulté IA** : trois niveaux (Facile / Normal / Difficile) sélectionnables dans le menu.
- **Journal premium** : horodatage, glyphe et couleur différents par type d'événement.
- **Modale victoire enrichie** : MVP, barres animées, listes de pertes, statistiques globales.
- **Historique des parties** : 20 dernières parties accessibles depuis le menu principal.
- **Mini-onboarding** : aide contextuelle auto-fermable à chaque nouvelle partie.
- **Tooltips** : attribut `data-tooltip` + CSS `::after` pur, sans JS.
- **Sélecteur d'unité** : quand plusieurs unités occupent la même case, un panneau propose de choisir.

## Mécanismes JavaScript ES6 utilisés

### Classes et prototype

Toutes les entités métier (`Game`, `Player`, `Unit`, `Cell`) et les vues (`BoardView`, `Logger`, `CombatModal`, etc.) sont définies avec la syntaxe `class`. En JavaScript, les méthodes d'une classe sont stockées **une seule fois sur le prototype** (`Game.prototype.restore`, `Player.prototype.addUnit`, etc.) et partagées par toutes les instances, ce qui est plus économe qu'une copie par instance.

```js
// Définir une méthode via class = la mettre sur le prototype :
class Game {
  rollInitiative() { /* ... */ }  // Game.prototype.rollInitiative
}

const g = new Game('vs-ai');
g.rollInitiative === Game.prototype.rollInitiative; // true
```

### Méthodes privées (`#`)

`Game.js` utilise des méthodes privées ES2022 (`#initBoard`, `#checkVictory`, `#restorePlayers`, etc.) pour cacher l'implémentation interne. Elles ne sont accessibles que depuis l'intérieur de la classe et ne font pas partie de l'API publique exposée à `main.js`.

### Enchaînement optionnel (`?.`) et coalescence nulle (`??`)

Opérateurs défensifs utilisés aux frontières : `snapshot.activePlayer?.id` évite un crash si `activePlayer` est `null` ; `savedGame.nextUnitId ?? 1` fournit une valeur par défaut sans écraser `0`.

### Modules natifs (`import`/`export`)

Chaque fichier exporte uniquement ce qui est nécessaire aux autres modules. `main.js` importe les classes et les constantes dont il a besoin, sans variable globale. Le navigateur résout lui-même le graphe de dépendances via `<script type="module">`.

### `localStorage` avec `try/catch`

`StorageService` entoure chaque appel `localStorage` d'un `try/catch` car le stockage peut échouer (navigation privée, quota dépassé). Les données sont sérialisées avec `JSON.stringify` et validées structurellement après désérialisation avant toute utilisation.

---

## Pourquoi l'architecture est propre

- Les responsabilités sont séparées : logique dans `core/`, données dans `models/`, affichage dans `ui/`, services transverses dans `services/`.
- La logique métier n'est pas mélangée avec le HTML ou le CSS.
- Les vues affichent l'état, mais ne contiennent pas les règles.
- `Game.js` joue le rôle d'orchestrateur principal ; `main.js` fait le lien événements DOM ↔ logique.
- `Game.restore()` est décomposé en trois méthodes privées (`#restorePlayers`, `#restoreUnits`, `#restoreBoard`), chacune avec une responsabilité unique.
- La sauvegarde, le son, le journal et le minuteur sont isolés dans des services dédiés.
- Aucune bibliothèque externe — HTML/CSS/JS natifs uniquement.
