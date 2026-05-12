/* ═══════════════════════════════════════════════════════════════
   Player — Représente un joueur humain ou IA
═══════════════════════════════════════════════════════════════ */

export class Player {
  /**
   * @param {number}  id       - Identifiant unique (1 ou 2)
   * @param {string}  name     - Nom affiché
   * @param {string}  cssClass - Classe CSS ('player-one' | 'player-two')
   * @param {boolean} isAI     - Vrai si contrôlé par l'IA
   */
  constructor(id, name, cssClass, isAI = false) {
    this.id       = id;
    this.name     = name;
    this.cssClass = cssClass;
    this.isAI     = isAI;

    /** @type {import('./Unit.js').Unit[]} */
    this.units          = [];
    this.territories    = 0;
    this.morale         = 3;
    /** @type {number[]} Tours où le joueur a capturé une case ennemie (fenêtre streak) */
    this.captureHistory = [];
  }

  addUnit(unit) {
    this.units.push(unit);
  }

  removeUnit(unit) {
    this.units = this.units.filter(u => u !== unit);
  }

  get unitCount() {
    return this.units.length;
  }
}
