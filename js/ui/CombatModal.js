export class CombatModal {
  constructor(el) {
    this._el    = el;
    this._resolve = null;
    this._closeTimer  = null;
    this._rolling     = false;

    document.getElementById('btn-combat-continue')
      ?.addEventListener('click', () => this.#close());
  }

  /**
   * @param {{label,symbol,type,playerId,playerName}} atkInfo
   * @param {{label,symbol,type,playerId,playerName}} defInfo
   * @param {import('../core/Combat.js').CombatResult} combat
   * @param {boolean} [autoClose] — true pour l'IA (fermeture automatique)
   * @returns {Promise<void>}
   */
  show(atkInfo, defInfo, combat, autoClose = false) {
    return new Promise(resolve => {
      this._resolve  = resolve;
      this._autoClose = autoClose;

      this.#reset();
      this.#populateSide('atk', atkInfo);
      this.#populateSide('def', defInfo);
      this.#setScoreDetails(combat);

      this._el.hidden = false;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => this._el.classList.add('combat-modal--in'));
      });

      this.#runSequence(combat);
    });
  }

  #reset() {
    this._el.classList.remove('combat-modal--in');
    ['atk', 'def'].forEach(side => {
      const sideEl = this._el.querySelector(`#combat-side-${side}`);
      sideEl?.classList.remove('combat-side--winner', 'combat-side--loser');

      const dieEl = this._el.querySelector(`#combat-${side}-die`);
      if (dieEl) { dieEl.textContent = '?'; dieEl.className = 'combat-die'; }

      const scoreEl = this._el.querySelector(`#combat-${side}-score`);
      if (scoreEl) scoreEl.classList.remove('combat-score--visible');
    });

    const resultEl = this._el.querySelector('#combat-modal-result');
    if (resultEl) { resultEl.hidden = true; resultEl.classList.remove('combat-result--show'); }

    const btn = document.getElementById('btn-combat-continue');
    if (btn) btn.disabled = true;
  }

  #populateSide(side, info) {
    this.#setText(`combat-${side}-player`, info.playerName);
    this.#setText(`combat-${side}-label`,  info.label);

    const pieceEl = this._el.querySelector(`#combat-${side}-piece`);
    if (pieceEl) {
      pieceEl.className  = `unit-piece unit-piece--${info.type} unit-piece--${info.playerId === 1 ? 'player-one' : 'player-two'} combat-unit-piece`;
      pieceEl.dataset.type = info.type;
      const glyph = pieceEl.querySelector('.unit-piece__glyph');
      if (glyph) glyph.textContent = info.symbol;
    }
  }

  #setScoreDetails(c) {
    this.#setText('combat-atk-strength', c.attackerPower);
    this.#setText('combat-def-strength', c.defenderPower);
    this.#setBonus('combat-atk-bonus', c.attackerBonus + (c.rangedPenalty ?? 0));
    this.#setBonus('combat-def-bonus', c.defenderBonus);
    this.#setText('combat-atk-total', c.attackerScore);
    this.#setText('combat-def-total', c.defenderScore);
    // store final roll values for dice animation
    this._atkRoll = c.attackerRoll;
    this._defRoll = c.defenderRoll;
  }

  #setBonus(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    if (value === 0) { el.textContent = ''; el.className = 'combat-score__bonus'; return; }
    el.textContent = value > 0 ? `+${value}` : `${value}`;
    el.className   = `combat-score__bonus combat-score__bonus--${value > 0 ? 'pos' : 'neg'}`;
  }

  #runSequence(combat) {
    // T=0   : unités arrivent (CSS)
    // T=600 : dés roulent
    this.#rollDie('atk', this._atkRoll, 1300);
    this.#rollDie('def', this._defRoll, 1500);

    // T=2000 : scores révélés
    this._t1 = window.setTimeout(() => this.#revealScores(), 2000);
    // T=2600 : gagnant/perdant
    this._t2 = window.setTimeout(() => this.#revealWinner(combat), 2600);
    // T=3100 : bouton actif
    this._t3 = window.setTimeout(() => {
      const btn = document.getElementById('btn-combat-continue');
      if (btn) btn.disabled = false;
      if (this._autoClose) {
        this._closeTimer = window.setTimeout(() => this.#close(), 2000);
      }
    }, 3100);
  }

  #rollDie(side, finalValue, duration) {
    const dieEl = this._el.querySelector(`#combat-${side}-die`);
    if (!dieEl) return;
    dieEl.classList.add('combat-die--rolling');

    const start = performance.now();
    const tick  = () => {
      const elapsed  = performance.now() - start;
      const progress = Math.min(elapsed / duration, 1);

      if (progress >= 1) {
        dieEl.textContent = finalValue;
        dieEl.classList.remove('combat-die--rolling');
        dieEl.classList.add('combat-die--settled');
        const dieValEl = document.getElementById(`combat-${side}-die-val`);
        if (dieValEl) dieValEl.textContent = finalValue;
        return;
      }
      // Ralentit progressivement
      const delay = 40 + progress * 260;
      dieEl.textContent = Math.ceil(Math.random() * 6);
      window.setTimeout(tick, delay);
    };
    tick();
  }

  #revealScores() {
    ['atk', 'def'].forEach(side => {
      this._el.querySelector(`#combat-${side}-score`)?.classList.add('combat-score--visible');
    });
  }

  #revealWinner(combat) {
    const atkEl = this._el.querySelector('#combat-side-atk');
    const defEl = this._el.querySelector('#combat-side-def');

    if (combat.winner === 'attacker') {
      atkEl?.classList.add('combat-side--winner');
      defEl?.classList.add('combat-side--loser');
    } else {
      defEl?.classList.add('combat-side--winner');
      atkEl?.classList.add('combat-side--loser');
    }

    const resultEl = this._el.querySelector('#combat-modal-result');
    const textEl   = document.getElementById('combat-result-text');
    if (resultEl && textEl) {
      const isTie = combat.isTie;
      textEl.textContent = isTie
        ? '— Égalité — le défenseur tient !'
        : combat.winner === 'attacker'
          ? '⚔ Victoire de l\'attaquant !'
          : '🛡 Le défenseur résiste !';
      textEl.className = `combat-result__text combat-result__text--${combat.winner === 'attacker' ? 'win' : 'lose'}`;
      resultEl.hidden = false;
      requestAnimationFrame(() => resultEl.classList.add('combat-result--show'));
    }
  }

  #close() {
    [this._t1, this._t2, this._t3, this._closeTimer].forEach(t => t && clearTimeout(t));
    this._el.classList.remove('combat-modal--in');
    window.setTimeout(() => {
      this._el.hidden = true;
      this._resolve?.();
      this._resolve = null;
    }, 280);
  }

  #setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  }
}
