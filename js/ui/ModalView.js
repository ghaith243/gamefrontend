/* ModalView — Affichage / fermeture de la modale des règles */

export class ModalView {
  /** @param {HTMLElement} modalEl */
  constructor(modalEl) {
    this._modal    = modalEl;
    this._btnClose = document.getElementById('btn-close-modal');
    this._backdrop = document.getElementById('modal-backdrop');
    this._previousFocus = null;

    this.#bindClose();
  }

  /** @param {HTMLElement|null} triggerEl */
  open(triggerEl = null) {
    if (!this._modal) return;

    this._previousFocus = triggerEl ?? document.activeElement;
    this._modal.hidden = false;
    this._btnClose?.focus();
  }

  close() {
    if (!this._modal) return;

    this._modal.hidden = true;
    if (this._previousFocus instanceof HTMLElement) {
      this._previousFocus.focus();
    }
  }

  #bindClose() {
    this._btnClose?.addEventListener('click', () => this.close());
    this._backdrop?.addEventListener('click', () => this.close());

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this._modal && !this._modal.hidden) this.close();
    });
  }
}
