const GLYPHS = {
  system:    '◆',
  p1:        '▲',
  p2:        '▲',
  combat:    '✕',
  info:      '─',
  warning:   '!',
  victory:   '★',
  ai:        '○',
  timer:     '◷',
  move:      '→',
  attack:    '⚔',
  bonus:     '⊕',
  trap:      '⚡',
  ability:   '◈',
  objective: '◉',
  ranged:    '⊙',
  morale:    '♦',
};

export class Logger {
  /** @param {HTMLElement} containerEl */
  constructor(containerEl) {
    this._container = containerEl;
    this._history   = [];
  }

  /**
   * @param {string} message
   * @param {'info'|'system'|'p1'|'p2'|'combat'|'warning'|'victory'|'ai'|'timer'} type
   */
  add(message, type = 'info') {
    this._history.push({ message, type });
    this._history = this._history.slice(-120);

    if (!this._container) return;

    const now  = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const glyph = GLYPHS[type] ?? '·';

    const entry = document.createElement('p');
    entry.className = `log__entry log__entry--${type}`;

    const glyphEl = document.createElement('span');
    glyphEl.className = 'log__glyph';
    glyphEl.setAttribute('aria-hidden', 'true');
    glyphEl.textContent = glyph;

    const textEl = document.createElement('span');
    textEl.className = 'log__text';
    textEl.textContent = message;

    const timeEl = document.createElement('span');
    timeEl.className = 'log__time';
    timeEl.setAttribute('aria-hidden', 'true');
    timeEl.textContent = time;

    entry.append(glyphEl, textEl, timeEl);
    this._container.prepend(entry);
  }

  clear() {
    if (this._container) this._container.innerHTML = '';
    this._history = [];
  }

  restore(history = []) {
    this.clear();
    history.forEach(entry => this.add(entry.message, entry.type));
  }

  getHistory() {
    return [...this._history];
  }
}
