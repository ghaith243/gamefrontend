import { GAME_PHASES } from './config.js';

const state = {
  /** @type {'menu'|'initiative'|'placement'|'playing'|'game-over'} */
  phase: GAME_PHASES.MENU,

  /** @type {'vs-ai'|'vs-player'|null} */
  mode: null,

  /** @type {number} */
  currentTurn: 1,

  /** @type {import('./models/Player.js').Player|null} */
  activePlayer: null,

  /** @type {import('./models/Player.js').Player[]} */
  players: [],

  /** @type {import('./models/Cell.js').Cell[][]} */
  board: [],

  /** @type {import('./models/Unit.js').Unit|null} */
  selectedUnit: null,

  /** @type {{row:number, col:number}[]} */
  validMoves: [],

  /** @type {{row:number, col:number}[]} */
  attackableCells: [],

  /** @type {{row:number, col:number}[]} */
  rangedAttackableCells: [],

  /** @type {import('./models/Player.js').Player|null} */
  winner: null,

  /** @type {number} */
  nextUnitId: 1,

  /** @type {Record<number, string[]>} */
  unitsToPlace: {},

  /** @type {{resolved:boolean, round:number, rolls: Record<number, number|null>, winnerId:number|null}} */
  initialRoll: {
    resolved: false,
    round: 1,
    rolls: {},
    winnerId: null,
  },

  /** Unités éliminées par joueur : { playerId: [{type, playerId}][] } */
  casualties: { 1: [], 2: [] },

  /** @type {boolean} */
  fogOfWar: false,
};

export default state;
