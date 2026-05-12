/* BoardView — Rendu et mise à jour du plateau 8x8 */

import { BOARD_SIZE } from '../config.js';

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export class BoardView {
  /**
   * @param {HTMLElement} boardEl       - #game-board
   * @param {HTMLElement} colLabelsEl   - #board-labels-cols
   * @param {HTMLElement} rowLabelsEl   - #board-labels-rows
   */
  constructor(boardEl, colLabelsEl, rowLabelsEl) {
    this.board     = boardEl;
    this.colLabels = colLabelsEl;
    this.rowLabels = rowLabelsEl;
    this._onCellClick = null;
    this._onCellDrop  = null;
    this._dropHoverCell = null;
    this._placementDragOverHandler  = null;
    this._placementDragLeaveHandler = null;
    this._placementDropHandler      = null;
    this._placementDragEndHandler   = null;

    this.#bindBoardEvents();
  }

  /** Génère le plateau vide et les étiquettes de coordonnées. */
  render() {
    this.#renderLabels();
    this.#renderCells();
  }

  /**
   * Met à jour l'affichage de toutes les cases à partir du modèle.
   * @param {import('../models/Cell.js').Cell[][]} board
   * @param {{selectedUnit?: import('../models/Unit.js').Unit|null, validMoves?: {row:number,col:number}[], attackableCells?: {row:number,col:number}[]}} [options]
   */
  update(board, options = {}) {
    const fogActive = options.fogOfWar && options.phase === 'playing' && options.activePlayer;
    const visible   = fogActive ? this.#computeVisibleCells(board, options.activePlayer) : null;

    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        const cellEl  = this.getCellElement(row, col);
        const isVisible = !visible || visible.has(`${row}:${col}`);
        if (cellEl) this.#updateCell(cellEl, board[row][col], options, isVisible);
      }
    }
  }

  #computeVisibleCells(board, player) {
    const visible = new Set();
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!board[r][c].units.some(u => u.owner.id === player.id)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            if (Math.abs(dr) + Math.abs(dc) > 2) continue;
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
              visible.add(`${nr}:${nc}`);
            }
          }
        }
      }
    }
    return visible;
  }

  /**
   * Retourne l'élément DOM d'une case par ses coordonnées.
   * @param {number} row
   * @param {number} col
   * @returns {HTMLElement|null}
   */
  getCellElement(row, col) {
    return this.board.querySelector(`[data-row="${row}"][data-col="${col}"]`);
  }

  /**
   * Supprime les marqueurs interactifs (selected, valid-move, attackable, ranged-attackable).
   */
  clearHighlights() {
    this.board.querySelectorAll('.cell--selected, .cell--valid-move, .cell--attackable, .cell--ranged-attackable, .cell--refused')
      .forEach(el => {
        el.classList.remove('cell--selected', 'cell--valid-move', 'cell--attackable', 'cell--ranged-attackable', 'cell--refused');
        el.setAttribute('aria-selected', 'false');
      });
  }

  /**
   * Enregistre un callback appelé lorsqu'une case est activée.
   * La validation du gameplay reste dans Game/Rules.
   * @param {({row:number, col:number, element:HTMLElement}) => void} callback
   */
  onCellClick(callback) {
    this._onCellClick = callback;
  }

  /**
   * Enregistre un callback appelé lorsqu'une unité est déposée sur une case valide.
   * @param {({row:number, col:number, type:string}) => void} callback
   */
  onCellDrop(callback) {
    this._onCellDrop = callback;
  }

  /**
   * Active les zones de drop DnD pour la phase de placement.
   * @param {{row:number, col:number}[]} validCells
   */
  enablePlacementDropZones(validCells) {
    this.disablePlacementDropZones();

    // Le plateau reste une vue : il signale seulement quelles cases acceptent un drop.
    validCells.forEach(({ row, col }) => {
      const el = this.getCellElement(row, col);
      if (el) el.classList.add('cell--drop-valid');
    });

    this._placementDragOverHandler = e => {
      const cellEl = e.target instanceof Element ? e.target.closest('.cell') : null;
      if (!cellEl || !cellEl.classList.contains('cell--drop-valid')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (this._dropHoverCell && this._dropHoverCell !== cellEl) {
        this._dropHoverCell.classList.remove('cell--drop-hover');
      }
      cellEl.classList.add('cell--drop-hover');
      this._dropHoverCell = cellEl;
    };

    this._placementDragLeaveHandler = e => {
      const cellEl = e.target instanceof Element ? e.target.closest('.cell') : null;
      if (cellEl && !cellEl.contains(e.relatedTarget)) {
        cellEl.classList.remove('cell--drop-hover');
        if (this._dropHoverCell === cellEl) this._dropHoverCell = null;
      }
    };

    this._placementDropHandler = e => {
      const cellEl = e.target instanceof Element ? e.target.closest('.cell') : null;
      if (!cellEl || !cellEl.classList.contains('cell--drop-valid')) return;
      e.preventDefault();
      const type = e.dataTransfer.getData('application/unit-type');
      cellEl.classList.remove('cell--drop-hover');
      this._dropHoverCell = null;
      if (type && this._onCellDrop) {
        this._onCellDrop({
          row: Number(cellEl.dataset.row),
          col: Number(cellEl.dataset.col),
          type,
        });
      }
    };

    this._placementDragEndHandler = () => {
      this.board.querySelectorAll('.cell--drop-hover').forEach(el => el.classList.remove('cell--drop-hover'));
      this._dropHoverCell = null;
    };

    this.board.addEventListener('dragover',  this._placementDragOverHandler);
    this.board.addEventListener('dragleave', this._placementDragLeaveHandler);
    this.board.addEventListener('drop',      this._placementDropHandler);
    this.board.addEventListener('dragend',   this._placementDragEndHandler);
  }

  /** Désactive les zones de drop DnD. */
  disablePlacementDropZones() {
    this.board.querySelectorAll('.cell--drop-valid, .cell--drop-hover').forEach(el => {
      el.classList.remove('cell--drop-valid', 'cell--drop-hover');
    });
    this._dropHoverCell = null;

    if (this._placementDragOverHandler)  { this.board.removeEventListener('dragover',  this._placementDragOverHandler);  this._placementDragOverHandler  = null; }
    if (this._placementDragLeaveHandler) { this.board.removeEventListener('dragleave', this._placementDragLeaveHandler); this._placementDragLeaveHandler = null; }
    if (this._placementDropHandler)      { this.board.removeEventListener('drop',      this._placementDropHandler);      this._placementDropHandler      = null; }
    if (this._placementDragEndHandler)   { this.board.removeEventListener('dragend',   this._placementDragEndHandler);   this._placementDragEndHandler   = null; }
  }

  #renderLabels() {
    this.colLabels.innerHTML = '';
    this.rowLabels.innerHTML = '';

    for (let col = 0; col < BOARD_SIZE; col++) {
      const el = document.createElement('div');
      el.className   = 'board-coords__col-label';
      el.textContent = COL_LABELS[col];
      this.colLabels.appendChild(el);
    }

    for (let row = 0; row < BOARD_SIZE; row++) {
      const el = document.createElement('div');
      el.className   = 'board-coords__row-label';
      el.textContent = String(BOARD_SIZE - row);
      this.rowLabels.appendChild(el);
    }
  }

  #renderCells() {
    this.board.innerHTML = '';
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        this.board.appendChild(this.#createCellElement(row, col));
      }
    }
  }

  /**
   * @param {number} row
   * @param {number} col
   * @returns {HTMLElement}
   */
  #createCellElement(row, col) {
    const el = document.createElement('div');
    el.className = `cell cell--${this.#getCellTone(row, col)} cell--neutral`;
    el.dataset.row = row;
    el.dataset.col = col;
    el.setAttribute('role', 'gridcell');
    el.setAttribute('aria-label', `Case ${COL_LABELS[col]}${BOARD_SIZE - row}`);
    el.setAttribute('aria-selected', 'false');
    el.setAttribute('tabindex', '0');
    return el;
  }

  /**
   * Synchronise les classes CSS d'une case avec son modèle.
   * @param {HTMLElement} el
   * @param {import('../models/Cell.js').Cell} cell
   * @param {{selectedUnit?: import('../models/Unit.js').Unit|null, validMoves?: {row:number,col:number}[], attackableCells?: {row:number,col:number}[]}} options
   */
  #updateCell(el, cell, options, isVisible = true) {
    el.className = `cell cell--${this.#getCellTone(cell.row, cell.col)}`;

    // Brouillard de guerre : case invisible
    if (!isVisible) {
      el.classList.add('cell--fog');
      el.innerHTML = '';
      el.setAttribute('aria-label', 'Zone inexplorée');
      el.setAttribute('aria-selected', 'false');
      return;
    }

    if (cell.owner) {
      el.classList.add(`cell--${cell.owner.cssClass}`);
    } else {
      el.classList.add(`cell--${cell.type}`);
    }

    const isSelected = Boolean(
      options.selectedUnit
      && options.selectedUnit.row === cell.row
      && options.selectedUnit.col === cell.col
    );
    const isValidMove        = options.validMoves?.some(m => m.row === cell.row && m.col === cell.col);
    const isAttackable       = options.attackableCells?.some(t => t.row === cell.row && t.col === cell.col);
    const isRangedAttackable = options.rangedAttackableCells?.some(t => t.row === cell.row && t.col === cell.col);

    // Les états de jeu sont donnés par Game/Rules ; ici on ne fait que refléter visuellement le snapshot.
    if (isSelected)         el.classList.add('cell--selected');
    if (isValidMove)        el.classList.add('cell--valid-move');
    if (isAttackable)       el.classList.add('cell--attackable');
    if (isRangedAttackable) el.classList.add('cell--ranged-attackable');

    el.setAttribute('aria-label', this.#getCellLabel(cell, { isAttackable: isAttackable || isRangedAttackable, isSelected }));
    el.setAttribute('aria-selected', isSelected ? 'true' : 'false');

    el.innerHTML = '';
    if (cell.units.length > 0) {
      el.appendChild(this.#buildUnitStack(cell.units));
    }
  }

  #bindBoardEvents() {
    this.board.addEventListener('click', e => {
      this.#handleCellActivation(e.target);
    });

    this.board.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      this.#handleCellActivation(e.target);
    });
  }

  /** @param {EventTarget|null} target */
  #handleCellActivation(target) {
    const cellEl = target instanceof HTMLElement ? target.closest('.cell') : null;
    if (!cellEl || !this.board.contains(cellEl) || !this._onCellClick) return;

    this._onCellClick({
      row: Number(cellEl.dataset.row),
      col: Number(cellEl.dataset.col),
      element: cellEl,
    });
  }

  /**
   * @param {import('../models/Unit.js').Unit[]} units
   * @returns {HTMLElement}
   */
  #buildUnitStack(units) {
    const isSingle = units.length === 1;
    const stackEl = document.createElement('div');
    stackEl.className = `unit-stack ${isSingle ? 'unit-stack--single' : 'unit-stack--multiple'}`;
    stackEl.setAttribute('aria-hidden', 'true');

    if (isSingle) {
      const u = units[0];
      const moveLabel = u.maxMove === 2 ? '1-2 cases' : '1 case';
      const stateParts = [];
      if (u.chargeReady) stateParts.push('+1 ATK charge');
      if (u.heavyAssaultReady) stateParts.push('+1 ATK assaut');
      if (u.bonusAtk > 0) stateParts.push(`+${u.bonusAtk} ATK bonus`);
      if (u.bonusAtk < 0) stateParts.push(`${u.bonusAtk} ATK malus`);
      const stateStr = stateParts.length > 0 ? ` · ${stateParts.join(', ')}` : '';
      stackEl.dataset.tooltip = `${u.label} · Force ${u.strength} · Mouvement ${moveLabel} (${u.owner.name})${stateStr}`;
    } else {
      const summary = this.#summariseStack(units);
      stackEl.dataset.tooltip = summary;
    }

    const visibleUnits = isSingle ? units : units.slice(0, 4);
    visibleUnits.forEach((unit, index) => {
      const pieceEl = this.#buildUnitPiece(unit);
      pieceEl.dataset.stackIndex = String(index);
      stackEl.appendChild(pieceEl);
    });

    if (!isSingle) {
      const badgeEl = document.createElement('span');
      badgeEl.className = 'unit-count-badge';
      badgeEl.textContent = String(units.length);
      badgeEl.setAttribute('aria-label', `${units.length} unités`);
      stackEl.appendChild(badgeEl);
    }

    return stackEl;
  }

  /**
   * Résumé compact d'une pile pour le tooltip.
   * @param {import('../models/Unit.js').Unit[]} units
   * @returns {string}
   */
  #summariseStack(units) {
    const counts = new Map();
    units.forEach(u => {
      const key = `${u.owner.id}:${u.type}`;
      if (!counts.has(key)) counts.set(key, { label: u.label, owner: u.owner.name, n: 0 });
      counts.get(key).n += 1;
    });
    return Array.from(counts.values())
      .map(({ label, owner, n }) => `${n > 1 ? `${n}×` : ''}${label} (${owner})`)
      .join(' + ');
  }

  /**
   * @param {import('../models/Unit.js').Unit} unit
   * @returns {HTMLElement}
   */
  #buildUnitPiece(unit) {
    const pieceEl = document.createElement('div');
    const ownerClass = unit.owner.id === 1 ? 'player-one' : 'player-two';
    const stateClasses = this.#getUnitStateClasses(unit);
    pieceEl.className = `unit-piece unit-piece--${unit.type} unit-piece--${ownerClass}${stateClasses}`;
    pieceEl.dataset.type = unit.type;
    pieceEl.dataset.unitId = String(unit.id);
    pieceEl.dataset.player = String(unit.owner.id);
    pieceEl.setAttribute('aria-label', `${unit.label} de ${unit.owner.name}, force ${unit.strength}`);

    const frameEl = document.createElement('span');
    frameEl.className = 'unit-piece__frame';
    frameEl.setAttribute('aria-hidden', 'true');

    const iconEl = document.createElement('span');
    iconEl.className = 'unit-piece__icon';
    iconEl.setAttribute('aria-hidden', 'true');

    const glyphEl = document.createElement('span');
    glyphEl.className = 'unit-piece__glyph';
    glyphEl.textContent = unit.symbol;
    glyphEl.setAttribute('aria-hidden', 'true');

    pieceEl.append(frameEl, iconEl, glyphEl);
    return pieceEl;
  }

  #getUnitStateClasses(unit) {
    const classes = [];
    if (unit.isDefending) classes.push('unit-piece--defending');
    if (unit.chargeReady) classes.push('unit-piece--charged');
    if (unit.heavyAssaultReady) classes.push('unit-piece--heavy');
    if (unit.bonusAtk > 0) classes.push('unit-piece--bonus');
    if (unit.bonusAtk < 0) classes.push('unit-piece--malus');
    return classes.length > 0 ? ` ${classes.join(' ')}` : '';
  }

  #getCellTone(row, col) {
    return (row + col) % 2 === 0 ? 'dark' : 'light';
  }

  /** @param {import('../models/Cell.js').Cell} cell */
  #getCellLabel(cell, options = {}) {
    const coord = `${COL_LABELS[cell.col]}${BOARD_SIZE - cell.row}`;
    const owner = cell.owner ? `contrôlée par ${cell.owner.name}` : 'neutre';
    const units = cell.units.length > 0
      ? `, ${this.#describeUnits(cell.units)}`
      : ', sans unité';
    const action = options.isAttackable ? ', case attaquable' : '';
    const selected = options.isSelected ? ', case sélectionnée' : '';
    return `Case ${coord}, ${owner}${units}${action}${selected}`;
  }

  /**
   * @param {import('../models/Unit.js').Unit[]} units
   * @returns {string}
   */
  #describeUnits(units) {
    const pluralLabels = {
      Soldat: 'Soldats',
      Cavalier: 'Cavaliers',
      Tank: 'Tanks',
    };

    const grouped = new Map();

    units.forEach(unit => {
      const key = `${unit.owner.id}:${unit.type}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          ownerName: unit.owner.name,
          label: unit.label,
          count: 0,
        });
      }

      grouped.get(key).count += 1;
    });

    const parts = Array.from(grouped.values()).map(group => {
      const unitLabel = group.count > 1 ? (pluralLabels[group.label] ?? `${group.label}s`) : group.label;
      return `${group.count} ${unitLabel} de ${group.ownerName}`;
    });

    return `unités présentes : ${parts.join(', ')}`;
  }
}
