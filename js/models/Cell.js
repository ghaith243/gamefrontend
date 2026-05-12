import { CELL_TYPES } from '../config.js';

export class Cell {
  /**
   * @param {number} row
   * @param {number} col
   * @param {string} type - Valeur de CELL_TYPES
   */
  constructor(row, col, type = CELL_TYPES.NEUTRAL) {
    this.row  = row;
    this.col  = col;
    this.type = type;

    /** @type {import('./Player.js').Player|null} */
    this.owner = null;

    /** @type {import('./Unit.js').Unit[]} */
    this.units = [];
  }

  get isEmpty() {
    return this.units.length === 0;
  }

  get isNeutral() {
    return this.owner === null;
  }

  get unit() {
    return this.units[0] ?? null;
  }

  addUnit(unit) {
    this.units.push(unit);
  }

  removeUnit(unit) {
    this.units = this.units.filter(current => current !== unit);
  }

  hasEnemyUnit(player) {
    return this.units.some(unit => unit.owner !== player);
  }

  getUnitsForPlayer(player) {
    return this.units.filter(unit => unit.owner === player);
  }
}
