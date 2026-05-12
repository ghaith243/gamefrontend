/* MenuView — Gestion du menu principal */

import { GAME_MODES } from '../config.js';

export class MenuView {
  constructor() {
    this._selectedMode       = GAME_MODES.VS_AI;
    this._selectedDifficulty = 'normal';
    this._modeButtons        = document.querySelectorAll('.mode-btn');
    this._difficultyButtons  = document.querySelectorAll('.difficulty-btn');
    this._difficultySection  = document.getElementById('ai-difficulty-section');
    this._btnStart           = document.getElementById('btn-start');
    this._btnResume          = document.getElementById('btn-resume');
    this._btnRules           = document.getElementById('btn-rules');
    this._btnHistory         = document.getElementById('btn-history');

    this.#bindModeSelection();
    this.#bindDifficultySelection();
    this.#syncDifficultyVisibility();
  }

  get selectedDifficulty() {
    return this._selectedDifficulty;
  }

  /**
   * Enregistre le callback déclenché au clic sur "Commencer".
   * @param {(mode: string) => void} callback
   */
  onStart(callback) {
    if (!this._btnStart) return;

    this._btnStart.addEventListener('click', () => {
      callback(this._selectedMode);
    });
  }

  onResume(callback) {
    if (!this._btnResume) return;

    this._btnResume.addEventListener('click', callback);
  }

  /**
   * Enregistre le callback déclenché au clic sur "Règles du jeu".
   * @param {(triggerEl: HTMLElement) => void} callback
   */
  onRules(callback) {
    if (!this._btnRules) return;

    this._btnRules.addEventListener('click', () => callback(this._btnRules));
  }

  onHistory(callback) {
    if (!this._btnHistory) return;

    this._btnHistory.addEventListener('click', () => callback());
  }

  setResumeVisible(isVisible) {
    if (!this._btnResume) return;

    this._btnResume.hidden = !isVisible;
  }

  // ── Privé ────────────────────────────────────────────────────

  #bindModeSelection() {
    this._modeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        this._selectedMode = btn.dataset.mode;
        this.#updateActiveButton(btn);
        this.#syncDifficultyVisibility();
      });
    });
  }

  #bindDifficultySelection() {
    this._difficultyButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        this._selectedDifficulty = btn.dataset.difficulty ?? 'normal';
        this._difficultyButtons.forEach(b => b.classList.remove('difficulty-btn--active'));
        btn.classList.add('difficulty-btn--active');
      });
    });
  }

  #syncDifficultyVisibility() {
    if (!this._difficultySection) return;
    this._difficultySection.hidden = this._selectedMode !== GAME_MODES.VS_AI;
  }

  #updateActiveButton(activeBtn) {
    this._modeButtons.forEach(btn => btn.classList.remove('mode-btn--active'));
    activeBtn.classList.add('mode-btn--active');
  }
}
