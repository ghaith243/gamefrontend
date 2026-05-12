import { CELL_TYPES, UNIT_TYPES } from '../config.js';
import { getAttackableCells, getRangedAttackTargets, getValidMoves, isValidPlacement } from './Rules.js';

const PLACEMENT_PLAN = Object.freeze({
  [UNIT_TYPES.TANK]: [
    { row: 6, col: 3 },
    { row: 6, col: 4 },
  ],
  [UNIT_TYPES.CAVALRY]: [
    { row: 7, col: 3 },
    { row: 7, col: 4 },
  ],
  [UNIT_TYPES.SOLDIER]: [
    { row: 6, col: 2 },
    { row: 6, col: 5 },
    { row: 7, col: 2 },
    { row: 7, col: 5 },
    { row: 6, col: 3 },
  ],
});

// Cases du centre stratégique
const CENTER_CELLS = new Set(['3:3', '3:4', '4:3', '4:4']);

export class AI {
  #difficulty = 'normal';

  /** @param {'easy'|'normal'|'hard'} difficulty */
  setDifficulty(difficulty) {
    if (difficulty === 'easy' || difficulty === 'hard') {
      this.#difficulty = difficulty;
    } else {
      this.#difficulty = 'normal';
    }
  }

  /**
   * Choisit automatiquement une composition d'armée pour le PC.
   * @param {'easy'|'normal'|'hard'} [difficulty]
   * @returns {string[]}
   */
  chooseArmy(difficulty = 'normal') {
    if (difficulty === 'easy') {
      return [
        UNIT_TYPES.SOLDIER,
        UNIT_TYPES.SOLDIER,
        UNIT_TYPES.SOLDIER,
        UNIT_TYPES.CAVALRY,
        UNIT_TYPES.TANK,
      ];
    }
    if (difficulty === 'hard') {
      // Maximum offensif : 3 Tanks + 2 Cavaliers
      return [
        UNIT_TYPES.TANK,
        UNIT_TYPES.TANK,
        UNIT_TYPES.TANK,
        UNIT_TYPES.CAVALRY,
        UNIT_TYPES.CAVALRY,
      ];
    }
    // Normal : 2 Tanks + 1 Cavalier + 2 Soldats
    return [
      UNIT_TYPES.TANK,
      UNIT_TYPES.TANK,
      UNIT_TYPES.CAVALRY,
      UNIT_TYPES.SOLDIER,
      UNIT_TYPES.SOLDIER,
    ];
  }

  /**
   * Choisit une case valide pour placer la prochaine unité.
   * @param {ReturnType<import('./Game.js').Game['getSnapshot']>} snapshot
   * @param {import('../models/Player.js').Player} player
   * @returns {{row:number, col:number}|null}
   */
  choosePlacement(snapshot, player) {
    const nextType = snapshot.nextUnitType;
    const preferredCells = PLACEMENT_PLAN[nextType] ?? [];
    const board = snapshot.board;
    const allValidCells = this.#getAllCells(board)
      .filter(({ row, col }) => isValidPlacement(player.id, row, col));

    const candidates = [...preferredCells, ...allValidCells];
    return candidates.find(({ row, col }) =>
      isValidPlacement(player.id, row, col) && (board[row]?.[col]?.units.length ?? 0) === 0
    ) ?? candidates.find(({ row, col }) =>
      isValidPlacement(player.id, row, col)
    ) ?? null;
  }

  /**
   * Choisit une action selon les priorités et la difficulté.
   * @param {ReturnType<import('./Game.js').Game['getSnapshot']>} snapshot
   * @param {import('../models/Player.js').Player} player
   * @returns {{type:'attack'|'ranged-attack'|'move'|'pass', unit?:import('../models/Unit.js').Unit, target?:{row:number,col:number}}}
   */
  chooseAction(snapshot, player) {
    if (this.#difficulty === 'easy' && Math.random() < 0.45) {
      return this.#randomAction(snapshot, player);
    }

    if (this.#difficulty === 'hard') {
      return this.#hardAction(snapshot, player);
    }

    // Normal
    const attack = this.findAttackOptions(snapshot, player)[0];
    if (attack) return { type: 'attack', unit: attack.unit, target: attack.target };

    const rangedAttack = this.findRangedAttackOptions(snapshot, player)[0];
    if (rangedAttack) return { type: 'ranged-attack', unit: rangedAttack.unit, target: rangedAttack.target };

    const bonusCapture = this.findMoveOptions(
      snapshot, player,
      cell => cell.owner !== player && cell.type === CELL_TYPES.BONUS_ATK,
    )[0];
    if (bonusCapture) return { type: 'move', unit: bonusCapture.unit, target: bonusCapture.target };

    const capture = this.findMoveOptions(
      snapshot, player,
      cell => cell.owner !== player && cell.type !== CELL_TYPES.TRAP,
    )[0];
    if (capture) return { type: 'move', unit: capture.unit, target: capture.target };

    const advance = this.findMoveOptions(
      snapshot, player,
      cell => cell.type !== CELL_TYPES.TRAP,
    )[0];
    if (advance) return { type: 'move', unit: advance.unit, target: advance.target };

    return { type: 'pass' };
  }

  // ── Hard ────────────────────────────────────────────────────────

  #hardAction(snapshot, player) {
    // 1. Attaques favorables (force attaquant ≥ force défenseur — bon ratio)
    const favorableAttack = this.findAttackOptions(snapshot, player)
      .find(a => a.unit.strength >= a.targetStrength);
    if (favorableAttack) return { type: 'attack', unit: favorableAttack.unit, target: favorableAttack.target };

    // 2. Tir à distance Tank (aucun risque pour l'attaquant)
    const rangedAttack = this.findRangedAttackOptions(snapshot, player)[0];
    if (rangedAttack) return { type: 'ranged-attack', unit: rangedAttack.unit, target: rangedAttack.target };

    // 3. Toute attaque (même défavorable — agressivité maximale)
    const anyAttack = this.findAttackOptions(snapshot, player)[0];
    if (anyAttack) return { type: 'attack', unit: anyAttack.unit, target: anyAttack.target };

    // 4. Capture d'une case Bonus ATK (amplifie le prochain combat)
    const bonusAtk = this.findMoveOptions(snapshot, player,
      cell => cell.owner !== player && cell.type === CELL_TYPES.BONUS_ATK,
      true,
    )[0];
    if (bonusAtk) return { type: 'move', unit: bonusAtk.unit, target: bonusAtk.target };

    // 5. Rush centre (cases [3-4][3-4])
    const centerRush = this.findMoveOptions(snapshot, player,
      cell => CENTER_CELLS.has(`${cell.row}:${cell.col}`) && cell.owner !== player && cell.type !== CELL_TYPES.TRAP,
      true,
    )[0];
    if (centerRush) return { type: 'move', unit: centerRush.unit, target: centerRush.target };

    // 6. Capture Bonus DEF
    const bonusDef = this.findMoveOptions(snapshot, player,
      cell => cell.owner !== player && cell.type === CELL_TYPES.BONUS_DEF,
      true,
    )[0];
    if (bonusDef) return { type: 'move', unit: bonusDef.unit, target: bonusDef.target };

    // 7. Toute capture (hors piège)
    const capture = this.findMoveOptions(snapshot, player,
      cell => cell.owner !== player && cell.type !== CELL_TYPES.TRAP,
      true,
    )[0];
    if (capture) return { type: 'move', unit: capture.unit, target: capture.target };

    // 8. Avancer (hors piège)
    const advance = this.findMoveOptions(snapshot, player,
      cell => cell.type !== CELL_TYPES.TRAP,
      true,
    )[0];
    if (advance) return { type: 'move', unit: advance.unit, target: advance.target };

    return { type: 'pass' };
  }

  // ── Helpers ─────────────────────────────────────────────────────

  #randomAction(snapshot, player) {
    const attacks = this.findAttackOptions(snapshot, player).map(a => ({ ...a, type: 'attack' }));
    const ranged  = this.findRangedAttackOptions(snapshot, player).map(r => ({ ...r, type: 'ranged-attack' }));
    const moves   = this.findMoveOptions(snapshot, player).map(m => ({ ...m, type: 'move' }));
    const pool    = [...attacks, ...ranged, ...moves];
    if (pool.length === 0) return { type: 'pass' };
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return { type: chosen.type, unit: chosen.unit, target: chosen.target };
  }

  /**
   * @param {ReturnType<import('./Game.js').Game['getSnapshot']>} snapshot
   * @param {import('../models/Player.js').Player} player
   * @returns {{unit: import('../models/Unit.js').Unit, target: {row:number,col:number}}[]}
   */
  findRangedAttackOptions(snapshot, player) {
    return this.#getPlayableUnits(player)
      .filter(unit => unit.type === UNIT_TYPES.TANK)
      .flatMap(unit => getRangedAttackTargets(snapshot.board, unit).map(target => ({ unit, target })));
  }

  /**
   * @param {ReturnType<import('./Game.js').Game['getSnapshot']>} snapshot
   * @param {import('../models/Player.js').Player} player
   */
  findAttackOptions(snapshot, player) {
    return this.#getPlayableUnits(player)
      .flatMap(unit => getAttackableCells(snapshot.board, unit).map(target => {
        const defendingEnemy = snapshot.board[target.row][target.col].units
          .filter(candidate => candidate.owner !== player)
          .sort((a, b) => b.strength - a.strength)[0];

        return { unit, target, targetStrength: defendingEnemy?.strength ?? 0 };
      }))
      .sort((a, b) => b.unit.strength - a.unit.strength || a.targetStrength - b.targetStrength);
  }

  /**
   * @param {ReturnType<import('./Game.js').Game['getSnapshot']>} snapshot
   * @param {import('../models/Player.js').Player} player
   * @param {(cell: import('../models/Cell.js').Cell) => boolean} [filterCell]
   * @param {boolean} [hardScore]
   */
  findMoveOptions(snapshot, player, filterCell = () => true, hardScore = false) {
    return this.#getPlayableUnits(player)
      .flatMap(unit => getValidMoves(snapshot.board, unit)
        .filter(target => filterCell(snapshot.board[target.row][target.col]))
        .map(target => ({
          unit,
          target,
          score: hardScore
            ? this.#hardScoreMoveTarget(snapshot.board[target.row][target.col], player)
            : this.#scoreMoveTarget(snapshot.board[target.row][target.col]),
        })))
      .sort((a, b) => b.score - a.score || a.target.row - b.target.row);
  }

  #scoreMoveTarget(cell) {
    if (cell.type === CELL_TYPES.BONUS_ATK) return 2;
    if (cell.type === CELL_TYPES.BONUS_DEF) return 1;
    if (cell.type === CELL_TYPES.TRAP) return -2;
    return 0;
  }

  #hardScoreMoveTarget(cell, player) {
    let score = 0;
    if (CENTER_CELLS.has(`${cell.row}:${cell.col}`)) score += 4;
    if (cell.type === CELL_TYPES.BONUS_ATK) score += 3;
    if (cell.type === CELL_TYPES.BONUS_DEF) score += 2;
    if (cell.type === CELL_TYPES.TRAP) return -99;
    if (cell.owner !== player) score += 1;
    return score;
  }

  #getPlayableUnits(player) {
    const seenCells = new Set();
    return player.units.filter(unit => {
      const key = `${unit.row}:${unit.col}`;
      if (unit.hasMoved || seenCells.has(key)) return false;
      seenCells.add(key);
      return true;
    });
  }

  #getAllCells(board) {
    return board.flatMap(row => row.map(cell => ({ row: cell.row, col: cell.col })));
  }
}
