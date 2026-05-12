/* AnimationView — Gestion du splash screen et transitions d'écrans */

import { SPLASH_DURATION_MS } from '../config.js';

const SPLASH_EXIT_DURATION_MS = 600;

export class AnimationView {
  /**
   * Lance le splash screen, puis appelle le callback à la fin.
   * @param {() => void} onComplete
   */
  runSplash(onComplete) {
    const splash = document.getElementById('splash-screen');
    if (!splash) {
      onComplete();
      return;
    }

    let isDone = false;
    const finish = () => {
      if (isDone) return;
      isDone = true;
      splash.hidden = true;
      onComplete();
    };

    setTimeout(() => {
      splash.addEventListener('animationend', finish, { once: true });
      splash.classList.add('splash--exit');

      setTimeout(finish, SPLASH_EXIT_DURATION_MS + 100);
    }, SPLASH_DURATION_MS);
  }

  /**
   * Affiche un écran par son id, cache tous les autres.
   * @param {string} screenId
   */
  showScreen(screenId) {
    const app = document.getElementById('app');

    document.querySelectorAll('.screen').forEach(screen => {
      const isActive = screen.id === screenId;
      screen.hidden = !isActive;
      screen.classList.toggle('screen--active', isActive);
      screen.setAttribute('aria-hidden', String(!isActive));
    });

    if (!app) return;

    app.classList.toggle('app--menu', screenId === 'menu-screen');
    app.classList.toggle('app--game', screenId === 'game-screen');
  }

  animateCell(row, col, className, duration = 600) {
    const cell = document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
    if (!cell) return;

    cell.classList.remove(className);
    cell.offsetWidth;
    cell.classList.add(className);
    setTimeout(() => cell.classList.remove(className), duration);
  }

  animateMove(row, col) {
    this.animateCell(row, col, 'cell--just-moved', 650);
  }

  animateInvalid(row, col) {
    this.animateCell(row, col, 'cell--refused', 450);
  }

  animateCombat(row, col, winner) {
    this.animateCell(row, col, 'cell--combat', 500);
    this.animateCell(row, col, winner === 'attacker' ? 'cell--captured' : 'cell--defended', 800);
  }

  animateBonus(row, col) {
    this.animateCell(row, col, 'cell--bonus-collected', 700);
  }

  animateTrap(row, col) {
    this.animateCell(row, col, 'cell--trap-triggered', 700);
  }

  animateVictory(playerId) {
    const board = document.getElementById('game-board');
    if (!board) return;

    board.classList.remove('board--victory-one', 'board--victory-two');
    board.classList.add(playerId === 1 ? 'board--victory-one' : 'board--victory-two');
  }

  clearVictory() {
    document.getElementById('game-board')
      ?.classList.remove('board--victory-one', 'board--victory-two');
  }

  async animateUnitSlide(fromRow, fromCol, toRow, toCol, unitType, ownerId) {
    const fromCell = document.querySelector(`[data-row="${fromRow}"][data-col="${fromCol}"]`);
    const toCell   = document.querySelector(`[data-row="${toRow}"][data-col="${toCol}"]`);
    if (!fromCell || !toCell) return;

    const fromRect = fromCell.getBoundingClientRect();
    const toRect   = toCell.getBoundingClientRect();
    const ownerClass = ownerId === 1 ? 'player-one' : 'player-two';
    const size = Math.round(fromRect.width * 0.62);

    const ghost = document.createElement('div');
    ghost.className = `unit-piece unit-piece--${unitType} unit-piece--${ownerClass}`;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.innerHTML = '<span class="unit-piece__frame"></span><span class="unit-piece__icon"></span>';
    ghost.style.cssText = [
      'position:fixed',
      `left:${fromRect.left + fromRect.width / 2 - size / 2}px`,
      `top:${fromRect.top + fromRect.height / 2 - size / 2}px`,
      `width:${size}px`,
      `height:${size}px`,
      'pointer-events:none',
      'z-index:900',
      'transition:left 0.28s cubic-bezier(0.4,0,0.2,1),top 0.28s cubic-bezier(0.4,0,0.2,1)',
    ].join(';');
    document.body.appendChild(ghost);

    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
      ghost.style.left = `${toRect.left + toRect.width / 2 - size / 2}px`;
      ghost.style.top  = `${toRect.top + toRect.height / 2 - size / 2}px`;
      setTimeout(() => { ghost.remove(); resolve(); }, 300);
    })));
  }
}
