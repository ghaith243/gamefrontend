# Conquête des Territoires

Projet universitaire de jeu de stratégie au tour par tour, développé en HTML, CSS et JavaScript vanilla.

Le jeu se déroule sur un plateau 8×8. Deux joueurs s'affrontent en plaçant leurs unités, en conquérant des cases et en lançant des combats au dé. Le projet propose un mode local à deux joueurs et un mode Joueur vs PC avec une IA adaptative.

## Fonctionnalités principales

- plateau 8×8 généré dynamiquement ;
- mode Joueur vs Joueur local ;
- mode Joueur vs PC avec trois niveaux de difficulté (Facile / Normal / Difficile) ;
- **army builder** : avant chaque partie, chaque joueur choisit librement 5 unités parmi trois types ;
- lancer de dé initial pour déterminer qui commence (modale animée) ;
- phase de placement avec **drag & drop** : glissez les unités directement sur le plateau ;
- sélection et déplacement des unités (portée variable selon le type) ;
- **brouillard de guerre** (option) : visibilité limitée à 2 cases autour de chaque unité ;
- combat adjacent avec lancer de dés et force d'unité ;
- **combat cinématique** : modale animée affichant les deux dés, les scores détaillés et le verdict ;
- **cases spéciales** : bonus ATK, bonus DEF et pièges placés aléatoirement en zone centrale ;
- **actions spéciales** : progression vétéran (Soldat), charge (Cavalier), assaut lourd (Tank), défense passive ;
- **système de moral** : gagne ou perd des points selon les combats, octroie un bonus ATK à 4+/5 ;
- **bonus de capture en série** : capturer 2 cases en 6 tours consécutifs octroie +1 ATK ;
- **objectifs de jeu** : capturer un bonus, contrôler le centre, gagner un combat avec un Soldat ;
- **événements de partie** aléatoires tous les 3 tours (nouvelle case bonus, piège, boost moral) ;
- conditions de victoire double : domination territoriale (≥ 33 cases) ou élimination totale ;
- HUD complet : score, territoires, unités, chrono, phase ;
- interface responsive pensée d'abord pour PC : le plateau reste jouable sans scroll global ;
- minuteur de tour avec passage automatique si le temps expire ;
- journal de partie premium avec horodatage, icônes et types colorés ;
- sélecteur d'unité visuel quand plusieurs unités occupent la même case ;
- **modale de victoire enrichie** : statistiques de fin de partie, MVP, barres de territoire, pertes ;
- **historique des parties** : 20 dernières parties sauvegardées et consultables depuis le menu ;
- mini-onboarding au démarrage (aide contextuelle auto-fermable) ;
- tooltips au survol des boutons d'action ;
- règles illustrées avec tableau des unités ;
- animations visuelles (déplacement, combat, splash, bannière de tour) ;
- sons courts générés via la Web Audio API ;
- paramètres audio (effets + musique) accessibles depuis le menu et depuis la pause, puis sauvegardés ;
- sauvegarde locale automatique (localStorage) ;
- reprise de partie et réinitialisation.

## Technologies utilisées

- HTML5 sémantique ;
- CSS3 avec variables personnalisées, animations `@keyframes`, `prefers-reduced-motion` ;
- JavaScript ES6+ avec modules natifs (`import`/`export`), classes privées ;
- `localStorage` pour la sauvegarde locale et l'historique ;
- Web Audio API pour les sons simples.

Aucune bibliothèque externe ni framework n'est utilisé.

## Structure du projet

```text
conquete-des-territoires/
├── index.html
├── README.md
├── css/
│   ├── base.css          — variables globales, reset
│   ├── layout.css        — structure de la page, grille, HUD
│   ├── components.css    — menus, boutons, journal, modales, timer
│   ├── board.css         — plateau, cases, unités
│   └── animations.css    — keyframes et transitions
└── js/
    ├── main.js           — point d'entrée, orchestration UI/logique
    ├── config.js         — constantes partagées
    ├── state.js          — état global du jeu
    ├── core/
    │   ├── Game.js       — logique principale, phases, tours, événements, objectifs
    │   ├── Rules.js      — validation des mouvements et placements
    │   ├── Combat.js     — résolution des combats
    │   └── AI.js         — intelligence artificielle (Facile / Normal / Difficile)
    ├── models/
    │   ├── Player.js     — modèle joueur (territories, units, morale)
    │   ├── Unit.js       — modèle unité (type, force, position, bonus)
    │   └── Cell.js       — modèle case (owner, units, type)
    ├── services/
    │   ├── Logger.js     — journal de partie avec types et horodatage
    │   ├── AudioService.js — sons Web Audio API
    │   ├── StorageService.js — sauvegarde / chargement / historique localStorage
    │   └── TurnTimer.js  — minuteur de tour
    └── ui/
        ├── BoardView.js      — rendu du plateau, cases spéciales, brouillard de guerre
        ├── HudView.js        — HUD gauche/droit, timer, picker d'unités
        ├── MenuView.js       — menu principal, mode, difficulté, historique
        ├── PlacementView.js  — réserve drag & drop, phase de placement
        ├── ModalView.js      — modale générique (règles, confirmation)
        ├── CombatModal.js    — modale cinématique de combat
        ├── VictoryModal.js   — modale de victoire avec statistiques
        └── AnimationView.js  — splash, transitions, feedback visuel
```

## Lancement du projet

Le projet doit être lancé avec un serveur local (les modules ES6 ne fonctionnent pas en `file://`).

```bash
python3 -m http.server 8080
```

Puis ouvrir `http://localhost:8080/` dans un navigateur moderne.

On peut aussi utiliser **Live Server** dans VS Code.

## Règles du jeu

- Le plateau contient 8 lignes et 8 colonnes (64 cases).
- Avant la partie, chaque joueur choisit librement **5 unités** parmi :
  - Soldat (force 2, portée 1 case) — gagne +1 force après sa première victoire ;
  - Cavalier (force 1, portée 1–2 cases en ligne droite) — charge à 2 cases (+1 ATK) ;
  - Tank (force 3, portée 1 case) — assaut lourd tous les 3 tours (+1 ATK), tir à distance.
- La partie commence par un **lancer de dé** pour déterminer qui place en premier.
- Phase de placement : Joueur 1 dans les lignes 1-2, Joueur 2 dans les lignes 7-8 (drag & drop ou clic).
- Phase de jeu : chaque tour, le joueur sélectionne une unité, puis la déplace ou attaque.
- **Combat** : chaque camp lance un dé (1-6) + force de l'unité + bonus éventuels. Le score le plus haut gagne. Égalité = avantage défenseur.
- **Victoire** : contrôler ≥ 33 cases OU éliminer toutes les unités adverses.

## Niveaux de difficulté IA

| Difficulté | Comportement |
|---|---|
| Facile | 45 % d'actions aléatoires, sinon stratégie normale |
| Normal | Priorité : attaquer > capturer bonus > avancer |
| Difficile | Rush vers le centre, élimine les unités adverses en priorité |

## Architecture du code

L'application suit une séparation MVC simple :

- `core/` — logique métier pure (Game, Rules, Combat, AI) ;
- `models/` — objets de données (Player, Unit, Cell) ;
- `ui/` — vues et interactions DOM (BoardView, HudView, MenuView, PlacementView, ModalView, CombatModal, VictoryModal, AnimationView) ;
- `services/` — services transversaux (Logger, AudioService, StorageService, TurnTimer).

`Game.js` orchestre toutes les phases via des méthodes de classe ES6 (prototype partagé) et des méthodes privées (`#`) pour l'implémentation interne. `main.js` joue le rôle d'orchestrateur entre les vues, le moteur du jeu, l'IA, le timer, l'audio et la sauvegarde. Voir `docs/EXPLICATION_CODE.md` pour une explication détaillée des mécanismes ES6 utilisés.

## Sauvegarde locale

La partie est sauvegardée automatiquement dans `localStorage` après chaque action significative. Si une sauvegarde valide existe, le bouton **Reprendre la partie** s'affiche dans le menu. Les 20 dernières parties terminées sont conservées dans l'historique, accessible via le bouton **Historique**.

## Améliorations possibles

- IA plus avancée (Minimax, évaluation de position) ;
- multijoueur réseau (WebSockets) ;
- classement en ligne.
