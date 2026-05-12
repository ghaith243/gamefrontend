/* ═══════════════════════════════════════════════════════════════
   CONFIG — Constantes globales du jeu
═══════════════════════════════════════════════════════════════ */

export const BOARD_SIZE = 8;

export const GAME_MODES = Object.freeze({
  VS_AI:     'vs-ai',
  VS_PLAYER: 'vs-player',
});

export const CELL_TYPES = Object.freeze({
  NEUTRAL:   'neutral',
  BONUS_ATK: 'bonus-atk',  // +1 ATK sur l'unité qui la prend
  BONUS_DEF: 'bonus-def',  // +1 DEF au combat
  TRAP:      'trap',       // -1 ATK prochain combat
});

export const SPECIAL_CELLS_CONFIG = Object.freeze({
  BONUS_ATK: 3,
  BONUS_DEF: 3,
  TRAP:      4,
  MIN_ROW:   2,  
  MAX_ROW:   5,
});

export const EVENT_TYPES = Object.freeze([
  {
    id:     'tactical-fog',
    name:   'Brouillard tactique',
    desc:   'La visibilité est réduite. Les troupes avancent avec prudence.',
    effect: null,
  },
  {
    id:     'resupply',
    name:   'Ravitaillement',
    desc:   'Un dépôt a été découvert ! Une case bonus attaque apparaît.',
    effect: 'addBonusAtk',
  },
  {
    id:     'unstable-terrain',
    name:   'Terrain instable',
    desc:   'Le sol se dérobe ! Un nouveau piège surgit sur le champ de bataille.',
    effect: 'addTrap',
  },
  {
    id:     'morale-boost',
    name:   'Moral renforcé',
    desc:   'Les troupes sont galvanisées ! Le joueur actif gagne +1 DEF au prochain combat.',
    effect: 'moraleBoost',
  },
]);

export const OBJECTIVES = Object.freeze([
  {
    id:         'capture-bonus',
    name:       'Pillard',
    desc:       'Capturer une case bonus',
    rewardDesc: '+1 ATK temporaire',
  },
  {
    id:         'win-soldier',
    name:       'Vétéran',
    desc:       'Remporter un combat avec un Soldat',
    rewardDesc: 'Prestige + +1 ATK permanent pour ce Soldat',
  },
  {
    id:         'control-center',
    name:       'Stratège',
    desc:       'Contrôler les 4 cases centrales (D4-E5)',
    rewardDesc: '+1 DEF pour toutes vos unités',
  },
]);

export const GAME_PHASES = Object.freeze({
  MENU:      'menu',
  INITIATIVE:'initiative',
  PLACEMENT: 'placement',
  PLAYING:   'playing',
  GAME_OVER: 'game-over',
});

export const UNIT_TYPES = Object.freeze({
  SOLDIER: 'soldier',
  CAVALRY: 'cavalry',
  TANK:    'tank',
});

export const UNIT_DEFINITIONS = Object.freeze({
  [UNIT_TYPES.SOLDIER]: {
    label: 'Soldat',
    symbol: 'S',
    strength: 2,
    maxMove: 1,
  },
  [UNIT_TYPES.CAVALRY]: {
    label: 'Cavalier',
    symbol: 'C',
    strength: 1,
    maxMove: 2,
  },
  [UNIT_TYPES.TANK]: {
    label: 'Tank',
    symbol: 'T',
    strength: 3,
    maxMove: 1,
  },
});

export const INITIAL_UNIT_QUEUE = Object.freeze([
  UNIT_TYPES.TANK,
  UNIT_TYPES.CAVALRY,
  UNIT_TYPES.SOLDIER,
  UNIT_TYPES.SOLDIER,
  UNIT_TYPES.SOLDIER,
]);

export const PLAYER_IDS = Object.freeze({
  ONE: 1,
  TWO: 2,
});

export const PLAYER_DEFAULTS = Object.freeze([
  { id: PLAYER_IDS.ONE, name: 'Joueur 1', cssClass: 'player-one', isAI: false },
  { id: PLAYER_IDS.TWO, name: 'Joueur 2', cssClass: 'player-two', isAI: false },
]);

export const SPLASH_DURATION_MS = 2000;
export const TURN_DURATION_SECONDS = 20;
export const ARMY_SIZE = 5;

export const START_ZONES = Object.freeze({
  [PLAYER_IDS.ONE]: { minRow: 0, maxRow: 1 },
  [PLAYER_IDS.TWO]: { minRow: 6, maxRow: 7 },
});
