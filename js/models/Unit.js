import { UNIT_DEFINITIONS, UNIT_TYPES } from '../config.js';

export class Unit {
  /**
   * @param {import('./Player.js').Player} owner
   * @param {string} type
   * @param {number} row
   * @param {number} col
   */
  constructor(owner, type = UNIT_TYPES.SOLDIER, row, col) {
    const definition = UNIT_DEFINITIONS[type] ?? UNIT_DEFINITIONS[UNIT_TYPES.SOLDIER];

    this.owner    = owner;
    this.type     = type;
    this.label    = definition.label;
    this.symbol   = definition.symbol;
    this.row      = row;
    this.col      = col;
    this.strength = definition.strength;
    this.maxMove  = definition.maxMove;
    this.hasMoved = false;

    // ── Bonus temporaires ──────────────────────────────────────
    this.bonusAtk          = 0;     // bonus/malus ATK pour le prochain combat (négatif = malus piège)
    this.bonusDef          = 0;     // bonus DEF pour le prochain combat (quand l'unité défend)
    // ── Actions spéciales ─────────────────────────────────────
    this.isDefending       = false; // Toutes unités : position défensive → +1 DEF jusqu'au prochain combat
    this.chargeReady       = false; // Cavalier : a bougé de 2 cases → charge prête
    this.actionCount       = 0;     // Tank : compteur total d'actions (moves + attacks)
    this.heavyAssaultReady = false; // Tank : assaut lourd disponible (toutes les 3 actions)
  }

  moveTo(row, col) {
    this.row      = row;
    this.col      = col;
    this.hasMoved = true;
  }

  resetTurn() {
    this.hasMoved = false;
    if (this.isDefending) {
      this.bonusDef = Math.max(0, this.bonusDef - 1);
      this.isDefending = false;
    }
  }
}
