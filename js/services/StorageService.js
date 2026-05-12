const SAVE_VERSION = 1;
const STORAGE_KEYS = {
  game:     'conquete-des-territoires-save',
  settings: 'conquete-des-territoires-settings',
  history:  'conquete-des-territoires-history',
};

const LEGACY_STORAGE_KEYS = {
  game: ['cdt_save'],
  settings: ['cdt_settings'],
};

export const StorageService = {
  /**
   * @param {string} key
   * @param {unknown} data
   */
  save(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      console.warn(`[Storage] Impossible de sauvegarder "${key}"`);
    }
  },

  /**
   * @param {string} key
   * @param {string[]} [fallbackKeys]
   * @returns {unknown|null}
   */
  load(key, fallbackKeys = []) {
    const keys = [key, ...fallbackKeys];

    for (const currentKey of keys) {
      try {
        const raw = localStorage.getItem(currentKey);
        if (raw === null) continue;

        const parsed = JSON.parse(raw);
        // Si on retrouve une ancienne clé, on la migre tout de suite vers la clé actuelle.
        if (currentKey !== key) {
          this.save(key, parsed);
          this.remove(currentKey);
        }
        return parsed;
      } catch {
        this.remove(currentKey);
        console.warn(`[Storage] Sauvegarde "${currentKey}" invalide supprimée`);
      }
    }

    return null;
  },

  /**
   * @param {string} key
   */
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      console.warn(`[Storage] Impossible de supprimer "${key}"`);
    }
  },

  saveGame(game, log = [], settings = {}) {
    // On garde seulement les derniers messages utiles pour éviter une sauvegarde trop lourde.
    this.save(STORAGE_KEYS.game, {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      game,
      log: log.slice(-100),
      settings,
    });
  },

  loadGame() {
    const save = this.load(STORAGE_KEYS.game, LEGACY_STORAGE_KEYS.game);
    // Une sauvegarde corrompue ne doit jamais bloquer le menu ou le démarrage.
    if (!this._isValidSave(save)) {
      if (save !== null) this.clearGame();
      return null;
    }
    return save;
  },

  hasSavedGame() {
    return this.loadGame() !== null;
  },

  clearGame() {
    this.remove(STORAGE_KEYS.game);
    LEGACY_STORAGE_KEYS.game.forEach(key => this.remove(key));
  },

  /**
   * Adds an entry to the game history (max 20, newest first).
   * @param {{ date:string, winner:{name:string,id:number}, loser:{name:string,id:number},
   *           mode:string, turns:number, combats:number,
   *           winnerTerritories:number, loserTerritories:number }} entry
   */
  saveHistory(entry) {
    const list = this.loadHistory();
    list.unshift(entry);
    this.save(STORAGE_KEYS.history, list.slice(0, 20));
  },

  loadHistory() {
    const data = this.load(STORAGE_KEYS.history);
    return Array.isArray(data) ? data : [];
  },

  clearHistory() {
    this.remove(STORAGE_KEYS.history);
  },

  saveSettings(settings) {
    this.save(STORAGE_KEYS.settings, {
      version: SAVE_VERSION,
      settings,
    });
  },

  loadSettings() {
    const data = this.load(STORAGE_KEYS.settings, LEGACY_STORAGE_KEYS.settings);
    if (!data || data.version !== SAVE_VERSION || typeof data.settings !== 'object') return {};
    return data.settings;
  },

  _isValidSave(save) {
    return Boolean(
      save
      && save.version === SAVE_VERSION
      && this._isValidGame(save.game)
      && Array.isArray(save.log)
    );
  },

  _isValidGame(game) {
    return Boolean(
      game
      && Array.isArray(game.players)
      && game.players.length === 2
      && game.players.every(player => (
        player
        && typeof player.id === 'number'
        && typeof player.name === 'string'
        && Array.isArray(player.units)
      ))
      && Array.isArray(game.board)
      && game.board.every(row => (
        Array.isArray(row)
        && row.every(cell => (
          cell
          && typeof cell.row === 'number'
          && typeof cell.col === 'number'
          && Array.isArray(cell.unitIds)
        ))
      ))
    );
  },
};
