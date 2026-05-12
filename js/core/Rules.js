import { BOARD_SIZE, START_ZONES, UNIT_TYPES } from '../config.js';

/**
 * Retourne toutes les cases valides pour le placement d'un joueur.
 * @param {number} playerId
 * @returns {{row:number, col:number}[]}
 */
export function getValidPlacementCells(playerId) {
  const zone = START_ZONES[playerId];
  if (!zone) return [];
  const cells = [];
  for (let row = zone.minRow; row <= zone.maxRow; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      cells.push({ row, col });
    }
  }
  return cells;
}

/**
 * Vérifie si un Tank peut effectuer une attaque à distance vers une case cible.
 * Distance max 2, ligne droite, sans saut par-dessus une unité intermédiaire.
 * @param {import('../models/Cell.js').Cell[][]} board
 * @param {import('../models/Unit.js').Unit} attacker
 * @param {{row:number, col:number}} target
 * @returns {boolean}
 */
export function canRangedAttack(board, attacker, target) {
  if (!attacker || attacker.hasMoved || attacker.type !== UNIT_TYPES.TANK) return false;
  if (!isInBounds(target.row, target.col)) return false;

  const rowDist = Math.abs(target.row - attacker.row);
  const colDist = Math.abs(target.col - attacker.col);
  if (rowDist !== 0 && colDist !== 0) return false;

  const distance = rowDist + colDist;
  if (distance < 2 || distance > 2) return false;

  if (!board[target.row][target.col].hasEnemyUnit(attacker.owner)) return false;

  const midRow = (attacker.row + target.row) / 2;
  const midCol = (attacker.col + target.col) / 2;
  return (board[midRow]?.[midCol]?.units.length ?? 0) === 0;
}

/**
 * Retourne les cases ennemies attaquables à distance (2 cases) par un Tank.
 * @param {import('../models/Cell.js').Cell[][]} board
 * @param {import('../models/Unit.js').Unit} unit
 * @returns {{row:number, col:number}[]}
 */
export function getRangedAttackTargets(board, unit) {
  if (unit.type !== UNIT_TYPES.TANK) return [];
  const targets = [];
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const r = unit.row + dr * 2;
    const c = unit.col + dc * 2;
    if (canRangedAttack(board, unit, { row: r, col: c })) {
      targets.push({ row: r, col: c });
    }
  }
  return targets;
}

/**
 * Vérifie si une case cible est dans les limites du plateau.
 * @param {number} row
 * @param {number} col
 * @returns {boolean}
 */
export function isInBounds(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

/**
 * Retourne les cases adjacentes (haut, bas, gauche, droite).
 * @param {number} row
 * @param {number} col
 * @returns {{row:number, col:number}[]}
 */
export function getAdjacentCoords(row, col) {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row,          col: col - 1 },
    { row,          col: col + 1 },
  ].filter(({ row: r, col: c }) => isInBounds(r, c));
}

/**
 * Vérifie si une case appartient à la zone de départ d'un joueur.
 * @param {number} playerId
 * @param {number} row
 * @param {number} col
 * @returns {boolean}
 */
export function isValidPlacement(playerId, row, col) {
  const zone = START_ZONES[playerId];
  return Boolean(zone) && isInBounds(row, col) && row >= zone.minRow && row <= zone.maxRow;
}

/**
 * Détermine si une unité peut se déplacer vers une case cible.
 * @param {import('../models/Cell.js').Cell[][]} board
 * @param {{row:number, col:number}} _from
 * @param {{row:number, col:number}} _to
 * @param {import('../models/Player.js').Player} _activePlayer
 * @param {import('../models/Unit.js').Unit|null} [movingUnit]
 * @returns {boolean}
 */
export function isValidMove(board, from, to, activePlayer, movingUnit = null) {
  const unit = movingUnit ?? board[from.row]?.[from.col]
    ?.getUnitsForPlayer(activePlayer)
    .find(current => !current.hasMoved);
  if (!unit || unit.owner !== activePlayer || unit.hasMoved) return false;
  if (unit.row !== from.row || unit.col !== from.col) return false;
  if (!isInBounds(to.row, to.col)) return false;

  const targetCell = board[to.row][to.col];
  if (targetCell.hasEnemyUnit(activePlayer)) return false;

  return canUnitReach(unit, from, to, board);
}

/**
 * Vérifie si une unité peut atteindre une case selon son type.
 * Le Cavalier peut se déplacer de 1 ou 2 cases en ligne droite, mais ne peut
 * pas sauter par-dessus une unité occupant la case intermédiaire.
 * @param {import('../models/Unit.js').Unit} unit
 * @param {{row:number, col:number}} from
 * @param {{row:number, col:number}} to
 * @param {import('../models/Cell.js').Cell[][]|null} [board]
 * @returns {boolean}
 */
export function canUnitReach(unit, from, to, board = null) {
  const rowDistance = Math.abs(to.row - from.row);
  const colDistance = Math.abs(to.col - from.col);
  const isStraight = (rowDistance === 0 && colDistance > 0) || (colDistance === 0 && rowDistance > 0);

  if (!isStraight) return false;

  const distance = rowDistance + colDistance;

  if (unit.type === UNIT_TYPES.CAVALRY) {
    if (distance === 1) return true;
    if (distance === 2) {
      if (board !== null) {
        const midRow = (from.row + to.row) / 2;
        const midCol = (from.col + to.col) / 2;
        const midCell = board[midRow]?.[midCol];
        if (midCell && midCell.units.length > 0) return false;
      }
      return true;
    }
    return false;
  }

  return distance === 1;
}

/**
 * Retourne les cases valides pour une unité donnée.
 * @param {import('../models/Cell.js').Cell[][]} board
 * @param {import('../models/Unit.js').Unit} unit
 * @returns {{row:number, col:number}[]}
 */
export function getValidMoves(board, unit) {
  const candidates = [];
  const maxDistance = unit.type === UNIT_TYPES.CAVALRY ? 2 : 1;

  for (let distance = 1; distance <= maxDistance; distance++) {
    candidates.push(
      { row: unit.row - distance, col: unit.col },
      { row: unit.row + distance, col: unit.col },
      { row: unit.row, col: unit.col - distance },
      { row: unit.row, col: unit.col + distance },
    );
  }

  return candidates.filter(to => isValidMove(
    board,
    { row: unit.row, col: unit.col },
    to,
    unit.owner,
    unit,
  ));
}

/**
 * Détermine si une unité peut attaquer une case cible.
 * @param {import('../models/Cell.js').Cell[][]} board
 * @param {import('../models/Unit.js').Unit} attacker
 * @param {{row:number, col:number}} target
 * @returns {boolean}
 */
export function canAttack(board, attacker, target) {
  if (!attacker || attacker.hasMoved || !isInBounds(target.row, target.col)) return false;
  if (!isAdjacent(attacker.row, attacker.col, target.row, target.col)) return false;

  return board[target.row][target.col].hasEnemyUnit(attacker.owner);
}

/**
 * Retourne les cases ennemies adjacentes qu'une unité peut attaquer.
 * @param {import('../models/Cell.js').Cell[][]} board
 * @param {import('../models/Unit.js').Unit} unit
 * @returns {{row:number, col:number}[]}
 */
export function getAttackableCells(board, unit) {
  return getAdjacentCoords(unit.row, unit.col)
    .filter(target => canAttack(board, unit, target));
}

/**
 * Vérifie l'adjacence horizontale ou verticale.
 * @param {number} fromRow
 * @param {number} fromCol
 * @param {number} toRow
 * @param {number} toCol
 * @returns {boolean}
 */
export function isAdjacent(fromRow, fromCol, toRow, toCol) {
  const rowDistance = Math.abs(toRow - fromRow);
  const colDistance = Math.abs(toCol - fromCol);
  return rowDistance + colDistance === 1;
}

/**
 * Vérifie si un joueur remplit la condition de victoire.
 * @param {import('../models/Player.js').Player} player
 * @param {number} totalCells
 * @returns {boolean}
 */
export function hasWon(player, totalCells) {
  return player.territories >= Math.floor(totalCells / 2) + 1;
}
