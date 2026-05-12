import { UNIT_DEFINITIONS } from '../config.js';

const BOARD_SIZE = 64; // total cases

export class VictoryModal {
  constructor(el) {
    this._el = el;
  }

  /**
   * @param {import('../models/Player.js').Player} winner
   * @param {object} snapshot
   * @param {{ combats:number, timedOutTurns:number, kills:Record<string,number> }} stats
   * @param {{ onReplay: ()=>void, onMenu: ()=>void }} callbacks
   */
  show(winner, snapshot, stats, callbacks) {
    if (!this._el) { console.warn('[VictoryModal] élément #victory-modal introuvable'); return; }
    const [p1, p2] = snapshot.players;
    const loser    = snapshot.players.find(p => p.id !== winner.id);
    const totalCasualties = Object.values(snapshot.casualties ?? {})
      .flat().length;

    const isTerritory = p1.territories >= 33 || p2.territories >= 33;
    const condition   = isTerritory
      ? 'Domination territoriale — 33 cases contrôlées'
      : 'Élimination totale des forces adverses';

    const mvp = this.#findMVP(stats.kills ?? {});

    this.#buildConfetti();
    this.#populate(winner, loser, p1, p2, snapshot, stats, totalCasualties, condition, mvp);
    this.#bindButtons(callbacks);

    this._el.hidden = false;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this._el.classList.add('victory-modal--in'));
    });

    setTimeout(() => this.#animateStats(winner, loser, p1, p2, snapshot, stats, totalCasualties), 350);
    setTimeout(() => this.#animateBars(p1, p2), 500);
  }

  hide() {
    this._el.classList.remove('victory-modal--in');
    setTimeout(() => { this._el.hidden = true; }, 350);
  }

  #populate(winner, loser, p1, p2, snapshot, stats, totalCasualties, condition, mvp) {
    const wClass = winner.id === 1 ? 'one' : 'two';

    this.#set('vm-winner-name',   winner.name);
    this.#set('vm-condition',     condition);
    this.#set('vm-p1-name',       p1.name);
    this.#set('vm-p2-name',       p2.name);
    this.#set('vm-turns',         '0');
    this.#set('vm-combats',       '0');
    this.#set('vm-survivors',     '0');
    this.#set('vm-casualties',    '0');

    const titleEl = this._el.querySelector('.victory-modal__winner');
    if (titleEl) titleEl.className = `victory-modal__winner victory-modal__winner--${wClass}`;

    // MVP
    const mvpArea = this._el.querySelector('#vm-mvp');
    if (mvpArea) {
      if (mvp) {
        const def = UNIT_DEFINITIONS[mvp.type];
        mvpArea.hidden = false;
        const mvpPiece = mvpArea.querySelector('.vm-mvp__piece');
        const mvpLabel = mvpArea.querySelector('.vm-mvp__label');
        const mvpKills = mvpArea.querySelector('.vm-mvp__kills');
        if (mvpPiece) {
          mvpPiece.className = `unit-piece unit-piece--${mvp.type} unit-piece--${winner.id === 1 ? 'player-one' : 'player-two'} vm-mvp__piece`;
          mvpPiece.dataset.type = mvp.type;
          const g = mvpPiece.querySelector('.unit-piece__glyph');
          if (g) g.textContent = def?.symbol ?? '?';
        }
        if (mvpLabel) mvpLabel.textContent = def?.label ?? mvp.type;
        if (mvpKills) mvpKills.textContent = `${mvp.kills} élimination${mvp.kills > 1 ? 's' : ''}`;
      } else {
        mvpArea.hidden = true;
      }
    }

    this.#renderCasualties(snapshot.casualties ?? {}, snapshot.players);
  }

  #animateStats(winner, loser, p1, p2, snapshot, stats, totalCasualties) {
    this.#countUp('vm-turns',      snapshot.turn,          700);
    this.#countUp('vm-combats',    stats.combats,          700);
    this.#countUp('vm-survivors',  winner.unitCount,       700);
    this.#countUp('vm-casualties', totalCasualties,        700);
  }

  #animateBars(p1, p2) {
    const max  = Math.max(p1.territories, p2.territories, 1);
    const p1pct = Math.round((p1.territories / BOARD_SIZE) * 100);
    const p2pct = Math.round((p2.territories / BOARD_SIZE) * 100);

    this.#set('vm-p1-territories', String(p1.territories));
    this.#set('vm-p2-territories', String(p2.territories));

    const b1 = this._el.querySelector('#vm-p1-bar');
    const b2 = this._el.querySelector('#vm-p2-bar');
    requestAnimationFrame(() => {
      if (b1) b1.style.width = `${p1pct}%`;
      if (b2) b2.style.width = `${p2pct}%`;
    });
  }

  #renderCasualties(casualties, players) {
    [1, 2].forEach(pid => {
      const el = this._el.querySelector(`#vm-fallen-${pid}`);
      if (!el) return;
      el.innerHTML = '';
      const list = casualties[pid] ?? [];
      if (list.length === 0) {
        el.innerHTML = '<span class="vm-fallen__empty">Aucune perte</span>';
        return;
      }
      list.forEach(({ type, playerId }) => {
        const def = UNIT_DEFINITIONS[type];
        if (!def) return;
        const ownerClass = playerId === 1 ? 'player-one' : 'player-two';
        const piece = document.createElement('div');
        piece.className = `graveyard-piece unit-piece unit-piece--${type} unit-piece--${ownerClass}`;
        piece.dataset.type = type;
        piece.setAttribute('aria-hidden', 'true');
        ['unit-piece__frame', 'unit-piece__icon', 'unit-piece__glyph'].forEach((cls, i) => {
          const s = document.createElement('span');
          s.className = cls;
          if (i === 2) s.textContent = def.symbol;
          piece.appendChild(s);
        });
        el.appendChild(piece);
      });
    });
  }

  #buildConfetti() {
    const area = this._el.querySelector('.victory-confetti');
    if (!area) return;
    area.innerHTML = '';
    const colors = ['#d4b86a', '#5b9eff', '#ef6070', '#38d478', '#fff'];
    for (let i = 0; i < 24; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-particle';
      p.style.cssText = [
        `--cx: ${(Math.random() * 200 - 100).toFixed(0)}px`,
        `--cy: ${-(Math.random() * 180 + 60).toFixed(0)}px`,
        `--rot: ${(Math.random() * 720).toFixed(0)}deg`,
        `--c: ${colors[i % colors.length]}`,
        `left: ${(30 + Math.random() * 40).toFixed(0)}%`,
        `animation-delay: ${(Math.random() * 0.5).toFixed(2)}s`,
        `animation-duration: ${(0.7 + Math.random() * 0.6).toFixed(2)}s`,
      ].join(';');
      area.appendChild(p);
    }
  }

  #bindButtons({ onReplay, onMenu }) {
    const fresh = id => {
      const el = this._el.querySelector(id);
      if (!el) return null;
      const clone = el.cloneNode(true);
      el.parentNode?.replaceChild(clone, el);
      return clone;
    };

    fresh('#btn-vm-replay')?.addEventListener('click', () => { this.hide(); onReplay(); }, { once: true });
    fresh('#btn-vm-menu')?.addEventListener('click',   () => { this.hide(); onMenu();   }, { once: true });
    fresh('#btn-vm-close')?.addEventListener('click',  () => this.hide(), { once: true });
    fresh('#btn-vm-board')?.addEventListener('click',  () => this.hide(), { once: true });

    const backdrop = this._el.querySelector('.modal__backdrop');
    backdrop?.addEventListener('click', () => this.hide(), { once: true });
  }

  #findMVP(kills) {
    let best = null;
    for (const [type, count] of Object.entries(kills)) {
      if (!best || count > best.kills) best = { type, kills: count };
    }
    return best;
  }

  #countUp(id, target, duration) {
    const el = this._el.querySelector(`#${id}`);
    if (!el || !target) { if (el) el.textContent = String(target ?? 0); return; }
    const start = performance.now();
    const tick  = () => {
      const p = Math.min((performance.now() - start) / duration, 1);
      el.textContent = String(Math.round(p * target));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  #set(id, value) {
    const el = this._el.querySelector(`#${id}`);
    if (el) el.textContent = value;
  }
}
