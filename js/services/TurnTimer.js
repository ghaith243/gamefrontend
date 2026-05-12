export class TurnTimer {
  constructor() {
    this._intervalId = null;
    this._remaining = 0;
    this._onTick = null;
    this._onExpire = null;
  }

  // Un seul intervalle à la fois : start() coupe toujours l'ancien avant d'en créer un nouveau.
  start(seconds, onTick, onExpire) {
    this.stop();

    this._remaining = Math.max(0, Math.floor(seconds));
    this._onTick = onTick;
    this._onExpire = onExpire;
    this._emitTick();

    if (this._remaining <= 0) {
      this._expire();
      return;
    }

    this._intervalId = window.setInterval(() => {
      this._remaining -= 1;
      this._emitTick();

      if (this._remaining <= 0) {
        this._expire();
      }
    }, 1000);
  }

  stop() {
    if (this._intervalId !== null) {
      window.clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  get remaining() {
    return this._remaining;
  }

  get running() {
    return this._intervalId !== null;
  }

  _emitTick() {
    this._onTick?.(this._remaining);
  }

  // On coupe d'abord l'intervalle pour éviter un double appel si le callback relance un timer.
  _expire() {
    this.stop();
    this._onExpire?.();
  }
}
