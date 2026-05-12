/**
 * @typedef {Object} CombatResult
 * @property {number} attackerRoll
 * @property {number} defenderRoll
 * @property {number} attackerPower
 * @property {number} defenderPower
 * @property {number} attackerBonus
 * @property {number} defenderBonus
 * @property {number} attackerScore
 * @property {number} defenderScore
 * @property {'attacker'|'defender'} winner
 * @property {boolean} isTie
 */

/**
 * Résout un combat entre deux unités.
 * @param {import('../models/Unit.js').Unit} attacker
 * @param {import('../models/Unit.js').Unit} defender
 * @param {number} [attackerBonus=0]
 * @param {number} [defenderBonus=0]
 * @returns {CombatResult}
 */
export function resolveCombat(attacker, defender, attackerBonus = 0, defenderBonus = 0, ranged = false) {
  const attackerRoll  = rollDie();
  const defenderRoll  = rollDie();
  const rangedPenalty = ranged ? -1 : 0;
  const attackerScore = attackerRoll + attacker.strength + attackerBonus + rangedPenalty;
  const defenderScore = defenderRoll + defender.strength + defenderBonus;

  return {
    attackerRoll,
    defenderRoll,
    attackerPower: attacker.strength,
    defenderPower: defender.strength,
    attackerBonus,
    defenderBonus,
    rangedPenalty,
    attackerScore,
    defenderScore,
    winner: attackerScore > defenderScore ? 'attacker' : 'defender',
    isTie: attackerScore === defenderScore,
    ranged,
  };
}

function rollDie() {
  return Math.floor(Math.random() * 6) + 1;
}
