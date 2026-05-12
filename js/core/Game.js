import { Player }          from '../models/Player.js';
import { Unit }            from '../models/Unit.js';
import { Cell }            from '../models/Cell.js';
import {
  BOARD_SIZE, CELL_TYPES, GAME_MODES, GAME_PHASES, INITIAL_UNIT_QUEUE,
  PLAYER_DEFAULTS, SPECIAL_CELLS_CONFIG, EVENT_TYPES, UNIT_TYPES,
} from '../config.js';
import { canAttack, canRangedAttack, getAttackableCells, getRangedAttackTargets, getValidMoves, hasWon, isValidMove, isValidPlacement } from './Rules.js';
import { resolveCombat } from './Combat.js';
import state               from '../state.js';

export class Game {
  /**
   * @param {string} mode - Valeur de GAME_MODES
   */
  constructor(mode) {
    this.mode = mode;
  }

  /**
   * @param {Record<number, string[]>|null} [playerCompositions]
   */
  start(playerCompositions = null, options = {}) {
    this.#initPlayers(options.playerNames ?? {});
    this.#initBoard();
    this.#initSpecialCells();

    // On réinitialise tout l'état commun ici pour repartir proprement à chaque nouvelle partie.
    state.phase = GAME_PHASES.INITIATIVE;
    state.mode = this.mode;
    state.currentTurn = 1;
    state.activePlayer = null;
    state.selectedUnit = null;
    state.validMoves = [];
    state.attackableCells = [];
    state.rangedAttackableCells  = [];
    state.winner  = null;
    state.nextUnitId = 1;
    state.objectivesCompleted = {};
    state.lastEventTurn = 0;
    state.pendingEvent = null;
    state.casualties = { 1: [], 2: [] };
    state.fogOfWar = options.fogOfWar ?? false;
    state.unitsToPlace = Object.fromEntries(
      state.players.map(player => [
        player.id,
        playerCompositions?.[player.id]
          ? [...playerCompositions[player.id]]
          : [...INITIAL_UNIT_QUEUE],
      ])
    );
    state.initialRoll = {
      resolved: false,
      round: 1,
      rolls: Object.fromEntries(state.players.map(player => [player.id, null])),
      winnerId: null,
    };
  }

  rollInitiative() {
    if (state.phase !== GAME_PHASES.INITIATIVE) {
      return { ok: false, message: 'Le lancer de dé initial est déjà résolu.' };
    }

    const [playerOne, playerTwo] = state.players;
    const playerOneRoll = this.#rollDie();
    const playerTwoRoll = this.#rollDie();
    const isTie = playerOneRoll === playerTwoRoll;

    state.initialRoll.rolls = {
      [playerOne.id]: playerOneRoll,
      [playerTwo.id]: playerTwoRoll,
    };

    if (isTie) {
      state.initialRoll.round += 1;
      return {
        ok: true,
        type: 'initiative-tie',
        rolls: state.initialRoll.rolls,
        winner: null,
        message: `Égalité ${playerOneRoll} - ${playerTwoRoll}. Relance des dés.`,
      };
    }

    const winner = playerOneRoll > playerTwoRoll ? playerOne : playerTwo;
    state.initialRoll.resolved = true;
    state.initialRoll.winnerId = winner.id;
    state.phase = GAME_PHASES.PLACEMENT;
    state.activePlayer = winner;

    return {
      ok: true,
      type: 'initiative',
      rolls: state.initialRoll.rolls,
      winner,
      message: `${winner.name} commence la partie.`,
    };
  }

  /** @returns {{ event: import('../config.js').EVENT_TYPES[0]|null }} */
  nextTurn() {
    if (state.phase === GAME_PHASES.GAME_OVER) return {};

    if (state.phase !== GAME_PHASES.PLACEMENT) state.currentTurn++;
    state.activePlayer           = this.#getNextPlayer();
    state.selectedUnit           = null;
    state.validMoves             = [];
    state.attackableCells        = [];
    state.rangedAttackableCells  = [];

    if (state.phase === GAME_PHASES.PLAYING) {
      state.activePlayer.units.forEach(unit => unit.resetTurn());
    }

    state.pendingEvent = null;
    const event = this.#checkEvent();
    return { event };
  }

  /**
   * @param {number} row
   * @param {number} col
   * @returns {{ok:boolean, message:string, type?:string}}
   */
  placeNextUnit(row, col, requestedType = null) {
    if (state.phase !== GAME_PHASES.PLACEMENT) {
      return { ok: false, message: 'La phase de placement est terminée.' };
    }

    const queue = state.unitsToPlace[state.activePlayer.id] ?? [];

    let unitType;
    let queueIdx;
    if (requestedType !== null) {
      queueIdx = queue.indexOf(requestedType);
      if (queueIdx === -1) return { ok: false, message: `Type d'unité non disponible dans la réserve` };
      unitType = requestedType;
    } else {
      if (!queue[0]) return { ok: false, message: 'Toutes les unités de ce joueur sont déjà placées' };
      unitType = queue[0];
      queueIdx = 0;
    }

    if (!isValidPlacement(state.activePlayer.id, row, col)) {
      return { ok: false, message: `${state.activePlayer.name} doit placer dans sa zone de départ` };
    }

    const unit = new Unit(state.activePlayer, unitType, row, col);
    unit.id = state.nextUnitId++;
    const cell = state.board[row][col];
    // Une case peut contenir plusieurs unités : on ajoute donc l'unité dans la pile de la case.
    state.activePlayer.addUnit(unit);
    cell.addUnit(unit);
    this.#claimCell(cell, state.activePlayer);
    queue.splice(queueIdx, 1);

    const message = `${state.activePlayer.name} place ${unit.label} en ${this.#formatCoord(row, col)}.`;
    if (this.#isPlacementComplete()) {
      this.#startPlayingPhase();
      return { ok: true, message, type: 'placement-complete' };
    }

    this.nextTurn();
    return { ok: true, message, type: 'placement' };
  }

  /**
   * @param {number} row
   * @param {number} col
   * @returns {{ok:boolean, message:string}}
   */
  selectUnit(row, col) {
    if (state.phase !== GAME_PHASES.PLAYING) {
      return { ok: false, message: 'La sélection sera disponible après le placement.' };
    }

    const ownUnits = state.board[row][col].getUnitsForPlayer(state.activePlayer);
    if (ownUnits.length === 0) return { ok: false, message: 'Aucune unité du joueur actif sur cette case.' };
    const availableUnits = ownUnits.filter(candidate => !candidate.hasMoved);
    if (availableUnits.length === 0) {
      return { ok: false, message: 'Toutes les unités de cette case ont déjà joué pendant ce tour.' };
    }

    let unit = availableUnits[0];
    if (
      state.selectedUnit
      && state.selectedUnit.row === row
      && state.selectedUnit.col === col
      && availableUnits.length > 1
    ) {
      // Sur une pile, un nouveau clic fait tourner la sélection entre les unités encore jouables.
      const currentIndex = availableUnits.findIndex(candidate => candidate === state.selectedUnit);
      const nextIndex = currentIndex >= 0
        ? (currentIndex + 1) % availableUnits.length
        : 0;
      unit = availableUnits[nextIndex];
    }

    state.selectedUnit           = unit;
    state.validMoves             = getValidMoves(state.board, unit);
    state.attackableCells        = getAttackableCells(state.board, unit);
    state.rangedAttackableCells  = getRangedAttackTargets(state.board, unit);
    return {
      ok: true,
      message: `${state.activePlayer.name} sélectionne ${unit.label} en ${this.#formatCoord(row, col)}.`,
    };
  }

  /**
   * @param {number} row
   * @param {number} col
   * @returns {{ok:boolean, message:string, type?:string, event?:object|null}}
   */
  moveSelectedUnit(row, col) {
    const unit = state.selectedUnit;
    if (!unit) return { ok: false, message: 'Sélectionnez une unité avant de déplacer.' };

    const targetCell = state.board[row][col];
    if (targetCell.hasEnemyUnit(state.activePlayer)) {
      return { ok: false, message: 'Attaque refusée : cible ennemie adjacente requise.', type: 'combat' };
    }

    if (!isValidMove(state.board, { row: unit.row, col: unit.col }, { row, col }, state.activePlayer, unit)) {
      return { ok: false, message: 'Déplacement refusé.' };
    }

    const distance = Math.abs(row - unit.row) + Math.abs(col - unit.col);

    const fromLabel = this.#formatCoord(unit.row, unit.col);
    const fromCell  = state.board[unit.row][unit.col];
    fromCell.removeUnit(unit);
    unit.moveTo(row, col);
    targetCell.addUnit(unit);
    // Le déplacement donne le contrôle de la case au joueur actif.
    this.#claimCell(targetCell, state.activePlayer);

    const msgs    = [];
    const effects = [];

    if (targetCell.type === CELL_TYPES.TRAP) {
      unit.bonusAtk -= 1;
      msgs.push('Piège ! -1 ATK au prochain combat.');
      effects.push('trap');
    } else if (targetCell.type === CELL_TYPES.BONUS_ATK) {
      unit.bonusAtk += 1;
      msgs.push('+1 ATK pour le prochain combat.');
      effects.push('bonus');
      this.#markObjective('capture-bonus', state.activePlayer, unit);
    }

    if (unit.type === UNIT_TYPES.CAVALRY && distance === 2) {
      unit.chargeReady = true;
      msgs.push('Charge prête ! +1 ATK au prochain combat.');
      effects.push('ability');
    }

    if (unit.type === UNIT_TYPES.TANK) {
      unit.actionCount++;
      if (unit.actionCount % 3 === 0) {
        unit.heavyAssaultReady = true;
        msgs.push('Assaut lourd disponible ! +1 ATK.');
        effects.push('ability');
      }
    }

    this.#clearSelection();

    this.#checkObjectives();

    const baseMsg = `${state.activePlayer.name} déplace ${unit.label} de ${fromLabel} vers ${this.#formatCoord(row, col)}.`;
    const message = msgs.length > 0 ? `${baseMsg} ${msgs.join(' ')}` : baseMsg;

    const winner = this.#checkVictory();
    if (winner) {
      this.#endGame(winner);
      return { ok: true, message, type: 'game-over', winner, effects };
    }

    const { event } = this.nextTurn();
    return { ok: true, message, type: 'move', event: event ?? null, effects };
  }

  /**
   * @param {number} row
   * @param {number} col
   * @returns {{ok:boolean, message:string, type?:string, combat?:import('./Combat.js').CombatResult, winner?:import('../models/Player.js').Player|null, event?:object|null}}
   */
  attackSelectedUnit(row, col) {
    const attacker = state.selectedUnit;
    if (state.phase !== GAME_PHASES.PLAYING) {
      return { ok: false, message: 'Le combat est disponible pendant la phase de jeu.' };
    }
    if (!attacker) return { ok: false, message: "Sélectionnez une unité avant d'attaquer." };
    if (!canAttack(state.board, attacker, { row, col })) {
      return { ok: false, message: 'Attaque refusée : cible ennemie adjacente requise.' };
    }

    const targetCell = state.board[row][col];
    // Si plusieurs ennemis sont présents, on défend avec l'unité la plus forte.
    const defender   = this.#chooseDefender(targetCell);
    if (!defender) return { ok: false, message: 'Aucune unité ennemie à attaquer.' };

    const { attackerBonus, defenderBonus, hadStreak } = this.#computeAttackBonuses(attacker, defender, targetCell, true);
    const combat = resolveCombat(attacker, defender, attackerBonus, defenderBonus);
    this.#resetCombatBonuses(attacker, defender, hadStreak);

    if (attacker.type === UNIT_TYPES.TANK) {
      attacker.actionCount++;
      if (attacker.actionCount % 3 === 0) attacker.heavyAssaultReady = true;
    }

    const attackerCell = state.board[attacker.row][attacker.col];
    let consequence;

    if (combat.winner === 'attacker') {
      targetCell.removeUnit(defender);
      defender.owner.removeUnit(defender);
      this.#recordCasualty(defender);
      consequence = `${defender.label} est éliminé.`;
      this.#updateMorale(attacker.owner, 'win');
      this.#updateMorale(defender.owner, 'loss');

      this.#checkObjectiveSoldierWin(attacker);

      if (!targetCell.hasEnemyUnit(attacker.owner)) {
        attackerCell.removeUnit(attacker);
        attacker.moveTo(row, col);
        targetCell.addUnit(attacker);
        this.#claimCell(targetCell, attacker.owner);
        consequence += ` ${attacker.label} avance en ${this.#formatCoord(row, col)}.`;
      } else {
        attacker.hasMoved = true;
      }
    } else {
      attackerCell.removeUnit(attacker);
      attacker.owner.removeUnit(attacker);
      this.#recordCasualty(attacker);
      consequence = `${attacker.label} est éliminé.`;
      this.#updateMorale(attacker.owner, 'loss');
      this.#updateMorale(defender.owner, 'win');
    }

    this.#clearSelection();

    this.#checkObjectives();

    const winner = this.#checkVictory();
    if (winner) {
      this.#endGame(winner);
      return {
        ok: true,
        type: 'game-over',
        combat,
        winner,
        message: this.#formatCombatMessage(attacker, defender, combat, consequence),
      };
    }

    const { event } = this.nextTurn();
    return {
      ok: true,
      type: 'combat',
      combat,
      winner: null,
      event: event ?? null,
      message: this.#formatCombatMessage(attacker, defender, combat, consequence),
    };
  }

  defendUnit() {
    const unit = state.selectedUnit;
    if (!unit) return { ok: false, message: 'Sélectionnez une unité avant de défendre.' };
    if (unit.hasMoved) return { ok: false, message: 'Cette unité a déjà agi ce tour.' };

    unit.isDefending = true;
    unit.bonusDef   += 1;
    unit.hasMoved    = true;

    this.#clearSelection();

    const { event } = this.nextTurn();
    return {
      ok: true,
      type: 'defend',
      event: event ?? null,
      effects: ['ability'],
      message: `${unit.label} prend position défensive. +1 DEF jusqu'au prochain combat.`,
    };
  }

  /**
   * Attaque à distance d'un Tank (2 cases, ligne droite, -1 ATK).
   * L'attaquant ne se déplace pas et n'est pas éliminé en cas d'échec.
   * @param {number} row
   * @param {number} col
   */
  attackRangedUnit(row, col) {
    const attacker = state.selectedUnit;
    if (state.phase !== GAME_PHASES.PLAYING) {
      return { ok: false, message: 'Le combat est disponible pendant la phase de jeu.' };
    }
    if (!attacker) return { ok: false, message: "Sélectionnez une unité avant d'attaquer." };
    if (attacker.type !== UNIT_TYPES.TANK) {
      return { ok: false, message: 'Seul un Tank peut effectuer une attaque à distance.' };
    }
    if (!canRangedAttack(state.board, attacker, { row, col })) {
      return { ok: false, message: 'Attaque à distance refusée.' };
    }

    const targetCell = state.board[row][col];
    const defender   = this.#chooseDefender(targetCell);
    if (!defender) return { ok: false, message: 'Aucune unité ennemie à attaquer.' };

    const { attackerBonus, defenderBonus, hadStreak } = this.#computeAttackBonuses(attacker, defender, targetCell, false);
    const combat = resolveCombat(attacker, defender, attackerBonus, defenderBonus, true);
    this.#resetCombatBonuses(attacker, defender, hadStreak);

    if (attacker.type === UNIT_TYPES.TANK) {
      attacker.actionCount++;
      if (attacker.actionCount % 3 === 0) attacker.heavyAssaultReady = true;
    }

    let consequence;
    if (combat.winner === 'attacker') {
      targetCell.removeUnit(defender);
      defender.owner.removeUnit(defender);
      this.#recordCasualty(defender);
      consequence = `${defender.label} est éliminé.`;
      this.#updateMorale(attacker.owner, 'win');
      this.#updateMorale(defender.owner, 'loss');

      if (!targetCell.hasEnemyUnit(attacker.owner)) {
        const fromCell = state.board[attacker.row][attacker.col];
        fromCell.removeUnit(attacker);
        attacker.moveTo(row, col);
        targetCell.addUnit(attacker);
        this.#claimCell(targetCell, attacker.owner);
        consequence += ` ${attacker.label} avance en ${this.#formatCoord(row, col)}.`;
        if (targetCell.type === CELL_TYPES.BONUS_ATK) {
          attacker.bonusAtk += 1;
          consequence += ' +1 ATK pour le prochain combat.';
        }
      }
    } else {
      consequence = `${attacker.label} rate son tir.`;
      this.#updateMorale(attacker.owner, 'loss');
      this.#updateMorale(defender.owner, 'win');
    }

    attacker.hasMoved = true;

    this.#clearSelection();

    this.#checkObjectives();

    const winner = this.#checkVictory();
    if (winner) {
      this.#endGame(winner);
      return {
        ok: true,
        type: 'game-over',
        combat,
        winner,
        message: this.#formatCombatMessage(attacker, defender, combat, consequence, true),
      };
    }

    const { event } = this.nextTurn();
    return {
      ok: true,
      type: 'ranged-combat',
      combat,
      winner: null,
      event: event ?? null,
      message: this.#formatCombatMessage(attacker, defender, combat, consequence, true),
    };
  }

  /**
   * Action automatique quand le timer expire.
   * Priorité : attaquer > capturer bonus > avancer > passer.
   */
  handleTimeExpired() {
    if (state.phase !== GAME_PHASES.PLAYING) {
      const { event } = this.nextTurn();
      return { ok: true, type: 'pass', event: event ?? null, message: 'Temps écoulé.' };
    }

    const player = state.activePlayer;
    const available = player.units.filter(u => !u.hasMoved);

    for (const unit of available) {
      const attacks = getAttackableCells(state.board, unit);
      if (attacks.length > 0) {
        this.selectUnitById(unit.id);
        const result = this.attackSelectedUnit(attacks[0].row, attacks[0].col);
        if (result.ok) return { ...result, message: `Temps écoulé : action automatique. ${result.message}` };
      }
    }

    for (const unit of available) {
      const ranged = getRangedAttackTargets(state.board, unit);
      if (ranged.length > 0) {
        this.selectUnitById(unit.id);
        const result = this.attackRangedUnit(ranged[0].row, ranged[0].col);
        if (result.ok) return { ...result, message: `Temps écoulé : action automatique. ${result.message}` };
      }
    }

    for (const unit of available) {
      const moves = getValidMoves(state.board, unit);
      const bonusTarget = moves.find(m => {
        const cell = state.board[m.row][m.col];
        return cell.owner !== player && cell.type === CELL_TYPES.BONUS_ATK;
      });
      if (bonusTarget) {
        this.selectUnitById(unit.id);
        const result = this.moveSelectedUnit(bonusTarget.row, bonusTarget.col);
        if (result.ok) return { ...result, message: `Temps écoulé : action automatique. ${result.message}` };
      }
    }

    for (const unit of available) {
      const moves = getValidMoves(state.board, unit);
      const advanceTarget = moves.find(m => {
        const cell = state.board[m.row][m.col];
        return cell.owner !== player && cell.type !== CELL_TYPES.TRAP;
      });
      if (advanceTarget) {
        this.selectUnitById(unit.id);
        const result = this.moveSelectedUnit(advanceTarget.row, advanceTarget.col);
        if (result.ok) return { ...result, message: `Temps écoulé : action automatique. ${result.message}` };
      }
    }

    const { event } = this.nextTurn();
    return { ok: true, type: 'pass', event: event ?? null, message: 'Temps écoulé : aucune action disponible, tour passé.' };
  }

  /**
   * Retourne les unités non jouées du joueur actif sur une case.
   * @param {number} row
   * @param {number} col
   * @returns {import('../models/Unit.js').Unit[]}
   */
  getAvailableUnitsAt(row, col) {
    if (state.phase !== GAME_PHASES.PLAYING) return [];
    const cell = state.board[row]?.[col];
    if (!cell) return [];
    return cell.getUnitsForPlayer(state.activePlayer).filter(u => !u.hasMoved);
  }

  /**
   * Sélectionne une unité précise par son identifiant.
   * @param {number} unitId
   * @returns {{ok:boolean, message:string}}
   */
  selectUnitById(unitId) {
    if (state.phase !== GAME_PHASES.PLAYING) {
      return { ok: false, message: 'Sélection indisponible hors phase de jeu.' };
    }

    const unit = state.activePlayer?.units.find(u => u.id === unitId && !u.hasMoved);
    if (!unit) return { ok: false, message: 'Unité indisponible ou déjà jouée ce tour.' };

    state.selectedUnit           = unit;
    state.validMoves             = getValidMoves(state.board, unit);
    state.attackableCells        = getAttackableCells(state.board, unit);
    state.rangedAttackableCells  = getRangedAttackTargets(state.board, unit);
    return {
      ok: true,
      message: `${state.activePlayer.name} sélectionne ${unit.label} en ${this.#formatCoord(unit.row, unit.col)}.`,
    };
  }

  getSnapshot() {
    return {
      turn:                state.currentTurn,
      phase:               state.phase,
      mode:                state.mode,
      activePlayer:        state.activePlayer,
      players:             state.players,
      board:               state.board,
      selectedUnit:           state.selectedUnit,
      validMoves:             state.validMoves,
      attackableCells:        state.attackableCells,
      rangedAttackableCells:  state.rangedAttackableCells ?? [],
      nextUnitType:        state.unitsToPlace[state.activePlayer?.id]?.[0] ?? null,
      unitsToPlace:        state.unitsToPlace,
      casualties:          state.casualties ?? { 1: [], 2: [] },
      fogOfWar:            state.fogOfWar ?? false,
      winner:              state.winner,
      initialRoll:         state.initialRoll,
      objectivesCompleted: state.objectivesCompleted ?? {},
      pendingEvent:        state.pendingEvent ?? null,
    };
  }

  serialize() {
    // On ne sauvegarde que des données simples pour pouvoir reconstruire la partie facilement.
    return {
      phase:               state.phase,
      mode:                state.mode,
      currentPlayerId:     state.activePlayer?.id ?? null,
      winnerId:            state.winner?.id ?? null,
      selectedUnitId:      state.selectedUnit?.id ?? null,
      turn:                state.currentTurn,
      nextUnitId:          state.nextUnitId,
      unitsToPlace:        state.unitsToPlace,
      casualties:          state.casualties ?? { 1: [], 2: [] },
      fogOfWar:            state.fogOfWar ?? false,
      initialRoll:         state.initialRoll,
      objectivesCompleted: state.objectivesCompleted ?? {},
      lastEventTurn:       state.lastEventTurn ?? 0,
      players: state.players.map(player => ({
        id:             player.id,
        name:           player.name,
        cssClass:       player.cssClass,
        isAI:           player.isAI,
        territories:    player.territories,
        morale:         player.morale         ?? 3,
        captureHistory: player.captureHistory ?? [],
        units: player.units.map(unit => ({
          id:                unit.id,
          type:              unit.type,
          row:               unit.row,
          col:               unit.col,
          hasMoved:          unit.hasMoved,
          bonusAtk:          unit.bonusAtk,
          bonusDef:          unit.bonusDef,
          isDefending:       unit.isDefending,
          chargeReady:       unit.chargeReady,
          actionCount:       unit.actionCount,
          heavyAssaultReady: unit.heavyAssaultReady,
          strength:          unit.strength,
        })),
      })),
      board: state.board.map(row => row.map(cell => ({
        row:     cell.row,
        col:     cell.col,
        type:    cell.type,
        ownerId: cell.owner?.id ?? null,
        unitIds: cell.units.map(unit => unit.id),
      }))),
    };
  }

  restore(savedGame) {
    if (!savedGame || !Array.isArray(savedGame.players) || !Array.isArray(savedGame.board)) {
      throw new Error('Structure de sauvegarde invalide.');
    }

    this.mode = savedGame.mode;

    state.phase                  = savedGame.phase;
    state.mode                   = savedGame.mode;
    state.currentTurn            = savedGame.turn;
    state.nextUnitId             = savedGame.nextUnitId ?? 1;
    state.selectedUnit           = null;
    state.validMoves             = [];
    state.attackableCells        = [];
    state.rangedAttackableCells  = [];
    state.unitsToPlace           = savedGame.unitsToPlace ?? {};
    state.casualties             = savedGame.casualties ?? { 1: [], 2: [] };
    state.fogOfWar               = savedGame.fogOfWar ?? false;
    state.objectivesCompleted    = savedGame.objectivesCompleted ?? {};
    state.lastEventTurn          = savedGame.lastEventTurn ?? 0;
    state.pendingEvent           = null;
    state.initialRoll            = savedGame.initialRoll ?? {
      resolved: savedGame.phase !== GAME_PHASES.INITIATIVE,
      round: 1,
      rolls: {},
      winnerId: savedGame.currentPlayerId ?? null,
    };

    const playersById = this.#restorePlayers(savedGame);
    const unitsById   = this.#restoreUnits(savedGame, playersById);
    // Le plateau est reconstruit à partir des ids d'unités sauvegardés dans chaque case.
    state.board       = this.#restoreBoard(savedGame, playersById, unitsById);

    state.activePlayer    = playersById.get(savedGame.currentPlayerId) ?? null;
    state.winner          = playersById.get(savedGame.winnerId) ?? null;
    state.selectedUnit    = unitsById.get(savedGame.selectedUnitId) ?? null;
    state.validMoves      = state.selectedUnit ? getValidMoves(state.board, state.selectedUnit) : [];
    state.attackableCells = state.selectedUnit ? getAttackableCells(state.board, state.selectedUnit) : [];
    state.rangedAttackableCells = state.selectedUnit ? getRangedAttackTargets(state.board, state.selectedUnit) : [];
  }

  #restorePlayers(savedGame) {
    state.players = savedGame.players.map(playerData => {
      if (!playerData || !Array.isArray(playerData.units)) {
        throw new Error('Données joueur invalides dans la sauvegarde.');
      }
      const player = new Player(playerData.id, playerData.name, playerData.cssClass, playerData.isAI);
      player.territories    = playerData.territories;
      player.morale         = playerData.morale         ?? 3;
      player.captureHistory = playerData.captureHistory ?? [];
      return player;
    });
    return new Map(state.players.map(player => [player.id, player]));
  }

  #restoreUnits(savedGame, playersById) {
    const unitsById = new Map();
    savedGame.players.forEach(playerData => {
      const player = playersById.get(playerData.id);
      if (!player) throw new Error('Référence joueur introuvable dans la sauvegarde.');

      playerData.units.forEach(unitData => {
        const unit = new Unit(player, unitData.type, unitData.row, unitData.col);
        unit.id                = unitData.id;
        unit.hasMoved          = unitData.hasMoved;
        unit.bonusAtk          = unitData.bonusAtk          ?? 0;
        unit.bonusDef          = unitData.bonusDef          ?? 0;
        unit.isDefending       = unitData.isDefending       ?? false;
        unit.chargeReady       = unitData.chargeReady       ?? false;
        unit.actionCount       = unitData.actionCount       ?? 0;
        unit.heavyAssaultReady = unitData.heavyAssaultReady ?? false;
        if (unitData.strength !== undefined) unit.strength = unitData.strength;
        player.addUnit(unit);
        unitsById.set(unit.id, unit);
      });
    });
    return unitsById;
  }

  #restoreBoard(savedGame, playersById, unitsById) {
    return savedGame.board.map(row => {
      if (!Array.isArray(row)) throw new Error('Lignes du plateau invalides dans la sauvegarde.');

      return row.map(cellData => {
        if (!cellData || !Array.isArray(cellData.unitIds)) {
          throw new Error('Case invalide dans la sauvegarde.');
        }
        const cell = new Cell(cellData.row, cellData.col, cellData.type);
        cell.owner = playersById.get(cellData.ownerId) ?? null;
        cell.units = cellData.unitIds.map(id => unitsById.get(id)).filter(Boolean);
        return cell;
      });
    });
  }

  #initPlayers(customNames = {}) {
    state.players = PLAYER_DEFAULTS.map(def => {
      const isAI = this.mode === GAME_MODES.VS_AI && def.id === 2;
      const name = isAI ? 'IA' : (customNames[def.id]?.trim() || def.name);
      return new Player(def.id, name, def.cssClass, isAI);
    });
  }

  #initBoard() {
    state.board = Array.from({ length: BOARD_SIZE }, (_, row) =>
      Array.from({ length: BOARD_SIZE }, (_, col) => new Cell(row, col))
    );
  }

  #initSpecialCells() {
    const { BONUS_ATK: nAtk, BONUS_DEF: nDef, TRAP: nTrap, MIN_ROW, MAX_ROW } = SPECIAL_CELLS_CONFIG;

    const candidates = [];
    for (let row = MIN_ROW; row <= MAX_ROW; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        candidates.push(state.board[row][col]);
      }
    }
    this.#shuffle(candidates);

    let idx = 0;
    for (let i = 0; i < nAtk  && idx < candidates.length; i++, idx++) candidates[idx].type = CELL_TYPES.BONUS_ATK;
    for (let i = 0; i < nDef  && idx < candidates.length; i++, idx++) candidates[idx].type = CELL_TYPES.BONUS_DEF;
    for (let i = 0; i < nTrap && idx < candidates.length; i++, idx++) candidates[idx].type = CELL_TYPES.TRAP;
  }

  #shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  #checkEvent() {
    if (state.phase !== GAME_PHASES.PLAYING) return null;
    if (state.currentTurn - state.lastEventTurn < 3) return null;

    state.lastEventTurn = state.currentTurn;
    const eventType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
    this.#applyEvent(eventType);
    state.pendingEvent = eventType;
    return eventType;
  }

  #applyEvent(eventType) {
    switch (eventType.effect) {
      case 'addBonusAtk':
        this.#addRandomSpecialCell(CELL_TYPES.BONUS_ATK);
        break;
      case 'addTrap':
        this.#addRandomSpecialCell(CELL_TYPES.TRAP);
        break;
      case 'moraleBoost':
        state.activePlayer?.units.forEach(u => { u.bonusDef += 1; });
        break;
    }
  }

  #addRandomSpecialCell(type) {
    const neutral = [];
    for (let row = SPECIAL_CELLS_CONFIG.MIN_ROW; row <= SPECIAL_CELLS_CONFIG.MAX_ROW; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (state.board[row][col].type === CELL_TYPES.NEUTRAL) neutral.push(state.board[row][col]);
      }
    }
    if (neutral.length === 0) return;
    neutral[Math.floor(Math.random() * neutral.length)].type = type;
  }

  #checkObjectives() {
    if (state.phase !== GAME_PHASES.PLAYING) return;

    const centerCells = [
      state.board[3][3], state.board[3][4],
      state.board[4][3], state.board[4][4],
    ];
    for (const player of state.players) {
      if (centerCells.every(c => c.owner === player)) {
        this.#markObjective('control-center', player, null);
      }
    }
  }

  #checkObjectiveSoldierWin(attacker) {
    if (attacker.type === UNIT_TYPES.SOLDIER) {
      this.#markObjective('win-soldier', attacker.owner, attacker);
    }
  }

  #markObjective(id, player, unit) {
    if (!state.objectivesCompleted[player.id]) state.objectivesCompleted[player.id] = {};
    if (state.objectivesCompleted[player.id][id]) return;

    state.objectivesCompleted[player.id][id] = true;

    switch (id) {
      case 'capture-bonus':
        if (unit) unit.bonusAtk += 1;
        break;
      case 'win-soldier':
        if (unit) unit.strength += 1;
        break;
      case 'control-center':
        player.units.forEach(u => { u.bonusDef += 1; });
        break;
    }
  }

  #getNextPlayer() {
    const idx = state.players.indexOf(state.activePlayer);
    return state.players[(idx + 1) % state.players.length];
  }

  #claimCell(cell, player) {
    if (cell.owner === player) return;
    if (cell.owner) {
      cell.owner.territories--;
      player.captureHistory = [...(player.captureHistory ?? []), state.currentTurn].slice(-3);
    }
    cell.owner = player;
    player.territories++;
  }

  #isPlacementComplete() {
    return state.players.every(player => (state.unitsToPlace[player.id] ?? []).length === 0);
  }

  #startPlayingPhase() {
    state.phase = GAME_PHASES.PLAYING;
    state.currentTurn = 1;
    const initiativeWinner = state.players.find(p => p.id === state.initialRoll.winnerId);
    state.activePlayer = initiativeWinner ?? state.players[0];
    state.selectedUnit = null;
    state.validMoves   = [];
    state.attackableCells = [];
  }

  #formatCoord(row, col) {
    return `${String.fromCharCode(65 + col)}${BOARD_SIZE - row}`;
  }

  #rollDie() {
    return Math.floor(Math.random() * 6) + 1;
  }

  #chooseDefender(cell) {
    return cell.units
      .filter(unit => unit.owner !== state.activePlayer)
      .sort((a, b) => b.strength - a.strength)[0] ?? null;
  }

  #formatCombatMessage(attacker, defender, combat, consequence, ranged = false) {
    const tieText    = combat.isTie ? ' Égalité : avantage au défenseur.' : '';
    const winnerText = combat.winner === 'attacker' ? 'attaquant gagne' : 'défenseur gagne';
    const typeLabel  = ranged ? 'Tir à distance' : 'Combat';

    const atkBonusStr = combat.attackerBonus !== 0
      ? ` + bonus ${combat.attackerBonus > 0 ? '+' : ''}${combat.attackerBonus}`
      : '';
    const defBonusStr = combat.defenderBonus !== 0
      ? ` + bonus ${combat.defenderBonus > 0 ? '+' : ''}${combat.defenderBonus}`
      : '';
    const rangedPenaltyStr = ranged ? ` − 1 (tir)` : '';

    return [
      `${typeLabel} : ${attacker.label} attaque ${defender.label}.`,
      `Dé attaquant ${combat.attackerRoll} + force ${combat.attackerPower}${atkBonusStr}${rangedPenaltyStr} = ${combat.attackerScore}.`,
      `Dé défenseur ${combat.defenderRoll} + force ${combat.defenderPower}${defBonusStr} = ${combat.defenderScore}.`,
      `${winnerText}.`,
      consequence,
      tieText,
    ].filter(Boolean).join(' ');
  }

  #updateMorale(player, outcome) {
    if (outcome === 'win') {
      player.morale = Math.min(5, (player.morale ?? 3) + 1);
    } else {
      player.morale = Math.max(0, (player.morale ?? 3) - 1);
    }
  }

  #getCenterControlBonus(player) {
    const centerCells = [
      state.board[3][3], state.board[3][4],
      state.board[4][3], state.board[4][4],
    ];
    return centerCells.filter(c => c.owner === player).length >= 3 ? 1 : 0;
  }

  #getCaptureStreakBonus(player) {
    const history = player.captureHistory ?? [];
    const recent  = history.filter(turn => state.currentTurn - turn <= 6);
    return recent.length >= 2 ? 1 : 0;
  }

  #consumeCaptureStreak(player) {
    if ((player.captureHistory ?? []).length > 0) {
      player.captureHistory = [];
    }
  }

  #recordCasualty(unit) {
    if (!state.casualties) state.casualties = { 1: [], 2: [] };
    (state.casualties[unit.owner.id] ??= []).push({ type: unit.type, playerId: unit.owner.id });
  }

  #checkVictory() {
    return state.players.find(player => {
      const opponent = state.players.find(other => other !== player);
      return hasWon(player, BOARD_SIZE * BOARD_SIZE) || opponent?.unitCount === 0;
    }) ?? null;
  }

  #endGame(winner) {
    state.phase        = GAME_PHASES.GAME_OVER;
    state.winner       = winner;
    state.activePlayer = winner;
    this.#clearSelection();
  }

  /** Réinitialise l'unité sélectionnée et les cases mises en évidence. */
  #clearSelection() {
    state.selectedUnit          = null;
    state.validMoves            = [];
    state.attackableCells       = [];
    state.rangedAttackableCells = [];
  }

  /**
   * Calcule les bonus d'attaque et de défense avant un combat.
   * @param {import('../models/Unit.js').Unit} attacker
   * @param {import('../models/Unit.js').Unit} defender
   * @param {import('../models/Cell.js').Cell} targetCell
   * @param {boolean} useCharge - true pour les attaques de mêlée (Cavalier)
   */
  #computeAttackBonuses(attacker, defender, targetCell, useCharge = false) {
    let attackerBonus = attacker.bonusAtk;
    if (useCharge && attacker.chargeReady) attackerBonus += 1;
    if (attacker.heavyAssaultReady) attackerBonus += 1;
    if (attacker.owner.morale >= 4) attackerBonus += 1;
    attackerBonus += this.#getCaptureStreakBonus(attacker.owner);

    let defenderBonus = defender.bonusDef;
    if (targetCell.type === CELL_TYPES.BONUS_DEF) defenderBonus += 1;
    defenderBonus += this.#getCenterControlBonus(defender.owner);
    if (defender.owner.morale >= 4) defenderBonus += 1;

    const hadStreak = this.#getCaptureStreakBonus(attacker.owner) > 0;
    return { attackerBonus, defenderBonus, hadStreak };
  }

  /** Remet à zéro les bonus consommés après un combat. */
  #resetCombatBonuses(attacker, defender, hadStreak) {
    attacker.bonusAtk          = 0;
    attacker.chargeReady       = false;
    attacker.heavyAssaultReady = false;
    defender.bonusDef          = 0;
    if (hadStreak) this.#consumeCaptureStreak(attacker.owner);
  }
}
