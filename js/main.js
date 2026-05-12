import { AnimationView }   from './ui/AnimationView.js';
import { MenuView }        from './ui/MenuView.js';
import { BoardView }       from './ui/BoardView.js';
import { HudView }         from './ui/HudView.js';
import { ModalView }       from './ui/ModalView.js';
import { PlacementView }   from './ui/PlacementView.js';
import { CombatModal }     from './ui/CombatModal.js';
import { VictoryModal }    from './ui/VictoryModal.js';
import { Game }            from './core/Game.js';
import { AI }              from './core/AI.js';
import { Logger }          from './services/Logger.js';
import { AudioService }    from './services/AudioService.js';
import { StorageService }  from './services/StorageService.js';
import { TurnTimer }       from './services/TurnTimer.js';
import { getValidPlacementCells } from './core/Rules.js';
import { GAME_PHASES, TURN_DURATION_SECONDS, UNIT_DEFINITIONS, GAME_MODES, UNIT_TYPES, ARMY_SIZE } from './config.js';

document.addEventListener('DOMContentLoaded', () => {
  // main.js fait le lien entre le moteur, les vues, le timer, l'IA, l'audio et la sauvegarde.
  const animView      = new AnimationView();
  const menuView      = new MenuView();
  const boardView     = new BoardView(
    document.getElementById('game-board'),
    document.getElementById('board-labels-cols'),
    document.getElementById('board-labels-rows'),
  );
  const hudView        = new HudView();
  const modalView      = new ModalView(document.getElementById('rules-modal'));
  const placementView  = new PlacementView(document.getElementById('placement-reserve'));
  const combatModal    = new CombatModal(document.getElementById('combat-modal'));
  const victoryModal   = new VictoryModal(document.getElementById('victory-modal'));
  const logger         = new Logger(document.getElementById('game-log'));
  const ai             = new AI();
  const turnTimer      = new TurnTimer();

  boardView.onCellDrop(({ row, col, type }) => {
    if (!currentGame || isBusy) return;
    const snapshot = currentGame.getSnapshot();
    if (snapshot.phase !== GAME_PHASES.PLACEMENT) return;
    placementView.clearSelection();
    handlePlacement(row, col, type, snapshot);
  });

  const rulesModalTitle = document.getElementById('modal-title');
  const rulesModalBody = document.querySelector('#rules-modal .modal__body');
  const initialRulesTitle = rulesModalTitle?.textContent ?? '';
  const initialRulesBody = rulesModalBody?.innerHTML ?? '';
  const endTurnButton = document.getElementById('btn-end-turn');

  const btnSettings    = document.getElementById('btn-settings');
  const settingsModal  = document.getElementById('settings-modal');
  const btnSmClose     = document.getElementById('btn-sm-close');
  const btnSmResume    = document.getElementById('btn-sm-resume');
  const smSfxToggle    = document.getElementById('sm-sfx-toggle');
  const smMusicToggle  = document.getElementById('sm-music-toggle');
  const menuSfxToggle  = document.getElementById('menu-sfx-toggle');
  const menuMusicToggle = document.getElementById('menu-music-toggle');
  const btnSmSave      = document.getElementById('btn-sm-save');
  const btnSmRestart   = document.getElementById('btn-sm-restart');
  const btnSmMenu      = document.getElementById('btn-sm-menu');
  const btnSmReset     = document.getElementById('btn-sm-reset');
  const moveActionButton   = document.querySelector('[data-action="move"]');
  const attackActionButton = document.querySelector('[data-action="attack"]');
  const defendButton       = document.getElementById('btn-defend');
  const eventBanner        = document.getElementById('event-banner');
  const eventBannerName    = document.getElementById('event-banner-name');
  const eventBannerDesc    = document.getElementById('event-banner-desc');
  const initiativeModal = document.getElementById('initiative-modal');
  const initiativeMessage = document.getElementById('initiative-message');
  const initiativeButton = document.getElementById('btn-roll-initiative');
  const initiativeDieP1 = document.getElementById('initiative-die-p1');
  const initiativeDieP2 = document.getElementById('initiative-die-p2');
  const initiativeCardP1 = document.getElementById('initiative-card-p1');
  const initiativeCardP2 = document.getElementById('initiative-card-p2');
  const turnBanner = document.getElementById('turn-banner');
  const turnBannerLabel = document.getElementById('turn-banner-label');
  const armyModal       = document.getElementById('army-modal');
  const armyPlayerLabel = document.getElementById('army-player-label');
  const armyCountEl     = document.getElementById('army-count');
  const armyCardsEl     = document.getElementById('army-cards');
  const btnConfirmArmy  = document.getElementById('btn-confirm-army');
  const btnCancelArmy   = document.getElementById('btn-cancel-army');

  /** @type {Game|null} */
  let currentGame = null;
  let isBusy = false;
  let lastTurnKey = '';
  let lastTimerKey = '';
  let turnWarningSent = false;
  let turnCriticalSent = false;
  let lastTimerTick = -1;
  let restoredTimerRemaining = TURN_DURATION_SECONDS;
  let hasRestoredTimerValue = false;
  let gameStats = { combats: 0, timedOutTurns: 0, kills: {} };
  let settingsPaused = false;
  let playerCompositions = {};
  let playerNames = {};
  let armyCounts = { soldier: 0, cavalry: 0, tank: 0 };
  let _armyOnConfirm = null;
  let _armyCancelFn = null;
  let _currentArmyPlayerId = 1;

  const onboardingPanel     = document.getElementById('onboarding-panel');
  const btnDismissOnboarding = document.getElementById('btn-dismiss-onboarding');

  btnDismissOnboarding?.addEventListener('click', () => {
    if (onboardingPanel) onboardingPanel.hidden = true;
  });

  applySavedSettings();
  updateResumeButton();

  // Le navigateur bloque parfois l'audio avant la première interaction.
  document.addEventListener('pointerdown', () => AudioService.unlock(), { once: true });

  document.addEventListener('click', e => {
    if (e.target instanceof HTMLElement && e.target.closest('button')) {
      AudioService.playClick();
    }
  });

  // La même préférence audio est visible dans le menu et dans la pause.
  btnSettings?.addEventListener('click', openSettingsModal);
  settingsModal?.querySelector('.modal__backdrop')?.addEventListener('click', closeSettingsModal);
  btnSmClose?.addEventListener('click', closeSettingsModal);
  btnSmResume?.addEventListener('click', closeSettingsModal);

  smSfxToggle?.addEventListener('change', () => setSoundEnabled(smSfxToggle.checked));
  smMusicToggle?.addEventListener('change', () => setMusicEnabled(smMusicToggle.checked));
  menuSfxToggle?.addEventListener('change', () => setSoundEnabled(menuSfxToggle.checked));
  menuMusicToggle?.addEventListener('change', () => setMusicEnabled(menuMusicToggle.checked));

  btnSmSave?.addEventListener('click', () => {
    logger.add('Partie sauvegardée.', 'system');
    saveProgress();
    closeSettingsModal();
  });

  btnSmRestart?.addEventListener('click', () => {
    closeSettingsModal();
    confirmAction(
      'Recommencer',
      'Voulez-vous recommencer une nouvelle partie avec un nouvel army builder ?',
      () => {
        StorageService.clearGame();
        updateResumeButton();
        startArmyBuilderPhase(currentGame?.mode ?? GAME_MODES.VS_AI);
      },
    );
  });

  btnSmMenu?.addEventListener('click', () => {
    closeSettingsModal();
    hudView.hideUnitPicker();
    placementView.hide();
    boardView.disablePlacementDropZones();
    currentGame = null;
    stopTurnTimer();
    lastTimerKey = '';
    updateResumeButton();
    closeInitiativeModal();
    animView.showScreen('menu-screen');
  });

  btnSmReset?.addEventListener('click', () => {
    closeSettingsModal();
    confirmAction(
      'Réinitialiser',
      'Voulez-vous effacer la sauvegarde et revenir au menu principal ?',
      () => {
        StorageService.clearGame();
        currentGame = null;
        logger.clear();
        hudView.hideUnitPicker();
        placementView.hide();
        boardView.disablePlacementDropZones();
        stopTurnTimer();
        lastTimerKey = '';
        updateResumeButton();
        animView.clearVictory();
        closeInitiativeModal();
        animView.showScreen('menu-screen');
      },
    );
  });

  animView.runSplash(() => {
    document.getElementById('app').hidden = false;
    animView.showScreen('menu-screen');
  });

  menuView.onStart(mode => {
    if (StorageService.hasSavedGame()) {
      confirmAction(
        'Nouvelle partie',
        'Une sauvegarde existe déjà. Voulez-vous la supprimer et commencer une nouvelle partie ?',
        () => {
          StorageService.clearGame();
          updateResumeButton();
          startArmyBuilderPhase(mode);
        },
      );
      return;
    }

    startArmyBuilderPhase(mode);
  });

  bindResumeAction(() => {
    const save = StorageService.loadGame();
    if (!save) {
      updateResumeButton();
      return;
    }

    resumeSavedGame(save);
  });

  initiativeButton?.addEventListener('click', () => {
    startInitiativeRoll();
  });

  btnConfirmArmy?.addEventListener('click', confirmArmySelection);
  btnCancelArmy?.addEventListener('click', () => {
    closeArmyModal();
    if (_armyCancelFn) {
      const fn = _armyCancelFn;
      _armyCancelFn = null;
      fn();
    } else if (!currentGame || currentGame.getSnapshot().phase === GAME_PHASES.GAME_OVER) {
      animView.showScreen('menu-screen');
    }
  });

  function startNewGame(mode, compositions = null) {
    ai.setDifficulty(menuView.selectedDifficulty);
    gameStats = { combats: 0, timedOutTurns: 0, kills: {} };
    currentGame = new Game(mode);
    const fogOfWar = document.getElementById('fog-toggle')?.checked ?? false;
    currentGame.start(compositions, { fogOfWar, playerNames });
    animView.clearVictory();
    restoreRulesModal();
    hudView.hideUnitPicker();
    stopTurnTimer();
    restoredTimerRemaining = TURN_DURATION_SECONDS;
    hasRestoredTimerValue = false;
    lastTurnKey = '';

    const snapshot = currentGame.getSnapshot();
    renderGame(snapshot);
    logger.clear();
    logger.add('Début de partie : lancer de dé initial.', 'system');

    animView.showScreen('game-screen');
    refreshTurnUX(snapshot, { force: true });
    beginInitiativeSequence();
    showOnboarding();
    syncPlacementView();
  }

  function showOnboarding() {
    if (!onboardingPanel) return;
    onboardingPanel.hidden = false;
    setTimeout(() => {
      if (onboardingPanel) onboardingPanel.hidden = true;
    }, 12000);
  }

  menuView.onRules(triggerEl => {
    restoreRulesModal();
    modalView.open(triggerEl);
  });

  menuView.onHistory?.(() => openHistoryModal());

  boardView.onCellClick(({ row, col }) => {
    // On bloque les clics pendant le tour de l'IA ou pendant une modale de combat.
    if (!currentGame || isBusy) return;

    const snapshot = currentGame.getSnapshot();
    if (snapshot.phase === GAME_PHASES.INITIATIVE) return;
    if (snapshot.phase === GAME_PHASES.PLACEMENT) {
      handlePlacement(row, col, placementView.getSelectedType(), snapshot);
      return;
    }

    if (snapshot.phase === GAME_PHASES.GAME_OVER) return;

    handlePlayingClick(row, col, snapshot).catch(() => {
      isBusy = false;
      refreshGameView();
      logger.add("L'action n'a pas pu se terminer. Réessayez.", 'warning');
    });
  });

  moveActionButton?.addEventListener('click', () => {
    if (!currentGame?.getSnapshot().selectedUnit) return;
    logger.add("Cliquez sur une case surlignée pour déplacer l'unité sélectionnée.", 'system');
  });

  attackActionButton?.addEventListener('click', () => {
    if (!currentGame?.getSnapshot().selectedUnit) return;
    logger.add('Cliquez sur une case ennemie rouge adjacente pour attaquer.', 'system');
  });

  defendButton?.addEventListener('click', () => {
    if (!currentGame || isBusy) return;
    const activePlayerId = currentGame.getSnapshot().activePlayer?.id ?? 1;
    const result = currentGame.defendUnit();
    logger.add(result.message, result.ok ? `p${activePlayerId}` : 'info');
    if (result.event) logEvent(result.event);
    refreshGameView();
    saveProgress();
    runAIIfNeeded();
  });

  endTurnButton?.addEventListener('click', () => {
    if (!currentGame || isBusy) return;
    hudView.hideUnitPicker();

    const activePlayer = currentGame.getSnapshot().activePlayer;
    logger.add(`${activePlayer.name} termine son tour.`, `p${activePlayer.id}`);

    const { event } = currentGame.nextTurn();
    if (event) logEvent(event);
    refreshGameView();
    logCurrentTurn();
    saveProgress();
    runAIIfNeeded();
  });


  function handlePlacement(row, col, type, snapshot) {
    // Pendant le placement, Game garde la règle et la vue garde juste la réserve.
    const result = currentGame.placeNextUnit(row, col, type);
    placementView.clearSelection();
    logger.add(result.message, result.ok ? `p${snapshot.activePlayer.id}` : 'info');

    if (result.type === 'placement-complete') {
      logger.add('Fin du placement initial.', 'system');
      logger.add('Début de la phase de jeu.', 'system');
    } else if (result.ok) {
      const nextSnapshot = currentGame.getSnapshot();
      logger.add(getPlacementPrompt(nextSnapshot), `p${nextSnapshot.activePlayer.id}`);
    }

    refreshGameView();
    syncPlacementView();
    applyActionFeedback(result, row, col);
    saveProgress();
    runAIIfNeeded();
  }

  function syncPlacementView() {
    if (!currentGame) {
      placementView.hide();
      boardView.disablePlacementDropZones();
      return;
    }

    const snapshot = currentGame.getSnapshot();
    if (snapshot.phase !== GAME_PHASES.PLACEMENT || snapshot.activePlayer?.isAI) {
      placementView.hide();
      boardView.disablePlacementDropZones();
      return;
    }

    const player = snapshot.activePlayer;
    const queue  = snapshot.unitsToPlace?.[player.id] ?? [];
    // La réserve reste côté vue pour éviter de mélanger DOM et logique métier.
    placementView.show(player, queue, ARMY_SIZE);
    boardView.enablePlacementDropZones(getValidPlacementCells(player.id));
  }

  async function handlePlayingClick(row, col, snapshot) {
    // Si plusieurs unités sont sur la même case, on laisse le joueur choisir laquelle jouer.
    hudView.hideUnitPicker();

    const isValidMoveTarget = snapshot.selectedUnit
      && snapshot.validMoves?.some(m => m.row === row && m.col === col);

    const ownUnitsOnCell = snapshot.board[row][col].getUnitsForPlayer(snapshot.activePlayer);
    if (ownUnitsOnCell.length > 0 && !isValidMoveTarget) {
      const availableUnits = currentGame.getAvailableUnitsAt(row, col);

      if (availableUnits.length > 1) {
        hudView.showUnitPicker(availableUnits, unitId => {
          if (!currentGame) return;
          const result = currentGame.selectUnitById(unitId);
          const activePlayer = currentGame.getSnapshot().activePlayer;
          logger.add(result.message, result.ok ? `p${activePlayer.id}` : 'info');
          refreshGameView();
          applyActionFeedback(result, row, col);
          saveProgress();
        });
        return;
      }

      const result = currentGame.selectUnit(row, col);
      logger.add(result.message, result.ok ? `p${snapshot.activePlayer.id}` : 'info');
      refreshGameView();
      applyActionFeedback(result, row, col);
      saveProgress();
      return;
    }

    const selectedUnit = snapshot.selectedUnit;
    const isAttackTarget       = snapshot.attackableCells?.some(t => t.row === row && t.col === col);
    const isRangedAttackTarget = snapshot.rangedAttackableCells?.some(t => t.row === row && t.col === col);

    const slideFrom = (selectedUnit && !isAttackTarget && !isRangedAttackTarget && isValidMoveTarget)
      ? { row: selectedUnit.row, col: selectedUnit.col, type: selectedUnit.type, ownerId: selectedUnit.owner.id }
      : null;

    // On capture les infos avant le combat car l'unité perdante sera retirée du modèle.
    const isCombat = selectedUnit && (isAttackTarget || isRangedAttackTarget);
    let atkInfo = null;
    let defInfo = null;
    if (isCombat) {
      atkInfo = unitInfoFrom(selectedUnit);
      const defUnit = snapshot.board[row][col]?.units?.find(u => u.owner.id !== selectedUnit.owner.id);
      if (defUnit) defInfo = unitInfoFrom(defUnit);
    }

    const result = selectedUnit
      ? (isAttackTarget
          ? currentGame.attackSelectedUnit(row, col)
          : isRangedAttackTarget
            ? currentGame.attackRangedUnit(row, col)
            : currentGame.moveSelectedUnit(row, col))
      : currentGame.selectUnit(row, col);

    logger.add(result.message, resolveLogType(result, snapshot.activePlayer.id));

    trackCombatStats(result, atkInfo);

    applyActionFeedback(result, row, col);

    if (result.ok && result.combat && atkInfo && defInfo) {
      isBusy = true;
      refreshGameView();
      await combatModal.show(atkInfo, defInfo, result.combat, false);
      isBusy = false;
    }

    if (result.ok && (result.type === 'move' || result.type === 'combat' || result.type === 'ranged-combat')) {
      if (result.event) logEvent(result.event);
      logCurrentTurn();
    } else if (result.ok && result.type === 'game-over') {
      logger.add(`${result.winner.name} remporte la partie.`, 'victory');
    }

    if (result.ok && result.type === 'move' && slideFrom) {
      try {
        await animView.animateUnitSlide(slideFrom.row, slideFrom.col, row, col, slideFrom.type, slideFrom.ownerId);
      } catch (_) { /* animation failed silently, game continues */ }
    }

    refreshGameView();

    if (result.ok && result.type === 'game-over') {
      showGameOver(result.winner);
    }

    saveProgress();
    runAIIfNeeded();
  }

  function refreshGameView() {
    if (!currentGame) return;

    const snapshot = currentGame.getSnapshot();
    boardView.update(snapshot.board, snapshot);
    hudView.update({ ...snapshot, isBusy });
    hudView.updateCasualties(snapshot);
    refreshTurnUX(snapshot);
  }

  function renderGame(snapshot) {
    boardView.render();
    boardView.update(snapshot.board, snapshot);
    hudView.initPlayers(snapshot.players);
    hudView.update({ ...snapshot, isBusy });
    hudView.updateCasualties(snapshot);
    refreshTurnUX(snapshot, { force: true });
  }

  function getPlacementPrompt(snapshot) {
    const unit = UNIT_DEFINITIONS[snapshot.nextUnitType];
    if (!unit) return `${snapshot.activePlayer.name} doit placer une unité.`;
    return `${snapshot.activePlayer.name} doit placer ${unit.label} (${unit.symbol}).`;
  }

  function showGameOver(winner, { persistHistory = true } = {}) {
    if (!currentGame) return;
    const snapshot = currentGame.getSnapshot();
    const loserSnap = snapshot.players.find(p => p.id !== winner.id);

    // On enregistre l'historique seulement à la vraie fin de partie, pas à chaque reprise d'une sauvegarde terminée.
    if (persistHistory) {
      StorageService.saveHistory({
        date:               new Date().toISOString(),
        winner:             { name: winner.name, id: winner.id },
        loser:              { name: loserSnap?.name ?? '—', id: loserSnap?.id ?? 0 },
        mode:               currentGame.mode,
        turns:              snapshot.turn,
        combats:            gameStats.combats,
        winnerTerritories:  snapshot.players.find(p => p.id === winner.id)?.territories ?? 0,
        loserTerritories:   loserSnap?.territories ?? 0,
      });
    }

    // Update fallen column titles with actual player names
    const t1 = document.getElementById('vm-fallen-1-title');
    const t2 = document.getElementById('vm-fallen-2-title');
    if (t1) t1.textContent = snapshot.players[0]?.name ?? 'Joueur 1';
    if (t2) t2.textContent = snapshot.players[1]?.name ?? 'Joueur 2';

    const savedMode = currentGame.mode;
    const savedWinner = winner;
    const savedSnapshot = snapshot;
    const savedStats = { ...gameStats };

    const vmCallbacks = {
      onReplay: () => {
        StorageService.clearGame();
        updateResumeButton();
        startArmyBuilderPhase(savedMode, () => {
          victoryModal.show(savedWinner, savedSnapshot, savedStats, vmCallbacks);
        });
      },
      onMenu: () => {
        currentGame = null;
        stopTurnTimer();
        lastTimerKey = '';
        updateResumeButton();
        animView.showScreen('menu-screen');
      },
    };

    victoryModal.show(winner, snapshot, gameStats, vmCallbacks);
  }

  function showGameOverFromSnapshot(snapshot) {
    if (snapshot.winner) showGameOver(snapshot.winner, { persistHistory: false });
  }

  const historyModal     = document.getElementById('history-modal');
  const historyModalBody = document.getElementById('history-modal-body');
  const btnHistoryClose  = document.getElementById('btn-history-close');

  btnHistoryClose?.addEventListener('click', closeHistoryModal);
  historyModal?.querySelector('.modal__backdrop')?.addEventListener('click', closeHistoryModal);

  function openHistoryModal() {
    renderHistoryList();
    historyModal?.removeAttribute('hidden');
    btnHistoryClose?.focus();
  }

  function closeHistoryModal() {
    historyModal?.setAttribute('hidden', '');
  }

  function renderHistoryList() {
    if (!historyModalBody) return;
    const list = StorageService.loadHistory();

    if (list.length === 0) {
      historyModalBody.innerHTML = `
        <div class="history-empty">
          <span class="history-empty__icon" aria-hidden="true">🏳</span>
          <p>Aucune partie terminée pour le moment.</p>
        </div>`;
      return;
    }

    const MODES = { 'vs-ai': 'vs IA', 'vs-player': 'vs Joueur' };

    const items = list.map((entry, i) => {
      const date = new Date(entry.date);
      const dateStr = date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
      const timeStr = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const modeLabel = MODES[entry.mode] ?? entry.mode;
      const winnerClass = entry.winner.id === 1 ? 'player-one' : 'player-two';
      const loserClass  = entry.loser.id  === 1 ? 'player-one' : 'player-two';

      return `
        <article class="history-entry" aria-label="Partie ${i + 1}">
          <div class="history-entry__header">
            <span class="history-entry__index">#${list.length - i}</span>
            <span class="history-entry__date">${dateStr} · ${timeStr}</span>
            <span class="history-entry__mode-badge">${modeLabel}</span>
          </div>
          <div class="history-entry__result">
            <span class="history-entry__name history-entry__name--winner history-entry__name--${winnerClass}">
              ★ ${entry.winner.name}
            </span>
            <span class="history-entry__vs">bat</span>
            <span class="history-entry__name history-entry__name--${loserClass}">
              ${entry.loser.name}
            </span>
          </div>
          <div class="history-entry__stats">
            <span class="history-entry__stat">
              <span class="history-entry__stat-val">${entry.turns}</span> tours
            </span>
            <span class="history-entry__sep">·</span>
            <span class="history-entry__stat">
              <span class="history-entry__stat-val">${entry.combats}</span> combats
            </span>
            <span class="history-entry__sep">·</span>
            <span class="history-entry__stat">
              Territoires
              <span class="history-entry__stat-val history-entry__stat-val--winner">${entry.winnerTerritories}</span>
              –
              <span class="history-entry__stat-val">${entry.loserTerritories}</span>
            </span>
          </div>
        </article>`;
    }).join('');

    historyModalBody.innerHTML = `
      <div class="history-list">${items}</div>
      <div class="history-footer">
        <button class="btn btn--ghost btn--small" id="btn-clear-history" type="button">
          Effacer l'historique
        </button>
      </div>`;

    document.getElementById('btn-clear-history')?.addEventListener('click', () => {
      StorageService.clearHistory();
      renderHistoryList();
    }, { once: true });
  }

  function restoreRulesModal() {
    if (!rulesModalTitle || !rulesModalBody) return;

    rulesModalTitle.textContent = initialRulesTitle;
    rulesModalBody.innerHTML = initialRulesBody;
  }

  function confirmAction(title, message, onConfirm) {
    const modal = document.getElementById('rules-modal');
    const heading = document.getElementById('modal-title');
    const body = modal?.querySelector('.modal__body');
    if (!modal || !heading || !body) return;

    heading.textContent = title;
    body.innerHTML = `
      <section class="rules-section">
        <p>${message}</p>
        <div class="modal-actions">
          <button class="btn btn--primary" id="btn-confirm-action" type="button">Confirmer</button>
          <button class="btn btn--secondary" id="btn-cancel-action" type="button">Annuler</button>
        </div>
      </section>
    `;

    modalView.open();
    document.getElementById('btn-confirm-action')?.addEventListener('click', () => {
      modalView.close();
      restoreRulesModal();
      onConfirm();
    }, { once: true });
    document.getElementById('btn-cancel-action')?.addEventListener('click', () => {
      modalView.close();
      restoreRulesModal();
    }, { once: true });
  }

  function resumeSavedGame(save) {
    try {
      currentGame = new Game(save.game.mode);
      currentGame.restore(save.game);
      applySettings(save.settings ?? {});
      logger.restore(save.log);
      hudView.hideUnitPicker();
      restoredTimerRemaining = save.game.turnTimeLeft ?? TURN_DURATION_SECONDS;
      hasRestoredTimerValue = true;
      lastTurnKey = '';

      const snapshot = currentGame.getSnapshot();
      animView.clearVictory();
      restoreRulesModal();
      renderGame(snapshot);
      animView.showScreen('game-screen');
      showGameOverFromSnapshot(snapshot);
      syncPlacementView();

      if (snapshot.phase === GAME_PHASES.INITIATIVE && !snapshot.initialRoll?.resolved) {
        beginInitiativeSequence(true);
      } else {
        runAIIfNeeded();
      }
    } catch (error) {
      currentGame = null;
      logger.clear();
      stopTurnTimer();
      lastTimerKey = '';
      StorageService.clearGame();
      updateResumeButton();
      closeInitiativeModal();
      animView.showScreen('menu-screen');
      console.warn('[Storage] Impossible de reprendre la partie sauvegardée.', error);
    }
  }

  function saveProgress() {
    if (!currentGame) return;
    if (typeof currentGame.serialize !== 'function') {
      console.warn('[Storage] Partie non sauvegardée : méthode serialize() indisponible.');
      return;
    }

    try {
      const gameState = currentGame.serialize();
      // Le timer vit dans main.js, donc on l'ajoute juste avant la sauvegarde.
      gameState.turnTimeLeft = turnTimer.remaining || restoredTimerRemaining || TURN_DURATION_SECONDS;
      StorageService.saveGame(gameState, logger.getHistory(), getSettings());
      updateResumeButton();
    } catch (error) {
      console.warn('[Storage] Impossible de sauvegarder la partie.', error);
    }
  }

  function updateResumeButton() {
    if (typeof menuView.setResumeVisible === 'function') {
      menuView.setResumeVisible(StorageService.hasSavedGame());
      return;
    }

    const resumeButton = document.getElementById('btn-resume');
    if (resumeButton) resumeButton.hidden = !StorageService.hasSavedGame();
  }

  function bindResumeAction(callback) {
    if (typeof menuView.onResume === 'function') {
      menuView.onResume(callback);
      return;
    }

    document.getElementById('btn-resume')?.addEventListener('click', callback);
  }

  function beginInitiativeSequence(isResume = false) {
    const snapshot = currentGame?.getSnapshot();
    if (!snapshot || snapshot.phase !== GAME_PHASES.INITIATIVE) return;

    openInitiativeModal();
    updateInitiativeDice(snapshot.initialRoll?.rolls ?? {});

    if (initiativeMessage) {
      initiativeMessage.textContent = isResume
        ? 'La partie reprend avant la phase de placement. Lancez les dés pour reprendre.'
        : 'Lancez les dés pour déterminer qui commence.';
    }

    if (initiativeButton) {
      initiativeButton.disabled = false;
      initiativeButton.textContent = 'Lancer les dés';
      initiativeButton.focus();
    }
  }

  function startInitiativeRoll() {
    if (!currentGame) return;
    const snapshot = currentGame.getSnapshot();
    if (snapshot.phase !== GAME_PHASES.INITIATIVE) return;

    initiativeButton?.setAttribute('disabled', 'true');
    initiativeMessage && (initiativeMessage.textContent = 'Les dés roulent...');
    animateInitiativeDice();

    window.setTimeout(() => {
      if (!currentGame) return;

      const result = currentGame.rollInitiative();
      if (!result.ok) return;

      updateInitiativeDice(result.rolls);
      logInitiativeResult(result);

      if (result.type === 'initiative-tie') {
        initiativeMessage && (initiativeMessage.textContent = 'Égalité, relance des dés...');
        initiativeButton && (initiativeButton.textContent = 'Relance...');
        window.setTimeout(() => startInitiativeRoll(), 1200);
        return;
      }

      highlightInitiativeWinner(result.winner?.id ?? null);
      initiativeMessage && (initiativeMessage.textContent = `${result.winner.name} commence la partie.`);

      window.setTimeout(() => {
        closeInitiativeModal();
        const nextSnapshot = currentGame.getSnapshot();
        refreshGameView();
        logger.add('Début de partie : phase de placement.', 'system');
        logger.add(getPlacementPrompt(nextSnapshot), `p${nextSnapshot.activePlayer.id}`);
        syncPlacementView();
        saveProgress();
        runAIIfNeeded();
      }, 1300);
    }, 950);
  }

  function openInitiativeModal() {
    initiativeModal?.removeAttribute('hidden');
    clearInitiativeWinner();
    initiativeButton?.focus();
  }

  function closeInitiativeModal() {
    initiativeModal?.setAttribute('hidden', '');
    initiativeButton && (initiativeButton.disabled = false);
  }

  function animateInitiativeDice() {
    [initiativeDieP1, initiativeDieP2].forEach(die => {
      if (!die) return;
      die.classList.remove('initiative-die--rolling');
      die.offsetWidth;
      die.classList.add('initiative-die--rolling');
    });
  }

  function updateInitiativeDice(rolls = {}) {
    if (initiativeDieP1) initiativeDieP1.textContent = rolls[1] ?? '—';
    if (initiativeDieP2) initiativeDieP2.textContent = rolls[2] ?? '—';
  }

  function highlightInitiativeWinner(winnerId) {
    clearInitiativeWinner();
    if (winnerId === 1) initiativeCardP1?.classList.add('initiative-card--winner');
    if (winnerId === 2) initiativeCardP2?.classList.add('initiative-card--winner');
  }

  function clearInitiativeWinner() {
    initiativeCardP1?.classList.remove('initiative-card--winner');
    initiativeCardP2?.classList.remove('initiative-card--winner');
  }

  function logInitiativeResult(result) {
    const rolls = result.rolls ?? {};
    logger.add(`Initiative : Joueur 1 obtient ${rolls[1]} et Joueur 2 obtient ${rolls[2]}.`, 'system');
    if (result.type === 'initiative-tie') {
      logger.add('Égalité, relance des dés.', 'info');
    } else if (result.winner) {
      logger.add(`${result.winner.name} gagne l'initiative et commence le placement.`, `p${result.winner.id}`);
    }
  }

  function refreshTurnUX(snapshot, { force = false } = {}) {
    syncTurnBanner(snapshot, force);
    syncTurnTimer(snapshot);
  }

  function syncTurnBanner(snapshot, force = false) {
    if (!snapshot || snapshot.phase === GAME_PHASES.INITIATIVE) return;

    const turnKey = `${snapshot.phase}:${snapshot.turn}:${snapshot.activePlayer?.id ?? 'none'}:${snapshot.winner?.id ?? 'none'}`;
    if (!force && turnKey === lastTurnKey) return;

    lastTurnKey = turnKey;
    if (snapshot.activePlayer?.id) {
      hudView.flashTurnChange(snapshot.activePlayer.id);
    }
    showTurnBanner(snapshot);
  }

  function showTurnBanner(snapshot) {
    if (!turnBanner || !turnBannerLabel || !snapshot) return;

    const label = snapshot.phase === GAME_PHASES.GAME_OVER
      ? `${snapshot.winner?.name ?? 'Victoire'}`
      : `Tour de ${snapshot.activePlayer?.isAI ? "l'IA" : snapshot.activePlayer?.name}`;

    turnBanner.hidden = false;
    turnBannerLabel.textContent = label;
    turnBanner.classList.remove('turn-banner--show');
    turnBanner.offsetWidth;
    turnBanner.classList.add('turn-banner--show');

    window.setTimeout(() => {
      if (turnBanner) turnBanner.hidden = true;
    }, 1900);
  }

  function syncTurnTimer(snapshot) {
    if (!snapshot || snapshot.phase === GAME_PHASES.GAME_OVER || snapshot.phase === GAME_PHASES.INITIATIVE) {
      stopTurnTimer(false);
      lastTimerKey = '';
      hudView.updateTimer(restoredTimerRemaining, { paused: true });
      return;
    }

    if (snapshot.activePlayer?.isAI || isBusy || settingsPaused) {
      stopTurnTimer(false);
      hudView.updateTimer(restoredTimerRemaining, { paused: true });
      return;
    }

    const timerKey = `${snapshot.phase}:${snapshot.turn}:${snapshot.activePlayer?.id ?? 'none'}`;
    if (turnTimer.running && timerKey === lastTimerKey) return;

    lastTimerKey = timerKey;
    const seconds = hasRestoredTimerValue
      ? (restoredTimerRemaining || TURN_DURATION_SECONDS)
      : TURN_DURATION_SECONDS;
    hasRestoredTimerValue = false;
    restoredTimerRemaining = TURN_DURATION_SECONDS;
    startTurnTimer(seconds);
  }

  function startTurnTimer(seconds) {
    turnWarningSent = false;
    turnCriticalSent = false;
    lastTimerTick = -1;
    turnTimer.start(
      seconds,
      remaining => {
        restoredTimerRemaining = remaining;

        // On prévient une seule fois pour éviter de spammer le journal.
        if (remaining <= 8 && !turnWarningSent) {
          logger.add('Moins de 10 secondes !', 'warning');
          AudioService.playTimerWarning();
          turnWarningSent = true;
        }

        if (remaining <= 3 && remaining !== lastTimerTick) {
          lastTimerTick = remaining;
          if (remaining > 0) AudioService.playTimerTick();
        }

        hudView.updateTimer(remaining, {
          urgent:   remaining <= 8,
          critical: remaining <= 3,
          total:    seconds,
        });
      },
      () => {
        handleTurnTimeout();
      },
    );
  }

  function stopTurnTimer(resetValue = true) {
    turnTimer.stop();
    if (resetValue) {
      restoredTimerRemaining = TURN_DURATION_SECONDS;
      hasRestoredTimerValue = false;
    }
  }

  function handleTurnTimeout() {
    if (!currentGame) return;

    gameStats.timedOutTurns++;
    const snapshot = currentGame.getSnapshot();
    if (snapshot.phase === GAME_PHASES.PLAYING) {
      const result = currentGame.handleTimeExpired();
      logger.add(result.message, 'timer');
      if (result.event) logEvent(result.event);
      if (result.type === 'game-over') {
        refreshGameView();
        showGameOver(result.winner);
        saveProgress();
        return;
      }
      refreshGameView();
      logCurrentTurn();
      saveProgress();
      runAIIfNeeded();
      return;
    }

    if (snapshot.phase === GAME_PHASES.PLACEMENT) {
      const target = getPlacementFallbackCell(snapshot.activePlayer?.id ?? 1);
      if (!target) {
        logger.add('Temps écoulé : aucune case de placement disponible.', 'info');
        return;
      }

      logger.add("Temps écoulé : placement automatique de l'unité.", 'system');
      const result = currentGame.placeNextUnit(target.row, target.col);
      logger.add(result.message, result.ok ? `p${snapshot.activePlayer.id}` : 'info');

      if (result.type === 'placement-complete') {
        logger.add('Fin du placement initial.', 'system');
        logger.add('Début de la phase de jeu.', 'system');
      } else if (result.ok) {
        const nextSnapshot = currentGame.getSnapshot();
        logger.add(getPlacementPrompt(nextSnapshot), `p${nextSnapshot.activePlayer.id}`);
      }

      refreshGameView();
      syncPlacementView();
      saveProgress();
      runAIIfNeeded();
    }
  }

  function getPlacementFallbackCell(playerId) {
    const rowRange = playerId === 1 ? [0, 1] : [6, 7];
    const preferredRows = playerId === 1 ? [1, 0] : [6, 7];
    const preferredCols = [3, 4, 2, 5, 1, 6, 0, 7];

    for (const row of preferredRows) {
      if (!rowRange.includes(row)) continue;
      for (const col of preferredCols) {
        return { row, col };
      }
    }

    return null;
  }

  function getSettings() {
    return {
      soundEnabled: AudioService.enabled,
      musicEnabled: AudioService.musicEnabled,
    };
  }

  function applySavedSettings() {
    applySettings(StorageService.loadSettings());
  }

  function applySettings(settings = {}) {
    if (typeof settings.soundEnabled === 'boolean') AudioService.setEnabled(settings.soundEnabled);
    if (typeof settings.musicEnabled === 'boolean') AudioService.setMusicEnabled(settings.musicEnabled);
    syncSettingsUI();
  }

  function setSoundEnabled(enabled) {
    AudioService.setEnabled(enabled);
    syncSettingsUI();
    StorageService.saveSettings(getSettings());
  }

  function setMusicEnabled(enabled) {
    AudioService.setMusicEnabled(enabled);
    syncSettingsUI();
    StorageService.saveSettings(getSettings());
  }

  function syncSettingsUI() {
    if (smSfxToggle) smSfxToggle.checked = AudioService.enabled;
    if (smMusicToggle) smMusicToggle.checked = AudioService.musicEnabled;
    if (menuSfxToggle) menuSfxToggle.checked = AudioService.enabled;
    if (menuMusicToggle) menuMusicToggle.checked = AudioService.musicEnabled;
  }

  function openSettingsModal() {
    syncSettingsUI();
    settingsModal?.removeAttribute('hidden');
    settingsPaused = true;
    const snapshot = currentGame?.getSnapshot();
    stopTurnTimer(false);
    if (snapshot) hudView.updateTimer(restoredTimerRemaining, { paused: true });
    btnSmResume?.focus();
  }

  function closeSettingsModal() {
    settingsModal?.setAttribute('hidden', '');
    settingsPaused = false;
    const snapshot = currentGame?.getSnapshot();
    if (snapshot?.phase === GAME_PHASES.PLAYING && !snapshot.activePlayer?.isAI && !isBusy) {
      hasRestoredTimerValue = true;
      syncTurnTimer(snapshot);
    }
  }

  function runAIIfNeeded() {
    if (!currentGame || isBusy) return;

    const snapshot = currentGame.getSnapshot();
    if (!snapshot.activePlayer?.isAI || snapshot.phase === GAME_PHASES.GAME_OVER) return;

    // On passe par un petit délai pour que le tour de l'IA reste lisible visuellement.
    isBusy = true;
    refreshGameView();
    logger.add('Le PC réfléchit...', 'ai');

    setTimeout(async () => {
      if (!currentGame) {
        isBusy = false;
        return;
      }

      try {
        const freshSnapshot = currentGame.getSnapshot();
        if (freshSnapshot.phase === GAME_PHASES.PLACEMENT) {
          playAIPlacement(freshSnapshot);
        } else if (freshSnapshot.phase === GAME_PHASES.PLAYING) {
          await playAITurn(freshSnapshot);
        }
      } finally {
        isBusy = false;
        refreshGameView();
        syncPlacementView();
        runAIIfNeeded();
      }
    }, 800);
  }

  function playAIPlacement(snapshot) {
    const target = ai.choosePlacement(snapshot, snapshot.activePlayer);
    if (!target) {
      logger.add('Le PC ne trouve aucune case de placement valide.', 'info');
      return;
    }

    const result = currentGame.placeNextUnit(target.row, target.col);
    logger.add(result.message, result.ok ? `p${snapshot.activePlayer.id}` : 'info');

    if (result.type === 'placement-complete') {
      logger.add('Fin du placement initial.', 'system');
      logger.add('Début de la phase de jeu.', 'system');
    } else if (result.ok) {
      const nextSnapshot = currentGame.getSnapshot();
      logger.add(getPlacementPrompt(nextSnapshot), `p${nextSnapshot.activePlayer.id}`);
    }
    saveProgress();
    applyActionFeedback(result, target.row, target.col);
  }

  async function playAITurn(snapshot) {
    const action = ai.chooseAction(snapshot, snapshot.activePlayer);

    if (action.type === 'pass') {
      logger.add('Le PC passe son tour.', 'system');
      const { event } = currentGame.nextTurn();
      if (event) logEvent(event);
      logCurrentTurn();
      saveProgress();
      return;
    }

    // Capturer les infos des combattants AVANT l'attaque
    const isAIAttack = action.type === 'attack' || action.type === 'ranged-attack';
    let atkInfo = null;
    let defInfo = null;
    let aiSlideUnitType = null;
    if (action.type === 'move') {
      aiSlideUnitType = snapshot.board[action.unit.row]?.[action.unit.col]?.units
        ?.find(u => u.owner.id === snapshot.activePlayer.id)?.type ?? null;
    }
    if (isAIAttack) {
      const aiUnit = snapshot.board[action.unit.row]?.[action.unit.col]?.units
        ?.find(u => u.owner.id === snapshot.activePlayer.id);
      const defUnit = snapshot.board[action.target.row]?.[action.target.col]?.units
        ?.find(u => u.owner.id !== snapshot.activePlayer.id);
      if (aiUnit)  atkInfo = unitInfoFrom(aiUnit);
      if (defUnit) defInfo = unitInfoFrom(defUnit);
    }

    const selection = currentGame.selectUnit(action.unit.row, action.unit.col);
    if (!selection.ok) {
      logger.add(selection.message, 'info');
      currentGame.nextTurn();
      logCurrentTurn();
      saveProgress();
      return;
    }
    AudioService.playSelect();

    const result = action.type === 'attack'
      ? currentGame.attackSelectedUnit(action.target.row, action.target.col)
      : action.type === 'ranged-attack'
        ? currentGame.attackRangedUnit(action.target.row, action.target.col)
        : currentGame.moveSelectedUnit(action.target.row, action.target.col);

    logger.add(result.message, resolveLogType(result, snapshot.activePlayer.id));

    if (!result.ok) {
      applyActionFeedback(result, action.target.row, action.target.col);
      const { event } = currentGame.nextTurn();
      if (event) logEvent(event);
      logCurrentTurn();
      saveProgress();
      return;
    }

    trackCombatStats(result, atkInfo);

    applyActionFeedback(result, action.target.row, action.target.col);

    if (result.ok && result.combat && atkInfo && defInfo) {
      refreshGameView();
      await combatModal.show(atkInfo, defInfo, result.combat, true);
    }

    if (result.ok && result.type === 'move' && aiSlideUnitType) {
      try {
        await animView.animateUnitSlide(
          action.unit.row, action.unit.col,
          action.target.row, action.target.col,
          aiSlideUnitType, snapshot.activePlayer.id,
        );
      } catch (_) { /* animation failed silently */ }
    }

    if (result.event) logEvent(result.event);

    if (result.type === 'game-over') {
      logger.add(`${result.winner.name} remporte la partie.`, 'victory');
      refreshGameView();
      showGameOver(result.winner);
      saveProgress();
      return;
    }

    logCurrentTurn();
    saveProgress();
  }

  function logCurrentTurn() {
    const snapshot = currentGame?.getSnapshot();
    if (!snapshot?.activePlayer) return;
    logger.add(`Tour ${snapshot.turn} — ${snapshot.activePlayer.name} joue.`, 'system');
  }

  function unitInfoFrom(unit) {
    return {
      label:      unit.label,
      symbol:     unit.symbol,
      type:       unit.type,
      playerId:   unit.owner.id,
      playerName: unit.owner.name,
    };
  }

  function trackCombatStats(result, atkInfo) {
    if (!result.ok) return;
    if (result.type !== 'combat' && result.type !== 'ranged-combat' && !(result.type === 'game-over' && result.combat)) return;
    gameStats.combats++;
    if (result.combat?.winner === 'attacker' && atkInfo?.type) {
      gameStats.kills[atkInfo.type] = (gameStats.kills[atkInfo.type] ?? 0) + 1;
    }
  }

  function startArmyBuilderPhase(mode, onCancel = null) {
    playerCompositions = {};
    playerNames = {};
    // On prépare toujours l'armée avant de créer la partie pour garder Game concentré sur le match.
    openArmyBuilder('Joueur 1 — Choisissez votre armée', 'player-one', 1, comp1 => {
      playerCompositions[1] = comp1;
      if (mode === GAME_MODES.VS_PLAYER) {
        openArmyBuilder('Joueur 2 — Choisissez votre armée', 'player-two', 2, comp2 => {
          playerCompositions[2] = comp2;
          startNewGame(mode, playerCompositions);
        });
      } else {
        playerCompositions[2] = ai.chooseArmy(menuView.selectedDifficulty);
        startNewGame(mode, playerCompositions);
      }
    }, onCancel);
  }

  function openArmyBuilder(headerText, playerClass, playerId, onConfirm, onCancel = null) {
    armyCounts = { soldier: 0, cavalry: 0, tank: 0 };
    _armyOnConfirm = onConfirm;
    _armyCancelFn = onCancel;
    _currentArmyPlayerId = playerId;
    if (armyPlayerLabel) armyPlayerLabel.textContent = headerText;

    const nameInput = document.getElementById('army-player-name');
    if (nameInput) {
      nameInput.value = '';
      nameInput.placeholder = playerClass === 'player-one' ? 'Ex. Alice' : 'Ex. Bob';
    }

    buildArmyCards(playerClass);
    syncArmyUI();
    armyModal?.removeAttribute('hidden');
    setTimeout(() => nameInput?.focus(), 60);
  }

  function buildArmyCards(playerClass) {
    if (!armyCardsEl) return;

    const units = [
      { type: UNIT_TYPES.SOLDIER, key: 'soldier' },
      { type: UNIT_TYPES.CAVALRY, key: 'cavalry' },
      { type: UNIT_TYPES.TANK,    key: 'tank'    },
    ];

    armyCardsEl.innerHTML = units.map(({ type, key }) => {
      const def = UNIT_DEFINITIONS[type];
      const moveLabel = def.maxMove === 2 ? '1-2 cases' : '1 case';
      return `
        <div class="army-card" data-unit="${key}" role="group" aria-label="${def.label}">
          <div class="army-card__piece">
            <div class="unit-piece unit-piece--${type} unit-piece--${playerClass}" data-type="${type}" aria-hidden="true">
              <span class="unit-piece__frame"></span>
              <span class="unit-piece__icon"></span>
              <span class="unit-piece__glyph">${def.symbol}</span>
            </div>
          </div>
          <div class="army-card__info">
            <span class="army-card__name">${def.label}</span>
            <dl class="army-card__stats">
              <dt>Force</dt><dd>${def.strength}</dd>
              <dt>Mouvement</dt><dd>${moveLabel}</dd>
            </dl>
          </div>
          <div class="army-card__controls">
            <button class="army-qty-btn army-qty-btn--minus" type="button"
                    data-unit="${key}" data-delta="-1"
                    aria-label="Retirer un ${def.label}">−</button>
            <span class="army-qty-count" id="army-qty-${key}" aria-live="polite">0</span>
            <button class="army-qty-btn army-qty-btn--plus" type="button"
                    data-unit="${key}" data-delta="1"
                    aria-label="Ajouter un ${def.label}">+</button>
          </div>
        </div>
      `;
    }).join('');

    armyCardsEl.addEventListener('click', handleArmyBtnClick);
  }

  function handleArmyBtnClick(e) {
    const btn = e.target.closest('.army-qty-btn');
    if (!btn) return;

    const unitKey = btn.dataset.unit;
    const delta   = Number(btn.dataset.delta);
    if (!unitKey || isNaN(delta)) return;

    const currentCount = armyCounts[unitKey] ?? 0;
    const total        = getTotalArmyUnits();

    if (delta > 0 && total >= ARMY_SIZE) return;
    if (delta < 0 && currentCount <= 0) return;

    armyCounts[unitKey] = currentCount + delta;
    syncArmyUI();
  }

  function getTotalArmyUnits() {
    return Object.values(armyCounts).reduce((s, n) => s + n, 0);
  }

  function syncArmyUI() {
    const total = getTotalArmyUnits();
    if (armyCountEl) armyCountEl.textContent = String(total);
    if (btnConfirmArmy) btnConfirmArmy.disabled = total !== ARMY_SIZE;

    Object.entries(armyCounts).forEach(([key, count]) => {
      const countEl = document.getElementById(`army-qty-${key}`);
      if (countEl) countEl.textContent = String(count);

      const card = armyCardsEl?.querySelector(`.army-card[data-unit="${key}"]`);
      card?.classList.toggle('army-card--active', count > 0);

      const minusBtn = armyCardsEl?.querySelector(`.army-qty-btn--minus[data-unit="${key}"]`);
      if (minusBtn) minusBtn.disabled = count <= 0;

      const plusBtn = armyCardsEl?.querySelector(`.army-qty-btn--plus[data-unit="${key}"]`);
      if (plusBtn) plusBtn.disabled = total >= ARMY_SIZE;
    });
  }

  function closeArmyModal() {
    armyModal?.setAttribute('hidden', '');
  }

  function confirmArmySelection() {
    const total = getTotalArmyUnits();
    if (total !== ARMY_SIZE) return;

    const rawName = document.getElementById('army-player-name')?.value?.trim() ?? '';
    if (rawName) playerNames[_currentArmyPlayerId] = rawName;

    const composition = [];
    Object.entries(armyCounts).forEach(([key, count]) => {
      for (let i = 0; i < count; i++) composition.push(key);
    });

    closeArmyModal();
    _armyOnConfirm?.(composition);
  }

  function logEvent(event) {
    if (!event) return;
    logger.add(`Événement — ${event.name} : ${event.desc}`, 'system');
    showEventBanner(event);
  }

  function showEventBanner(event) {
    if (!eventBanner || !eventBannerName || !eventBannerDesc) return;

    if (eventBannerName) eventBannerName.textContent = event.name;
    if (eventBannerDesc) eventBannerDesc.textContent = event.desc;

    eventBanner.hidden = false;
    eventBanner.classList.remove('event-banner--show');
    eventBanner.offsetWidth;
    eventBanner.classList.add('event-banner--show');

    window.setTimeout(() => {
      if (eventBanner) eventBanner.hidden = true;
    }, 3200);
  }

  function resolveLogType(result, activePlayerId) {
    if (!result.ok) return 'info';
    if (result.type === 'ranged-combat') return 'ranged';
    if (result.type === 'combat' || result.type === 'game-over') return 'attack';
    if (result.effects?.includes('trap'))    return 'trap';
    if (result.effects?.includes('bonus'))   return 'bonus';
    if (result.effects?.includes('ability')) return 'ability';
    if (result.type === 'move') return 'move';
    return `p${activePlayerId}`;
  }

  function applyActionFeedback(result, row, col) {
    if (!result.ok) {
      animView.animateInvalid(row, col);
      AudioService.playInvalid();
      return;
    }

    if (!result.type) {
      AudioService.playSelect();
      return;
    }

    if (result.type === 'move' || result.type === 'placement') {
      animView.animateMove(row, col);
      if (result.effects?.includes('trap')) {
        animView.animateTrap(row, col);
        AudioService.playTrap();
      } else if (result.effects?.includes('bonus')) {
        animView.animateBonus(row, col);
        AudioService.playBonus();
      } else {
        AudioService.playMove();
      }
      if (result.effects?.includes('ability')) {
        AudioService.playAbility();
      }
      return;
    }

    if (result.type === 'ranged-combat') {
      animView.animateCombat(row, col, result.combat?.winner);
      AudioService.playAttack();
      return;
    }

    if (result.type === 'combat' || (result.type === 'game-over' && result.combat)) {
      animView.animateCombat(row, col, result.combat?.winner);
      AudioService.playAttack();
      if (result.type === 'game-over') {
        animView.animateVictory(result.winner.id);
        AudioService.playVictory();
      }
      return;
    }

    if (result.type === 'game-over') {
      animView.animateMove(row, col);
      animView.animateVictory(result.winner.id);
      AudioService.playMove();
      AudioService.playVictory();
    }
  }
});
