import { GAME_PHASES, UNIT_DEFINITIONS, UNIT_TYPES } from '../config.js';

const GRAVEYARD_ELS = {
  1: null,
  2: null,
};

const UNIT_CARD_DATA = {
  [UNIT_TYPES.SOLDIER]: {
    abilityName: 'Vétéran',
    abilityDesc: '+1 Force permanent après la première victoire au combat',
    tip: 'Engagez le combat en premier : un Soldat qui gagne devient définitivement plus fort.',
  },
  [UNIT_TYPES.CAVALRY]: {
    abilityName: 'Charge',
    abilityDesc: '+1 ATK apres un deplacement de 2 cases',
    tip: 'Deplacez-vous de 2 cases pour declencher la charge au combat suivant.',
  },
  [UNIT_TYPES.TANK]: {
    abilityName: 'Assaut lourd',
    abilityDesc: '+1 ATK tous les 3 deplacements',
    tip: 'Absorbez les coups en premiere ligne — l\'assaut lourd se charge automatiquement.',
  },
};

export class HudView {
  constructor() {
    this._els = {
      p1Name:        document.getElementById('player-one-name'),
      p2Name:        document.getElementById('player-two-name'),
      p1Territories: document.getElementById('p1-territories'),
      p2Territories: document.getElementById('p2-territories'),
      p1Units:       document.getElementById('p1-units'),
      p2Units:       document.getElementById('p2-units'),
      turnCounter:   document.getElementById('turn-counter'),
      activeName:    document.getElementById('active-player-name'),
      phaseName:     document.getElementById('phase-name'),
      modeName:      document.getElementById('mode-name'),
      selectedUnit:  document.getElementById('selected-unit-name'),
      actionHint:    document.getElementById('actions-hint'),
      cardOne:       document.getElementById('player-card-one'),
      cardTwo:       document.getElementById('player-card-two'),
      actionButtons: document.querySelectorAll('.action-btn'),
      timerValue:    document.getElementById('turn-timer'),
      turnPanel:     document.querySelector('.turn-info'),
    };
  }

  /**
   * Initialise les noms des joueurs depuis le modèle.
   * @param {import('../models/Player.js').Player[]} players
   */
  initPlayers(players) {
    const [p1, p2] = players;
    this.#setText(this._els.p1Name, p1?.name ?? 'Joueur 1');
    this.#setText(this._els.p2Name, p2?.name ?? 'Joueur 2');
    this.#updateStats(p1, p2);
  }

  /**
   * Rafraîchit l'intégralité du HUD depuis le snapshot de partie.
   * @param {{ turn: number, phase: string, activePlayer: import('../models/Player.js').Player, players: import('../models/Player.js').Player[], selectedUnit: import('../models/Unit.js').Unit|null, nextUnitType: string|null, attackableCells?: {row:number,col:number}[], winner?: import('../models/Player.js').Player|null, isBusy?: boolean }} snapshot
   */
  update(snapshot) {
    const { turn, phase, activePlayer, players, selectedUnit, nextUnitType } = snapshot;
    const [p1, p2] = players;

    this.#setText(this._els.turnCounter, String(turn));
    this.#setText(this._els.activeName, activePlayer?.name ?? '—');
    this.#setText(this._els.phaseName, this.#getPhaseLabel(phase));
    this.#setText(this._els.modeName, this.#getModeLabel(snapshot.mode));
    this.#setText(this._els.selectedUnit, this.#getSelectedText(phase, selectedUnit, nextUnitType));
    this.#setText(this._els.actionHint, this.#getActionHint(
      phase,
      activePlayer,
      selectedUnit,
      nextUnitType,
      snapshot.attackableCells,
      snapshot.winner,
      snapshot.isBusy,
      snapshot.rangedAttackableCells,
    ));

    this.#updateStats(p1, p2);
    this.#highlightActiveCard(activePlayer?.id ?? null);
    this.#updateActionButtons(phase, selectedUnit);

    if (selectedUnit) {
      this.showUnitCard(selectedUnit);
    } else {
      this.hideUnitCard();
    }
  }

  showUnitCard(unit) {
    const card = document.getElementById('unit-card');
    if (!card) return;

    const data = UNIT_CARD_DATA[unit.type];
    if (!data) return;

    const moveLabel = unit.maxMove === 2 ? '1-2 cases' : '1 case';

    const nameEl     = document.getElementById('unit-card-name');
    const glyphEl    = document.getElementById('unit-card-glyph');
    const strEl      = document.getElementById('unit-card-strength');
    const moveEl     = document.getElementById('unit-card-move');
    const abilityEl  = document.getElementById('unit-card-ability');
    const tipEl      = document.getElementById('unit-card-tip');

    if (nameEl)    nameEl.textContent    = unit.label;
    if (glyphEl)   glyphEl.textContent   = unit.symbol;
    if (strEl)     strEl.textContent     = String(unit.strength);
    if (moveEl)    moveEl.textContent    = moveLabel;
    if (abilityEl) abilityEl.textContent = data.abilityName + ' : ' + data.abilityDesc;
    if (tipEl)     tipEl.textContent     = data.tip;

    card.hidden = false;
  }

  hideUnitCard() {
    const card = document.getElementById('unit-card');
    if (card) card.hidden = true;
  }

  /**
   * Affiche le sélecteur d'unité dans le panneau actions.
   * @param {import('../models/Unit.js').Unit[]} units
   * @param {(unitId: number) => void} onSelect
   */
  showUnitPicker(units, onSelect) {
    const pickerEl  = document.getElementById('unit-picker');
    const optionsEl = document.getElementById('unit-picker-options');
    if (!pickerEl || !optionsEl) return;

    optionsEl.innerHTML = '';
    const groupedUnits = this.#groupUnitsByType(units);

    groupedUnits.forEach(group => {
      const unit = group.units[0];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `unit-pick-btn unit-pick-btn--${unit.owner.id === 1 ? 'one' : 'two'}`;
      btn.dataset.unitType = unit.type;
      btn.setAttribute(
        'aria-label',
        group.count > 1
          ? `${group.label}, ${group.count} unités disponibles`
          : `${group.label}, une unité disponible`,
      );

      const pieceEl = document.createElement('div');
      pieceEl.className = `unit-piece unit-piece--${unit.type} unit-piece--${unit.owner.id === 1 ? 'player-one' : 'player-two'}`;
      pieceEl.dataset.type = unit.type;
      pieceEl.setAttribute('aria-hidden', 'true');

      const frameEl = document.createElement('span');
      frameEl.className = 'unit-piece__frame';
      const iconEl = document.createElement('span');
      iconEl.className = 'unit-piece__icon';
      const glyphEl = document.createElement('span');
      glyphEl.className = 'unit-piece__glyph';
      glyphEl.textContent = unit.symbol;
      pieceEl.append(frameEl, iconEl, glyphEl);

      const labelEl = document.createElement('span');
      labelEl.className = 'unit-pick-btn__label';
      labelEl.textContent = group.label;

      const metaEl = document.createElement('span');
      metaEl.className = 'unit-pick-btn__meta';
      const moveLabel = unit.maxMove === 2 ? '1-2 cases' : '1 case';
      metaEl.textContent = `Force ${unit.strength} · Mouvement ${moveLabel}`;

      const textEl = document.createElement('span');
      textEl.className = 'unit-pick-btn__text';
      textEl.append(labelEl, metaEl);

      const countEl = document.createElement('span');
      countEl.className = 'unit-pick-btn__count';
      countEl.textContent = `x${group.count}`;
      countEl.hidden = group.count < 2;

      btn.append(pieceEl, textEl, countEl);
      btn.addEventListener('click', () => onSelect(unit.id), { once: true });
      optionsEl.appendChild(btn);
    });

    pickerEl.hidden = false;
  }

  hideUnitPicker() {
    const pickerEl = document.getElementById('unit-picker');
    if (pickerEl) pickerEl.hidden = true;
  }

  updateTimer(seconds, { paused = false, urgent = false, critical = false, total = 20 } = {}) {
    const timerEl = this._els.timerValue;
    if (!timerEl) return;

    // Le HUD ne gère pas le timer lui-même : il affiche seulement l'état calculé par main.js.
    const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    timerEl.textContent = paused ? '—' : `${safeSeconds}s`;
    timerEl.classList.toggle('game-meta__value--urgent',   urgent   && !paused);
    timerEl.classList.toggle('game-meta__value--critical', critical && !paused);
    timerEl.classList.toggle('game-meta__value--paused',   paused);

    const barFill = document.getElementById('timer-bar-fill');
    const timerMeta = document.getElementById('timer-meta');
    if (barFill) {
      const pct = paused ? 100 : Math.max(0, Math.min(100, (safeSeconds / total) * 100));
      barFill.style.width = `${pct}%`;
    }
    if (timerMeta) {
      timerMeta.classList.toggle('timer--urgent',   urgent   && !paused);
      timerMeta.classList.toggle('timer--critical', critical && !paused);
    }
  }

  /**
   * Met à jour les bandes de pièces éliminées (style échecs).
   * @param {{ casualties: Record<number, {type:string, playerId:number}[]> }} snapshot
   */
  updateCasualties(snapshot) {
    const casualties = snapshot.casualties ?? { 1: [], 2: [] };
    [1, 2].forEach(playerId => {
      const el = document.getElementById(`graveyard-p${playerId}-units`);
      if (!el) return;
      el.innerHTML = '';
      (casualties[playerId] ?? []).forEach(({ type, playerId: pid }) => {
        const def = UNIT_DEFINITIONS[type];
        if (!def) return;
        const ownerClass = pid === 1 ? 'player-one' : 'player-two';

        const piece = document.createElement('div');
        piece.className = `graveyard-piece unit-piece unit-piece--${type} unit-piece--${ownerClass}`;
        piece.dataset.type = type;
        piece.setAttribute('aria-hidden', 'true');

        const frame = document.createElement('span'); frame.className = 'unit-piece__frame';
        const icon  = document.createElement('span'); icon.className  = 'unit-piece__icon';
        const glyph = document.createElement('span'); glyph.className = 'unit-piece__glyph';
        glyph.textContent = def.symbol;
        piece.append(frame, icon, glyph);

        el.appendChild(piece);
      });
    });
  }

  flashTurnChange(activePlayerId) {
    const turnPanel = this._els.turnPanel;
    if (!turnPanel) return;

    turnPanel.classList.remove('turn-info--flash-one', 'turn-info--flash-two');
    turnPanel.offsetWidth;
    turnPanel.classList.add(activePlayerId === 1 ? 'turn-info--flash-one' : 'turn-info--flash-two');
  }

  #groupUnitsByType(units) {
    const groups = new Map();

    units.forEach(unit => {
      if (!groups.has(unit.type)) {
        groups.set(unit.type, {
          type: unit.type,
          label: unit.label,
          count: 0,
          units: [],
        });
      }

      const group = groups.get(unit.type);
      group.count += 1;
      group.units.push(unit);
    });

    return Array.from(groups.values());
  }

  #updateStats(p1, p2) {
    this.#setText(this._els.p1Territories, String(p1?.territories ?? 0));
    this.#setText(this._els.p2Territories, String(p2?.territories ?? 0));
    this.#setText(this._els.p1Units, String(p1?.unitCount ?? 0));
    this.#setText(this._els.p2Units, String(p2?.unitCount ?? 0));
  }

  #highlightActiveCard(activePlayerId) {
    this._els.cardOne?.classList.toggle('active', activePlayerId === 1);
    this._els.cardTwo?.classList.toggle('active', activePlayerId === 2);
  }

  #getPhaseLabel(phase) {
    if (phase === GAME_PHASES.INITIATIVE) return 'Initiative';
    if (phase === GAME_PHASES.PLACEMENT) return 'Placement';
    if (phase === GAME_PHASES.PLAYING) return 'Jeu';
    if (phase === GAME_PHASES.GAME_OVER) return 'Partie terminée';
    return 'Menu';
  }

  #getSelectedText(phase, selectedUnit, nextUnitType) {
    if (phase === GAME_PHASES.GAME_OVER) return 'Partie terminée';
    if (phase === GAME_PHASES.INITIATIVE) return 'Lancer initial';
    if (selectedUnit) return `${selectedUnit.label} (${selectedUnit.symbol})`;
    if (phase === GAME_PHASES.PLACEMENT && nextUnitType) {
      const unit = UNIT_DEFINITIONS[nextUnitType];
      return `À placer : ${unit.label} (${unit.symbol})`;
    }
    return 'Aucune unité';
  }

  #getModeLabel(mode) {
    if (mode === 'vs-ai') return 'Joueur vs PC';
    if (mode === 'vs-player') return 'Joueur vs Joueur';
    return '—';
  }

  #getActionHint(phase, activePlayer, selectedUnit, nextUnitType, attackableCells = [], winner = null, isBusy = false, rangedAttackableCells = []) {
    if (phase === GAME_PHASES.GAME_OVER) return `${winner?.name ?? 'Un joueur'} remporte la partie.`;
    if (phase === GAME_PHASES.INITIATIVE) return 'Lancez les dés pour déterminer qui commence.';
    if (activePlayer?.isAI && isBusy) return 'Le PC joue...';
    if (phase === GAME_PHASES.PLACEMENT && nextUnitType) {
      const unit = UNIT_DEFINITIONS[nextUnitType];
      if (activePlayer?.isAI) return `Le PC place ${unit.label}.`;
      return `Cliquez dans votre zone de départ pour placer ${unit.label}.`;
    }
    if (selectedUnit && attackableCells.length > 0 && rangedAttackableCells.length > 0) {
      return 'Vert = déplacer · Rouge = attaque directe · Jaune = tir à distance.';
    }
    if (selectedUnit && attackableCells.length > 0) {
      return 'Cliquez sur une case verte pour déplacer ou rouge pour attaquer.';
    }
    if (selectedUnit && rangedAttackableCells.length > 0) {
      return 'Vert = déplacer · Jaune = tir à distance (−1 ATK).';
    }
    if (selectedUnit) return "Déplacer, attaquer ou Défendre (+1 DEF, fin de tour).";
    return 'Sélectionnez une unité du joueur actif.';
  }

  #updateActionButtons(phase, selectedUnit) {
    const canDefend = !!selectedUnit && !selectedUnit?.hasMoved;

    this._els.actionButtons.forEach(button => {
      const action = button.dataset.action;
      if (phase === GAME_PHASES.GAME_OVER || phase === GAME_PHASES.INITIATIVE) {
        button.disabled = true;
        return;
      }

      if (action === 'end-turn') {
        button.disabled = phase === GAME_PHASES.PLACEMENT;
        return;
      }

      if (action === 'defend') {
        button.disabled = !canDefend;
        return;
      }

      button.disabled = (action !== 'move' && action !== 'attack') || !selectedUnit;
    });
  }

  #setText(element, value) {
    if (element) element.textContent = value;
  }
}
