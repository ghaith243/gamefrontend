import { UNIT_DEFINITIONS } from '../config.js';

export class PlacementView {
  #containerEl;
  #playerNameEl;
  #unitListEl;
  #progressEl;
  #selectedType = null;
  #onUnitDragStart = null;
  #onUnitSelect = null;
  #totalUnits = 5;

  /** @param {HTMLElement} containerEl */
  constructor(containerEl) {
    this.#containerEl = containerEl;
    this.#playerNameEl = containerEl.querySelector('#reserve-player-name');
    this.#unitListEl   = containerEl.querySelector('#reserve-units');
    this.#progressEl   = containerEl.querySelector('#reserve-progress');
  }

  /**
   * @param {import('../models/Player.js').Player} player
   * @param {string[]} unitsQueue
   * @param {number} totalUnits
   */
  show(player, unitsQueue, totalUnits = 5) {
    this.#totalUnits = totalUnits;
    if (this.#playerNameEl) {
      this.#playerNameEl.textContent = `${player.name} — Réserve`;
    }
    this.#renderUnits(player, unitsQueue);
    this.#containerEl.hidden = false;
  }

  hide() {
    this.#containerEl.hidden = true;
    this.#selectedType = null;
  }

  /** @param {(type: string) => void} cb */
  onUnitDragStart(cb) { this.#onUnitDragStart = cb; }

  /** @param {(type: string|null) => void} cb */
  onUnitSelect(cb) { this.#onUnitSelect = cb; }

  getSelectedType() { return this.#selectedType; }

  /** @param {string|null} type */
  setSelectedType(type) {
    this.#selectedType = type;
    this.#containerEl.querySelectorAll('.reserve-unit-card').forEach(card => {
      card.classList.toggle('reserve-unit-card--selected', card.dataset.unitType === type);
    });
  }

  clearSelection() {
    this.setSelectedType(null);
  }

  #renderUnits(player, queue) {
    if (!this.#unitListEl) return;

    // On groupe la réserve par type pour éviter une liste trop longue pendant le placement.
    const counts = new Map();
    queue.forEach(type => counts.set(type, (counts.get(type) ?? 0) + 1));

    this.#unitListEl.innerHTML = '';
    const ownerClass = player.id === 1 ? 'player-one' : 'player-two';

    counts.forEach((count, type) => {
      const def = UNIT_DEFINITIONS[type];
      if (!def) return;

      const card = document.createElement('div');
      card.className = 'reserve-unit-card';
      card.dataset.unitType = type;
      card.draggable = true;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', `${def.label} — glisser ou cliquer pour placer`);

      // Drag handle
      const handle = document.createElement('span');
      handle.className = 'reserve-unit-card__handle';
      handle.setAttribute('aria-hidden', 'true');

      // Unit piece — data-type needed for SVG mask-image CSS selectors
      const piece = document.createElement('div');
      piece.className = `reserve-unit-card__piece unit-piece unit-piece--${type} unit-piece--${ownerClass}`;
      piece.dataset.type = type;
      piece.setAttribute('aria-hidden', 'true');
      const frame = document.createElement('span'); frame.className = 'unit-piece__frame';
      const icon  = document.createElement('span'); icon.className  = 'unit-piece__icon';
      const glyph = document.createElement('span'); glyph.className = 'unit-piece__glyph';
      glyph.textContent = def.symbol;
      piece.append(frame, icon, glyph);

      const textEl = document.createElement('div');
      textEl.className = 'reserve-unit-card__text';

      const label = document.createElement('span');
      label.className = 'reserve-unit-card__label';
      label.textContent = def.label;

      const moveLabel = def.maxMove === 2 ? '1-2 cases' : '1 case';
      const meta = document.createElement('span');
      meta.className = 'reserve-unit-card__meta';
      meta.textContent = `Force ${def.strength} · ${moveLabel}`;

      textEl.append(label, meta);

      // Count badge
      const badge = document.createElement('span');
      badge.className = 'reserve-unit-card__count';
      badge.textContent = `×${count}`;
      badge.hidden = count < 2;

      card.append(handle, piece, textEl, badge);

      card.addEventListener('dragstart', e => {
        e.dataTransfer.setData('application/unit-type', type);
        e.dataTransfer.effectAllowed = 'move';
        card.classList.add('reserve-unit-card--dragging');
        this.#onUnitDragStart?.(type);
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('reserve-unit-card--dragging');
      });

      card.addEventListener('click', () => {
        // Le clic sert de plan B si le joueur ne veut pas utiliser le drag and drop.
        const next = this.#selectedType === type ? null : type;
        this.setSelectedType(next);
        this.#onUnitSelect?.(next);
      });

      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
      });

      this.#unitListEl.appendChild(card);
    });

    if (this.#progressEl) {
      const placed = this.#totalUnits - queue.length;
      this.#progressEl.textContent = `${placed} / ${this.#totalUnits} placées`;
    }
  }
}
