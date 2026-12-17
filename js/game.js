(function initGameModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Main G0161: Space Leak Game Coordinator.
   * Manages Level 1 (Phases 1–4) & Level 2 (Phase 5+) gameplay, moving obstacles,
   * interactive puzzles, Level Select, HUD telemetry, scoring, and save state.
   */
  class SpaceLeakGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.audio = new SpaceLeak.AudioEngine();
      this.spriteSheet = new SpaceLeak.AstronautSpriteSheet();
      this.particles = new SpaceLeak.ParticleSystem();
      this.oxygen = new SpaceLeak.OxygenSystem();
      this.repairSystem = new SpaceLeak.RepairSystem();
      this.obstacleSystem = new SpaceLeak.ObstacleSystem();
      this.hud = new SpaceLeak.HUDController();
      this.renderer = new SpaceLeak.SpaceshipRenderer(this.canvas, this.spriteSheet);

      this.electricalPuzzle = new SpaceLeak.ElectricalPuzzleController(this.audio, {
        onClose: (solved, challengeId) => this._handlePuzzleClose(solved, challengeId),
      });
      this.engineeringPuzzle = new SpaceLeak.EngineeringPuzzleController(this.audio, {
        onClose: (solved, challengeId) => this._handlePuzzleClose(solved, challengeId),
      });

      this.dialogs = {
        intro: document.getElementById('intro-dialog'),
        pause: document.getElementById('pause-dialog'),
        complete: document.getElementById('complete-dialog'),
        failed: document.getElementById('failed-dialog'),
        nextPhase: document.getElementById('next-phase-dialog'),
        levelSelect: document.getElementById('level-select-dialog'),
        victory: document.getElementById('victory-dialog'),
      };

      this.mode = 'MENU'; // 'MENU' | 'INTRO' | 'PLAYING' | 'PUZZLE' | 'PAUSED' | 'FAILED' | 'COMPLETED_ANIM' | 'COMPLETED'
      this.currentPhaseNumber = 1;
      this.level = null;
      this.player = null;
      this.phase5Progress = null;
      this.oxygenPickups = [];
      this.reactorCountdown = null;
      this.phaseElapsed = 0;
      this.rescueAnimDuration = 3.8;
      this.rescueAnimProgress = 0;
      this.securityUnlockAnnounced = false;
      this.lastCountdownTickSec = null;
      this.score = 0;
      this.simTime = 0;
      this.completionAnimTimer = 0;
      this.lastTimestamp = 0;
      this.announcedLowO2 = false;
      this.lastNearLeakId = null;

      // Touch pad preference: 'auto' | 'on' | 'off'
      this.touchMode = 'auto';

      this.input = new SpaceLeak.InputController({
        onInteract: () => this.handleInteractAction(),
        onRepairTool: () => this.handleRepairToolAction(),
        onPause: () => this.togglePause(),
      });

      this._buildMenuDynamicPanels();
      this._bindUIEvents();
      this._updateTouchVisibility();
      this._loadPhaseState(1);
      this._syncHUD();
      const savedInit = SpaceLeak.Progression.load();
      this.hud.syncProgression(savedInit);
      this._syncMenuCardsProgression(savedInit);

      this.lastTimestamp = performance.now();
      global.requestAnimationFrame((ts) => this._frame(ts));
    }

    _buildMenuDynamicPanels() {
      const levels = [3, 4, 5];
      for (let idx = 0; idx < levels.length; idx += 1) {
        const lvl = levels[idx];
        const container = document.getElementById(`menu-dynamic-panel-${lvl}`);
        if (!container) continue;
        container.innerHTML = '';
        const phases = SpaceLeak.LevelRegistry.phases.filter((p) => p.level === lvl);
        for (let i = 0; i < phases.length; i += 1) {
          const entry = phases[i];
          const box = document.createElement('div');
          box.className = 'mission-select-box';
          if (i === phases.length - 1) box.classList.add('is-featured');

          const badgeRow = document.createElement('div');
          badgeRow.className = 'mission-badge-row';

          const pBadge = document.createElement('span');
          pBadge.className = 'badge badge-cyan';
          pBadge.textContent = `PHASE ${entry.phase}`;

          const dBadge = document.createElement('span');
          dBadge.className = `badge ${lvl === 5 ? 'badge-red' : 'badge-orange'}`;
          dBadge.textContent = entry.difficulty || `L${lvl}`;

          badgeRow.appendChild(pBadge);
          badgeRow.appendChild(dBadge);

          const title = document.createElement('h2');
          title.className = 'mission-card-title';
          title.textContent = entry.shortLabel || `Phase ${entry.phase}`;

          const desc = document.createElement('p');
          desc.className = 'mission-card-desc';
          desc.textContent = entry.desc || entry.title;

          const ctaRow = document.createElement('div');
          ctaRow.className = 'menu-cta-row';

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn ${i === phases.length - 1 ? 'btn-primary' : 'btn-secondary'}`;
          btn.id = `btn-start-phase${entry.phase}`;
          btn.textContent = `Play Phase ${entry.phase}`;

          ctaRow.appendChild(btn);
          box.appendChild(badgeRow);
          box.appendChild(title);
          box.appendChild(desc);
          box.appendChild(ctaRow);
          container.appendChild(box);
        }
      }
    }

    _syncMenuCardsProgression(savedData) {
      const high = Number(savedData?.highestUnlockedPhase || 1);
      const sandbox = Boolean(savedData?.sandboxAllUnlocked);
      for (let p = 8; p <= 20; p += 1) {
        const btn = document.getElementById(`btn-start-phase${p}`);
        if (!btn) continue;
        const unlocked = sandbox || p <= high;
        btn.disabled = !unlocked;
        btn.textContent = unlocked ? `Play Phase ${p}` : `Locked (Clear P${p - 1})`;
      }
    }

    _bindUIEvents() {
      // Main menu start buttons (Phases 1–20), Level tabs & Level Select
      for (let phaseNum = 1; phaseNum <= 20; phaseNum += 1) {
        const btnId = phaseNum === 1 ? 'btn-start-level1' : `btn-start-phase${phaseNum}`;
        document.getElementById(btnId)?.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playUiClick();
          this.startPhaseWithIntro(phaseNum);
        });
      }

      const tabButtons = document.querySelectorAll('#menu-level-tabs .menu-level-tab');
      const tabPanels = document.querySelectorAll('#menu-level-panels .menu-level-panel');
      tabButtons.forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playUiClick();
          const targetLvl = tabBtn.getAttribute('data-level-tab');
          tabButtons.forEach((b) => {
            const active = b === tabBtn;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-selected', String(active));
          });
          tabPanels.forEach((panel) => {
            const active = panel.getAttribute('data-level-panel') === targetLvl;
            panel.classList.toggle('is-active', active);
          });
        });
      });

      document.getElementById('btn-open-level-select')?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this._openLevelSelect();
      });

      document.getElementById('btn-unlock-all-preview')?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        const saved = SpaceLeak.Progression.unlockAllPreview();
        this.hud.syncProgression(saved);
        this._syncMenuCardsProgression(saved);
        this._openLevelSelect();
      });

      document.getElementById('btn-level-select-close')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.levelSelect.returnValue = 'close';
        this.dialogs.levelSelect.close();
      });

      document.getElementById('btn-level-select-back')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.levelSelect.returnValue = 'close';
        this.dialogs.levelSelect.close();
      });

      // Victory dialog (Phase 20 campaign completion)
      document.getElementById('btn-win-restart')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.victory.returnValue = 'restart';
        this.dialogs.victory.close();
      });

      document.getElementById('btn-win-levels')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.victory.returnValue = 'level_select';
        this.dialogs.victory.close();
      });

      document.getElementById('btn-win-menu')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.victory.returnValue = 'menu';
        this.dialogs.victory.close();
      });

      this.dialogs.victory?.addEventListener('cancel', (e) => {
        e.preventDefault();
      });

      this.dialogs.victory?.addEventListener('close', () => {
        const action = this.dialogs.victory.returnValue;
        this.dialogs.victory.returnValue = '';
        if (action === 'restart') {
          this.startPhaseWithIntro(1);
        } else if (action === 'level_select') {
          this.returnToMainMenu();
          this._openLevelSelect();
        } else {
          this.returnToMainMenu();
        }
      });

      this.dialogs.levelSelect?.addEventListener('close', () => {
        const action = this.dialogs.levelSelect.returnValue;
        this.dialogs.levelSelect.returnValue = '';
        if (action.startsWith('play:')) {
          const targetPhase = Number(action.split(':')[1]);
          if (Number.isFinite(targetPhase)) {
            this.startPhaseWithIntro(targetPhase);
          }
        }
      });

      // Intro dialog controls (Start Mission, Close button, or Esc starts mission)
      document.getElementById('btn-start-mission')?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.dialogs.intro.returnValue = 'start';
        this.dialogs.intro.close();
      });

      document.getElementById('btn-intro-close')?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.dialogs.intro.returnValue = 'start';
        this.dialogs.intro.close();
      });

      this.dialogs.intro?.addEventListener('close', () => {
        this.dialogs.intro.returnValue = '';
        if (this.mode === 'INTRO') {
          this.beginPlay();
        }
      });

      // HUD toolbar actions
      document.getElementById('btn-pause')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.togglePause();
      });

      document.getElementById('btn-audio-toggle')?.addEventListener('click', (e) => {
        const next = !this.audio.isEnabled();
        this.audio.setEnabled(next);
        if (next && this.mode === 'PLAYING') {
          this.audio.startAmbient();
        }
        if (next) this.audio.playUiClick();
        this._updateToggleButtons();
        if (e.detail > 0 && this.mode === 'PLAYING') {
          this.canvas?.focus();
        }
      });

      document.getElementById('btn-touch-toggle')?.addEventListener('click', (e) => {
        this.audio.playUiClick();
        const currentlyVisible = document.body.getAttribute('data-touch-active') === 'true';
        this.touchMode = currentlyVisible ? 'off' : 'on';
        this._updateTouchVisibility();
        if (e.detail > 0 && this.mode === 'PLAYING') {
          this.canvas?.focus();
        }
      });

      global.addEventListener('resize', () => this._updateTouchVisibility());

      // Pause modal actions
      document.getElementById('btn-resume-mission')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.pause.returnValue = 'resume';
        this.dialogs.pause.close();
      });

      document.getElementById('btn-pause-close')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.pause.returnValue = 'resume';
        this.dialogs.pause.close();
      });

      document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.pause.returnValue = 'restart';
        this.dialogs.pause.close();
      });

      document.getElementById('btn-pause-menu')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.pause.returnValue = 'menu';
        this.dialogs.pause.close();
      });

      this.dialogs.pause?.addEventListener('close', () => {
        const action = this.dialogs.pause.returnValue;
        this.dialogs.pause.returnValue = '';
        if (action === 'restart') {
          this.restartCurrentPhase();
        } else if (action === 'menu') {
          this.returnToMainMenu();
        } else if (this.mode === 'PAUSED') {
          this.resumePlay();
        }
      });

      // Completion modal actions
      document.getElementById('btn-continue-phase')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.complete.returnValue = 'continue';
        this.dialogs.complete.close();
      });

      document.getElementById('btn-complete-restart')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.complete.returnValue = 'restart';
        this.dialogs.complete.close();
      });

      document.getElementById('btn-complete-level-select')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.complete.returnValue = 'level_select';
        this.dialogs.complete.close();
      });

      document.getElementById('btn-complete-menu')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.complete.returnValue = 'menu';
        this.dialogs.complete.close();
      });

      this.dialogs.complete?.addEventListener('cancel', (e) => {
        e.preventDefault();
      });

      this.dialogs.complete?.addEventListener('close', () => {
        const action = this.dialogs.complete.returnValue;
        this.dialogs.complete.returnValue = '';
        if (action === 'continue') {
          this._handleContinueToNextPhase();
        } else if (action === 'restart') {
          this.restartCurrentPhase();
        } else if (action === 'level_select') {
          this.returnToMainMenu();
          this._openLevelSelect();
        } else if (action === 'menu') {
          this.returnToMainMenu();
        }
      });

      // Next-phase / Level 2 unlock modal actions
      document.getElementById('btn-next-close')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.nextPhase.returnValue = 'menu';
        this.dialogs.nextPhase.close();
      });

      document.getElementById('btn-next-level-select')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.nextPhase.returnValue = 'level_select';
        this.dialogs.nextPhase.close();
      });

      document.getElementById('btn-next-replay')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.nextPhase.returnValue = 'replay';
        this.dialogs.nextPhase.close();
      });

      document.getElementById('btn-next-menu')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.nextPhase.returnValue = 'menu';
        this.dialogs.nextPhase.close();
      });

      this.dialogs.nextPhase?.addEventListener('close', () => {
        const action = this.dialogs.nextPhase.returnValue;
        this.dialogs.nextPhase.returnValue = '';
        if (action === 'replay') {
          this.restartCurrentPhase();
        } else if (action === 'level_select') {
          this.returnToMainMenu();
          this._openLevelSelect();
        } else {
          this.returnToMainMenu();
        }
      });

      // Mission Failed modal actions
      document.getElementById('btn-failed-retry')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.failed.returnValue = 'retry';
        this.dialogs.failed.close();
      });

      document.getElementById('btn-failed-menu')?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.dialogs.failed.returnValue = 'menu';
        this.dialogs.failed.close();
      });

      this.dialogs.failed?.addEventListener('cancel', (e) => {
        e.preventDefault();
      });

      this.dialogs.failed?.addEventListener('close', () => {
        const action = this.dialogs.failed.returnValue;
        this.dialogs.failed.returnValue = '';
        if (action === 'retry') {
          this.restartCurrentPhase();
        } else if (action === 'menu') {
          this.returnToMainMenu();
        }
      });
    }

    _updateTouchVisibility() {
      const isCoarse = global.matchMedia('(pointer: coarse)').matches;
      const isNarrow = global.innerWidth <= 860;
      const active =
        this.touchMode === 'on' || (this.touchMode === 'auto' && (isCoarse || isNarrow));
      document.body.setAttribute('data-touch-active', active ? 'true' : 'false');
      this._updateToggleButtons();
    }

    _updateToggleButtons() {
      const touchActive = document.body.getAttribute('data-touch-active') === 'true';
      this.hud.syncToggles(this.audio.isEnabled(), touchActive);
    }

    _loadPhaseState(phaseNumber) {
      const entry = SpaceLeak.LevelRegistry.getPhase(phaseNumber);
      if (!entry || typeof entry.getData !== 'function') return;

      this.currentPhaseNumber = phaseNumber;
      this.level = entry.getData();
      if (this.canvas && this.level.world) {
        this.canvas.width = this.level.world.width;
        this.canvas.height = this.level.world.height;
      }
      this.player = {
        x: this.level.spawn.x,
        y: this.level.spawn.y,
        radius: this.level.spawn.radius,
        speed: this.level.spawn.speed,
        direction: this.level.spawn.direction,
        animTimer: 0,
        animFrame: 0,
        hasRepairTool: false,
        health: 100,
        invulnTimer: 0,
        stunTimer: 0,
      };
      this.phase5Progress = {
        enteredMaintenance: false,
        exitReached: false,
        doorUnlockedAnnounced: false,
      };
      this.oxygenPickups = Array.isArray(this.level.oxygenPickups)
        ? this.level.oxygenPickups.map((p) => ({
            ...p,
            collected: false,
            usesRemaining: p.maxUses ?? 1,
            usedOnce: false,
          }))
        : [];
      this.reactorCountdown =
        typeof this.level.reactorCountdown === 'number' ? this.level.reactorCountdown : null;
      this.phaseElapsed = 0;
      this.rescueAnimProgress = 0;
      this.securityUnlockAnnounced = false;
      this.lastCountdownTickSec = null;
      this.score = 0;
      this.completionAnimTimer = 0;
      this.announcedLowO2 = false;
      this.lastNearLeakId = null;

      this.particles.clear();
      this.oxygen.reset(this.level.oxygen);
      this.repairSystem.loadLeaks(this.level.leaks, {
        allPatchedMessage: this.level.allPatchedMessage,
      });
      this.obstacleSystem.loadObstacles(this.level.movingObstacles || []);
    }

    _populateIntroDialog() {
      const intro = this.level.intro;
      if (!intro) return;

      document.getElementById('intro-eyebrow').textContent = intro.eyebrow;
      document.getElementById('intro-title').textContent = intro.title;
      document.getElementById('intro-brief').textContent = intro.brief;

      const listEl = document.getElementById('intro-steps');
      if (listEl) {
        listEl.innerHTML = '';
        for (let i = 0; i < intro.steps.length; i += 1) {
          const li = document.createElement('li');
          li.textContent = intro.steps[i];
          listEl.appendChild(li);
        }
      }
    }

    _openLevelSelect() {
      const listEl = document.getElementById('level-select-list');
      const summaryEl = document.getElementById('level-select-summary');
      const unlockAllBtn = document.getElementById('btn-unlock-all-preview');
      const saved = SpaceLeak.Progression.load();
      const preserved = SpaceLeak.Progression.getPreservedTotalScore();

      if (summaryEl) {
        summaryEl.textContent = `Completed: ${saved.completedPhases.length}/20 Phases · Career Score: ${preserved}${saved.gameCompleted ? ' · CAMPAIGN SAVED ★' : ''}`;
      }

      if (unlockAllBtn) {
        const allReady = saved.sandboxAllUnlocked || saved.highestUnlockedPhase >= 20;
        unlockAllBtn.disabled = allReady;
        unlockAllBtn.textContent = allReady ? 'All 20 Phases Unlocked' : 'Unlock All Phases (Preview)';
      }

      const levelTitles = {
        1: 'LEVEL 1 – BEGINNER TRAINING (PHASES 1–4)',
        2: 'LEVEL 2 – MOVING OBSTACLES (PHASES 5–8)',
        3: 'LEVEL 3 – OXYGEN EMERGENCY (PHASES 9–12)',
        4: 'LEVEL 4 – ADVANCED SURVIVAL (PHASES 13–16)',
        5: 'LEVEL 5 – FINAL SPACE RESCUE (PHASES 17–20)',
      };

      if (listEl) {
        listEl.innerHTML = '';
        const phases = SpaceLeak.LevelRegistry.phases;
        let currentGroup = 0;
        for (let i = 0; i < phases.length; i += 1) {
          const entry = phases[i];
          if (entry.level !== currentGroup) {
            currentGroup = entry.level;
            const hdr = document.createElement('div');
            hdr.className = 'level-select-group-hdr';
            hdr.textContent = levelTitles[currentGroup] || `LEVEL ${currentGroup}`;
            listEl.appendChild(hdr);
          }

          const isPlayable = entry.playable && typeof entry.getData === 'function';
          const isCompleted = saved.completedPhases.includes(entry.phase);
          const isUnlocked = Boolean(
            saved.sandboxAllUnlocked || entry.phase <= saved.highestUnlockedPhase
          );
          const best = Number(saved.bestScores[entry.phase] || 0);

          const row = document.createElement('div');
          row.className = 'level-select-row';
          if (isCompleted) row.classList.add('is-completed');
          if (!isUnlocked) row.classList.add('is-locked');

          const meta = document.createElement('div');
          meta.className = 'level-select-meta';

          const nameEl = document.createElement('div');
          nameEl.className = 'level-select-name';
          nameEl.textContent = entry.title;

          const subEl = document.createElement('div');
          subEl.className = 'level-select-sub';
          if (isUnlocked && isPlayable) {
            subEl.textContent = `${isCompleted ? 'Completed ★' : 'Playable'} · Best Score: ${best}`;
          } else {
            subEl.textContent = `Locked — Complete Phase ${entry.phase - 1} to unlock`;
          }

          meta.appendChild(nameEl);
          meta.appendChild(subEl);
          row.appendChild(meta);

          const actionBtn = document.createElement('button');
          actionBtn.type = 'button';
          actionBtn.className = `btn btn-sm ${entry.phase === saved.highestUnlockedPhase ? 'btn-primary' : 'btn-secondary'}`;
          if (isUnlocked && isPlayable) {
            actionBtn.textContent = 'Play';
            actionBtn.addEventListener('click', () => {
              this.audio.playUiClick();
              this.dialogs.levelSelect.returnValue = `play:${entry.phase}`;
              this.dialogs.levelSelect.close();
            });
          } else {
            actionBtn.textContent = 'Locked';
            actionBtn.disabled = true;
          }

          row.appendChild(actionBtn);
          listEl.appendChild(row);
        }
      }

      if (!this.dialogs.levelSelect?.open) {
        this.dialogs.levelSelect?.showModal();
      }
    }

    startPhaseWithIntro(phaseNumber) {
      this._loadPhaseState(phaseNumber);
      this.mode = 'INTRO';
      document.body.setAttribute('data-screen', 'game');
      this.input.setGameplayActive(false);
      this._populateIntroDialog();
      this._syncHUD();
      this.dialogs.intro?.showModal();
    }

    beginPlay() {
      this.mode = 'PLAYING';
      document.body.setAttribute('data-screen', 'game');
      this.input.setGameplayActive(true);
      this.audio.startAmbient();
      if (this.level.startBanner) {
        this.repairSystem.showBanner(this.level.startBanner, 3.8);
      }
      this._syncHUD();
      this.canvas?.focus();

      const msg =
        this.level.phaseNumber >= 7
          ? `${this.level.name} started! ${this.level.intro?.brief || ''}`
          : this.level.phaseNumber === 6
            ? 'Level 2 Phase 6 started! Avoid the rotating laser barrier, moving platform, mechanical crusher, and patrol drone, repair all 3 damaged systems, and reach the exit door.'
            : this.level.phaseNumber === 5
              ? 'Level 2 Phase 5 started! Enter the maintenance area, collect the repair tool, avoid the moving obstacles, seal both oxygen leaks, and reach the exit door.'
              : this.level.phaseNumber === 4
                ? 'Final Training Mission started! Repair both oxygen leaks, restore the pressure system, reconnect the electrical panel, then activate the Emergency Switch inside the Control Room.'
                : this.level.phaseNumber === 3
                  ? 'Engineering bay damage detected! Repair the small pipe leak, turn the pressure valve, and restore the electrical panel.'
                  : this.level.phaseNumber === 2
                    ? 'Multiple oxygen leaks detected! Collect your repair tool and seal all three damaged sections.'
                    : 'Level 1 First Leak started. Collect the repair tool at the tool station, then approach the oxygen leak.';
      this.hud.announce(msg);
    }

    restartCurrentPhase() {
      this._loadPhaseState(this.currentPhaseNumber);
      this.beginPlay();
    }

    returnToMainMenu() {
      this.audio.stopAmbient();
      this._loadPhaseState(1);
      this.mode = 'MENU';
      document.body.setAttribute('data-screen', 'menu');
      this.input.setGameplayActive(false);
      const saved = SpaceLeak.Progression.load();
      this.hud.syncProgression(saved);
      this._syncMenuCardsProgression(saved);
      this._syncHUD();
    }

    togglePause() {
      if (this.mode === 'PLAYING') {
        this.mode = 'PAUSED';
        this.input.setGameplayActive(false);
        this.audio.stopAmbient();
        const pauseEyebrow = document.getElementById('pause-eyebrow');
        if (pauseEyebrow) {
          pauseEyebrow.textContent = `LEVEL ${this.level.levelNumber} · PHASE ${this.level.phaseNumber}`;
        }
        this._syncHUD();
        this.dialogs.pause?.showModal();
      } else if (this.mode === 'PAUSED' && this.dialogs.pause?.open) {
        this.dialogs.pause.returnValue = 'resume';
        this.dialogs.pause.close();
      }
    }

    resumePlay() {
      this.mode = 'PLAYING';
      this.input.setGameplayActive(true);
      this.audio.startAmbient();
      this._syncHUD();
      this.canvas?.focus();
    }

    _handleContinueToNextPhase() {
      const nextPhase = this.currentPhaseNumber + 1;
      const saved = SpaceLeak.Progression.unlockUpTo(nextPhase);
      this.hud.syncProgression(saved);
      this._syncMenuCardsProgression(saved);

      if (SpaceLeak.LevelRegistry.hasPlayablePhase(nextPhase)) {
        this.startPhaseWithIntro(nextPhase);
      } else {
        this.returnToMainMenu();
      }
    }

    _findNearbyPickup() {
      if (!this.player || !this.oxygenPickups || this.oxygenPickups.length === 0) return null;
      let nearest = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.oxygenPickups.length; i += 1) {
        const p = this.oxygenPickups[i];
        if (p.collected) continue;
        const isStation = p.kind === 'refill_station';
        if (isStation && (p.usesRemaining ?? 1) <= 0) continue;
        const radius = isStation ? 70 : 52;
        const dist = SpaceLeak.Collision.distance(this.player.x, this.player.y, p.x, p.y);
        if (dist <= radius && dist < bestDist) {
          nearest = p;
          bestDist = dist;
        }
      }
      return nearest;
    }

    _applyPickupEffect(pickup) {
      if (!pickup || pickup.collected) return false;
      const isStation = pickup.kind === 'refill_station';
      if (isStation && (pickup.usesRemaining ?? 1) <= 0) return false;

      const amount = Number(pickup.amount || 24);
      this.oxygen.current = Math.min(this.oxygen.max, this.oxygen.current + amount);
      this.announcedLowO2 = false;

      if (isStation) {
        pickup.usesRemaining = Math.max(0, (pickup.usesRemaining ?? 1) - 1);
      } else {
        pickup.collected = true;
      }

      if (!pickup.usedOnce) {
        pickup.usedOnce = true;
        this.score += 50;
      }

      this.particles.emitBurst(pickup.x, pickup.y, '#00e5ff', 14);
      this.particles.emitScorePopup(pickup.x, pickup.y - 24, `+${amount}% O₂`, '#00e5ff');
      this.audio.playRefillOxygen();
      this.repairSystem.showBanner(
        isStation ? `OXYGEN REFILLED (+${amount}%)!` : `${pickup.label || 'O₂ TANK'} COLLECTED (+${amount}%)!`,
        2.2
      );
      this.hud.announce(`Oxygen replenished by ${amount} percent. Current oxygen ${this.oxygen.getPercentage()} percent.`);
      return true;
    }

    _collectPickupIfNear() {
      const pickup = this._findNearbyPickup();
      if (!pickup) return false;
      return this._applyPickupEffect(pickup);
    }

    _isNearToolStation() {
      const station = this.level.toolStation;
      return SpaceLeak.Collision.isWithinRange(this.player, station, station.interactRadius);
    }

    _collectToolIfNear() {
      const station = this.level.toolStation;
      if (station.collected || !this._isNearToolStation()) {
        return false;
      }

      station.collected = true;
      this.player.hasRepairTool = true;
      const bonus = this.level.scoring.toolPickupBonus;
      this.score += bonus;
      this.particles.emitBurst(station.x, station.y, '#00e5ff', 18);
      this.particles.emitScorePopup(station.x, station.y - 26, bonus);
      this.audio.playToolPickup();

      const banner =
        this.level.phaseNumber === 6
          ? 'REPAIR TOOL COLLECTED! AVOID 4 HAZARDS & REPAIR 3 SYSTEMS!'
          : this.level.phaseNumber === 5
            ? 'REPAIR TOOL COLLECTED! AVOID HAZARDS & SEAL 2 LEAKS!'
            : this.level.phaseNumber === 4
              ? 'REPAIR TOOL COLLECTED! SEAL BOTH OXYGEN LEAKS!'
              : this.level.phaseNumber === 3
                ? 'REPAIR TOOL COLLECTED! PATCH THE SMALL PIPE LEAK'
                : this.level.leaks.length > 1
                  ? 'REPAIR TOOL COLLECTED! LOCATE ALL 3 OXYGEN LEAKS'
                  : 'REPAIR TOOL COLLECTED! APPROACH OXYGEN LEAK';
      this.repairSystem.showBanner(banner, 3.0);
      this.hud.announce('Repair tool collected. Approach a damaged section to interact.');
      return true;
    }

    _faceLeak(leak) {
      if (!leak) return;
      const dx = leak.emitX - this.player.x;
      const dy = leak.emitY - this.player.y;
      if (Math.abs(dx) >= Math.abs(dy)) {
        this.player.direction = dx < 0 ? 'left' : 'right';
      } else {
        this.player.direction = dy < 0 ? 'up' : 'down';
      }
    }

    _triggerRepairAction(sourceLabel) {
      if (this.mode !== 'PLAYING') return;

      if (this._collectToolIfNear()) {
        this._syncHUD();
        return;
      }

      if (this._collectPickupIfNear()) {
        this._syncHUD();
        return;
      }

      if (this._isNearExitDoor()) {
        if (this.repairSystem.allRepaired()) {
          this._completePhase5Exit();
        } else {
          this.audio.playDenied();
          const missionTot = this.repairSystem.getMissionProgress().total;
          const needThree = this.repairSystem.getTotalCount() > 2;
          const bannerMsg =
            this.level.phaseNumber >= 7
              ? `EXIT LOCKED — COMPLETE ALL ${missionTot} REPAIRS FIRST!`
              : needThree
                ? 'EXIT LOCKED — COMPLETE ALL 3 REPAIRS FIRST!'
                : 'EXIT LOCKED — REPAIR BOTH OXYGEN LEAKS FIRST!';
          this.repairSystem.showBanner(bannerMsg, 2.6);
          this.hud.announce(
            this.level.phaseNumber >= 7
              ? 'Exit door is locked until all repair missions are completed.'
              : needThree
                ? 'Exit door is locked until all 3 repairs are completed.'
                : 'Exit door is locked until both oxygen leaks are repaired.',
            true
          );
        }
        this._syncHUD();
        return;
      }

      const result = this.repairSystem.tryStartRepair(this.player);
      if (result.reason === 'open_puzzle') {
        this._faceLeak(result.leak);
        this.mode = 'PUZZLE';
        this.input.setGameplayActive(false);
        this.audio.playUiClick();
        if (result.leak.repairKind === 'electrical_panel') {
          this.electricalPuzzle.open(result.leak.id, result.leak.puzzleConfig);
        } else {
          this.engineeringPuzzle.open(result.leak);
        }
      } else if (result.reason === 'started') {
        this._faceLeak(result.leak);
        this.audio.playUiClick();
        const verb =
          result.leak.repairKind === 'pressure_valve'
            ? 'Turning pressure valve.'
            : result.leak.repairKind === 'emergency_switch'
              ? 'Activating emergency switch. Verifying spaceship systems.'
              : `${sourceLabel} Repairing ${result.leak.label}.`;
        this.hud.announce(verb);
      } else if (result.reason === 'locked') {
        this.audio.playDenied();
        this.hud.announce(
          'Control panel locked! Complete prerequisite system repairs first.',
          true
        );
      } else if (result.reason === 'missing_tool') {
        this.audio.playDenied();
        this.hud.announce('Collect the repair tool at the tool station first.', true);
      }
      this._syncHUD();
    }

    _enterCompletedAnim() {
      this.mode = 'COMPLETED_ANIM';
      this.input.setGameplayActive(false);
      if (this.level?.isFinalGameMission) {
        this.rescueAnimDuration = 3.8;
        this.completionAnimTimer = 3.8;
        this.rescueAnimProgress = 0;
        this.audio.playFinalRescue();
        this.repairSystem.showBanner('SHUTTLE RESCUE LAUNCH INITIATED!', 3.8);
      } else {
        this.completionAnimTimer = 1.45;
      }
    }

    _handlePuzzleClose(solved, challengeId) {
      if (this.mode !== 'PUZZLE') return;

      if (solved) {
        const completed = this.repairSystem.completeChallenge(challengeId);
        this.mode = 'PLAYING';
        if (completed) {
          this._onChallengeCompleted(completed);
        }
        if (this.repairSystem.allRepaired() && !this.level.exitDoor) {
          this._enterCompletedAnim();
        } else {
          this.input.setGameplayActive(true);
          this.canvas?.focus();
        }
      } else {
        this.mode = 'PLAYING';
        this.input.setGameplayActive(true);
        this.canvas?.focus();
      }
      this._syncHUD();
    }

    _onChallengeCompleted(leak) {
      this.particles.emitBurst(leak.emitX, leak.emitY, '#22e58a', 24);
      if (leak.repairKind === 'electrical_panel') {
        this.audio.playElectricalOnline();
      } else if (leak.repairKind === 'access_code') {
        this.audio.playSecurityUnlock();
        const gate = this.level.walls.find((w) => w.kind === 'security_gate');
        if (gate) {
          this.particles.emitBurst(gate.x + gate.w / 2, gate.y + gate.h / 2, '#22e58a', 24);
        }
      } else if (leak.repairKind === 'emergency_switch' || leak.repairKind === 'rescue_console') {
        this.audio.playSwitchActivate();
      } else {
        this.audio.playRepairComplete();
      }

      let pointsAwarded = this.level.scoring.leakRepairBase;
      const allDone = this.repairSystem.allRepaired();
      const endsOnRepair = !this.level.exitDoor;

      if (allDone && endsOnRepair) {
        const allBonus = this.level.scoring.allRepairedBonus || 0;
        const oxygenBonus = Math.round(this.oxygen.getExact() * this.level.scoring.oxygenMultiplier);
        const healthBonus = Math.round((this.player?.health || 100) * (this.level.scoring.healthMultiplier || 0));
        pointsAwarded += allBonus + oxygenBonus + healthBonus;
        this.score += pointsAwarded;
        const saved = SpaceLeak.Progression.recordPhaseCompletion(this.currentPhaseNumber, this.score, {
          repairs: this.repairSystem.getRepairedCount(),
          avoided: this.obstacleSystem.getAvoidedCount(),
          elapsedSeconds: this.phaseElapsed,
        });
        this.hud.syncProgression(saved);
        this._syncMenuCardsProgression(saved);
        this.hud.announce(this.level.allPatchedMessage);
      } else {
        this.score += pointsAwarded;
        const hasSwitch = Boolean(
          this.repairSystem.findByRepairKind('emergency_switch') ||
            this.repairSystem.findByRepairKind('rescue_console')
        );
        const switchUnlocked = hasSwitch && this.repairSystem.arePrecursorsComplete();
        const remaining = this.repairSystem.getActiveCount();
        let label = leak.repairedMessage || `Leak ${leak.number} repaired!`;
        if (hasSwitch && leak.drainRate > 0 && this.repairSystem.getActiveOxygenLeaks().length === 0) {
          label = 'ALL OXYGEN LEAKS REPAIRED!';
        }
        const suffix = allDone && this.level.exitDoor
          ? ` Exit door unlocked! Reach the exit door to complete Phase ${this.level.phaseNumber}.`
          : switchUnlocked
            ? ' Emergency control unlocked!'
            : ` ${remaining} objective${remaining === 1 ? '' : 's'} remaining.`;
        this.hud.announce(`${label}${suffix}`);
      }

      this.particles.emitScorePopup(leak.x, leak.y - 26, pointsAwarded);
    }

    handleInteractAction() {
      this._triggerRepairAction('Repair started.');
    }

    handleRepairToolAction() {
      this._triggerRepairAction('Repair tool active.');
    }

    _frame(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(0.05, Math.max(0, rawDt));

      this._update(dt, timestamp);
      this._render();

      global.requestAnimationFrame((ts) => this._frame(ts));
    }

    _update(dt, nowMs) {
      this.simTime += dt;

      const activeLeaks = this.repairSystem.getActiveLeaks();
      for (let i = 0; i < activeLeaks.length; i += 1) {
        const leak = activeLeaks[i];
        if (
          leak.repairKind === 'electrical_panel' ||
          leak.repairKind === 'access_code' ||
          leak.repairKind === 'navigation_panel'
        ) {
          this.particles.emitElectricSpark(dt, leak.id, leak.emitX, leak.emitY);
        } else if (leak.drainRate > 0) {
          this.particles.emitOxygenBubbles(
            dt,
            leak.id,
            leak.emitX,
            leak.emitY,
            leak.emitDirX,
            leak.emitDirY
          );
        }
      }

      const obstacles = this.obstacleSystem.obstacles || [];
      for (let i = 0; i < obstacles.length; i += 1) {
        const obs = obstacles[i];
        if (obs.type === 'steam_vent' && obs.hazardState === 'active') {
          this.particles.emitSteamPuff(
            dt,
            obs.id,
            obs.ventX ?? obs.x + obs.w / 2,
            obs.ventY ?? obs.y,
            obs.dirX ?? 0,
            obs.dirY ?? 1
          );
        } else if (obs.type === 'electrical_floor' && obs.hazardState === 'active') {
          this.particles.emitElectricSpark(dt, obs.id, obs.x + obs.w / 2, obs.y + obs.h / 2);
        }
      }

      this.particles.update(dt);

      if (this.mode === 'PLAYING') {
        this.phaseElapsed += dt;
        this._updateGameplay(dt, nowMs);
      } else if (this.mode === 'COMPLETED_ANIM') {
        this.completionAnimTimer -= dt;
        if (this.level?.isFinalGameMission && this.rescueAnimDuration > 0) {
          this.rescueAnimProgress = Math.min(
            1,
            Math.max(0, 1 - this.completionAnimTimer / this.rescueAnimDuration)
          );
        }
        if (this.completionAnimTimer <= 0) {
          this._openCompletionModal();
        }
      }
    }

    _updateGameplay(dt, nowMs) {
      const repairingLeak = this.repairSystem.getRepairingLeak();

      if (this.player.invulnTimer > 0) {
        this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
      }
      if (this.player.stunTimer > 0) {
        this.player.stunTimer = Math.max(0, this.player.stunTimer - dt);
      }

      const move = this.player.stunTimer > 0 ? { x: 0, y: 0 } : this.input.getMoveVector();
      if (move.x !== 0 || move.y !== 0) {
        this.player.x += move.x * this.player.speed * dt;
        this.player.y += move.y * this.player.speed * dt;

        if (Math.abs(move.x) >= Math.abs(move.y)) {
          this.player.direction = move.x < 0 ? 'left' : 'right';
        } else {
          this.player.direction = move.y < 0 ? 'up' : 'down';
        }

        this.player.animTimer += dt;
        if (this.player.animTimer >= 0.14) {
          this.player.animTimer = 0;
          this.player.animFrame = (this.player.animFrame + 1) % 4;
        }
      } else if (repairingLeak) {
        this._faceLeak(repairingLeak);
        this.player.animTimer += dt;
        if (this.player.animTimer >= 0.12) {
          this.player.animTimer = 0;
          this.player.animFrame = (this.player.animFrame + 1) % 4;
        }
      } else {
        this.player.animFrame = 0;
        this.player.animTimer = 0;
      }

      const sysPre = this.repairSystem.getSystemStatuses();
      const pipeColliders = [];
      const allLeaks = this.repairSystem.getAllLeaks();
      for (let i = 0; i < allLeaks.length; i += 1) {
        if (allLeaks[i].pipeRect) pipeColliders.push(allLeaks[i].pipeRect);
      }
      const activeWalls = this.level.walls.filter(
        (w) => !(w.kind === 'security_gate' && sysPre.securityUnlocked)
      );
      const staticColliders = [
        ...activeWalls,
        this.level.toolStation.collider,
        ...pipeColliders,
      ];
      SpaceLeak.Collision.resolveEntityCollisions(
        this.player,
        [...staticColliders, ...this.obstacleSystem.getSolidColliders()],
        this.level.world.floorBounds
      );

      // Simulate moving obstacles & resolve hazard collisions cleanly within floor bounds
      if (this.obstacleSystem.getTotalCount() > 0) {
        const obsEvents = this.obstacleSystem.update(dt, this.player);
        SpaceLeak.Collision.resolveEntityCollisions(
          this.player,
          [...staticColliders, ...this.obstacleSystem.getSolidColliders()],
          this.level.world.floorBounds
        );

        if (obsEvents.warningObstacle) {
          const wType = obsEvents.warningObstacle.type;
          if (wType === 'rotating_laser') {
            this.audio.playLaserWarning(nowMs);
          } else if (wType === 'mechanical_crusher') {
            this.audio.playCrusherWarning(nowMs);
          } else if (wType === 'steam_vent') {
            this.audio.playSteamWarning(nowMs);
          } else if (wType === 'electrical_floor' || wType === 'unstable_floor') {
            this.audio.playElectricWarning(nowMs);
          } else if (wType === 'rotating_machinery') {
            this.audio.playMachineryAlert(nowMs);
          }
        }

        if (obsEvents.droneAlert) {
          this.audio.playDroneAlert(nowMs);
        }

        if (obsEvents.hitObstacle) {
          const penalty = Number(this.level.scoring.collisionPenalty || 0);
          if (penalty > 0) {
            this.score = Math.max(0, this.score - penalty);
          }
          this.particles.emitBurst(obsEvents.hitX, obsEvents.hitY, '#ff4e5b', 16);
          this.particles.emitScorePopup(
            this.player.x,
            this.player.y - 26,
            penalty > 0 ? `-${obsEvents.damageDealt} HP / -${penalty}` : `-${obsEvents.damageDealt} HP`,
            '#ff6b78'
          );
          this.audio.playObstacleHit();
          this.repairSystem.showBanner(
            `HIT BY ${obsEvents.hitObstacle.label.toUpperCase()}! (-${obsEvents.damageDealt} HP${penalty > 0 ? `, -${penalty} PTS` : ''})`,
            2.2
          );
          this.hud.announce(
            `Hit by ${obsEvents.hitObstacle.label}. ${this.player.health} percent health remaining.`,
            true
          );
        }

        if (obsEvents.newlyAvoided.length > 0) {
          const avoidBonus = this.level.scoring.obstacleAvoidBonus || 100;
          for (let i = 0; i < obsEvents.newlyAvoided.length; i += 1) {
            const avoidedObs = obsEvents.newlyAvoided[i];
            this.score += avoidBonus;
            this.particles.emitScorePopup(this.player.x, this.player.y - 26, avoidBonus);
            this.audio.playObjectiveComplete();
            this.hud.announce(`Cleared ${avoidedObs.label}!`);
          }
        }
      }

      const repairOutcome = this.repairSystem.update(dt, this.player);
      if (repairOutcome.repairingLeak) {
        const leak = repairOutcome.repairingLeak;
        if (leak.repairKind === 'pressure_valve') {
          this.audio.playValveTurn(nowMs);
        } else {
          this.particles.emitSparks(leak.emitX, leak.emitY, leak.emitDirX, leak.emitDirY, 3);
          this.audio.playRepairSpark(nowMs);
        }
      }

      if (repairOutcome.completedLeak) {
        this._onChallengeCompleted(repairOutcome.completedLeak);
      }

      // Only active oxygen leaks drain oxygen; valve/panel challenges do not speed up O2 loss
      const remainingOxygenLeaks = this.repairSystem.getActiveOxygenLeaks();
      this.oxygen.update(dt, remainingOxygenLeaks);

      if (this.oxygen.isLow()) {
        this.audio.playLowOxygenWarning(nowMs);
        if (!this.announcedLowO2) {
          this.announcedLowO2 = true;
          this.hud.announce('Warning: Oxygen level low. Repair the active pipe leak.', true);
        }
      } else if (this.level.phaseNumber === 4) {
        const warnings = this.repairSystem.getEmergencyWarnings(false);
        if (warnings.hasActiveWarnings) {
          this.audio.playEmergencyAlert(nowMs);
        }
      }

      // Auto-collect portable oxygen canisters on direct contact
      for (let i = 0; i < this.oxygenPickups.length; i += 1) {
        const pk = this.oxygenPickups[i];
        if (
          pk.kind === 'tank' &&
          !pk.collected &&
          SpaceLeak.Collision.distance(this.player.x, this.player.y, pk.x, pk.y) <= 34
        ) {
          this._applyPickupEffect(pk);
        }
      }

      // Overheating reactor countdown timer (Phases 14 & 16)
      const sysNow = this.repairSystem.getSystemStatuses();
      if (this.reactorCountdown !== null && !sysNow.coolingDone) {
        this.reactorCountdown = Math.max(0, this.reactorCountdown - dt);
        const wholeSec = Math.ceil(this.reactorCountdown);
        if (wholeSec <= 15 && wholeSec > 0 && wholeSec !== this.lastCountdownTickSec) {
          this.lastCountdownTickSec = wholeSec;
          this.audio.playFinalCountdownTick();
        }
        if (this.reactorCountdown <= 0) {
          this._openFailedModal('Reactor Overheated');
          return;
        }
      }

      // Check survival failure condition (Level 2+)
      if (this.player.health <= 0 || this.oxygen.isDepleted()) {
        this._openFailedModal(this.player.health <= 0 ? 'Suit Integrity Lost' : 'Oxygen Depleted');
        return;
      }

      // Level 2–5 maintenance bay milestones & Exit Door progression
      if (this.level.phaseNumber >= 5 && this.phase5Progress) {
        if (!this.phase5Progress.enteredMaintenance && this.player.x >= (this.level.maintenanceEntryX || 234)) {
          this.phase5Progress.enteredMaintenance = true;
          this.score += 50;
          this.particles.emitScorePopup(this.player.x, this.player.y - 24, 50);
          this.audio.playObjectiveComplete();
          this.hud.announce(
            this.level.phaseNumber === 6
              ? 'Entered the advanced maintenance corridor.'
              : this.level.phaseNumber >= 7
                ? `Entered ${this.level.shortName || 'mission sector'}.`
                : 'Entered the spaceship maintenance area.'
          );
        }

        if (this.level.exitDoor && this.repairSystem.allRepaired() && !this.phase5Progress.doorUnlockedAnnounced) {
          this.phase5Progress.doorUnlockedAnnounced = true;
          this.audio.playDoorUnlock();
          this.repairSystem.showBanner(
            this.level.allPatchedMessage ||
              (this.level.phaseNumber === 6
                ? 'ALL 3 SYSTEMS RESTORED! EXIT DOOR UNLOCKED!'
                : 'ALL OXYGEN LEAKS REPAIRED! EXIT DOOR UNLOCKED!'),
            3.8
          );
          this.hud.announce(
            this.level.phaseNumber === 6
              ? 'All 3 damaged systems repaired! Reach the exit door to complete Phase 6.'
              : this.level.phaseNumber === 5
                ? 'All oxygen leaks repaired! Reach the exit door to complete Phase 5.'
                : `All repairs completed! Reach the exit door to complete Phase ${this.level.phaseNumber}.`
          );
        }

        if (
          this.repairSystem.allRepaired() &&
          this.level.exitDoor &&
          SpaceLeak.Collision.isWithinRange(this.player, this.level.exitDoor, 52)
        ) {
          this._completePhase5Exit();
          return;
        }
      }

      const nearbyLeak = this.repairSystem.findNearbyLeak(this.player);
      if (nearbyLeak && nearbyLeak.state === 'active') {
        const isLocked = this.repairSystem.isObjectiveLocked(nearbyLeak);
        if (!isLocked && this.repairSystem.markDiscovered(nearbyLeak)) {
          const discBonus = this.level.scoring.leakDiscoveryBonus || 0;
          if (discBonus > 0) {
            this.score += discBonus;
            this.particles.emitScorePopup(nearbyLeak.x, nearbyLeak.y - 24, discBonus);
          }
        }
        if (this.lastNearLeakId !== nearbyLeak.id) {
          this.lastNearLeakId = nearbyLeak.id;
          if (isLocked) {
            this.hud.announce('Emergency switch reached, currently locked until oxygen, pressure, and electrical systems are restored.');
          } else {
            this.hud.announce(`${this.level.detectMessage} ${nearbyLeak.label}`);
          }
        }
      } else {
        this.lastNearLeakId = null;
      }

      if (this.repairSystem.allRepaired() && !this.level.exitDoor) {
        this._enterCompletedAnim();
      }

      this._syncHUD();
    }

    _isNearExitDoor() {
      const door = this.level.exitDoor;
      if (!door || !this.player) return false;
      return SpaceLeak.Collision.isWithinRange(this.player, door, door.interactRadius);
    }

    _completePhase5Exit() {
      if (this.phase5Progress.exitReached) return;
      this.phase5Progress.exitReached = true;

      const allBonus = this.level.scoring.allRepairedBonus || 0;
      const oxygenBonus = Math.round(this.oxygen.getExact() * (this.level.scoring.oxygenMultiplier || 5));
      const healthBonus = Math.round(this.player.health * (this.level.scoring.healthMultiplier || 4));
      const exitPoints = allBonus + oxygenBonus + healthBonus;

      this.score += exitPoints;
      this.particles.emitBurst(this.level.exitDoor.x, this.level.exitDoor.y, '#22e58a', 26);
      this.particles.emitScorePopup(this.level.exitDoor.x - 24, this.level.exitDoor.y - 28, exitPoints);

      const saved = SpaceLeak.Progression.recordPhaseCompletion(this.currentPhaseNumber, this.score, {
        repairs: this.repairSystem.getRepairedCount(),
        avoided: this.obstacleSystem.getAvoidedCount(),
        elapsedSeconds: this.phaseElapsed,
      });
      this.hud.syncProgression(saved);
      this._syncMenuCardsProgression(saved);
      this.repairSystem.showBanner(`EXIT REACHED — PHASE ${this.level.phaseNumber} COMPLETED!`, 3.2);
      this.hud.announce(
        this.level.phaseNumber === 6
          ? 'Exit door reached! Phase 6 Advanced Moving Obstacles completed.'
          : this.level.phaseNumber === 5
            ? 'Exit door reached! Phase 5 Moving Obstacles completed.'
            : `Exit door reached! Phase ${this.level.phaseNumber} completed.`
      );

      this.mode = 'COMPLETED_ANIM';
      this.input.setGameplayActive(false);
      this.completionAnimTimer = 1.3;
      this._syncHUD();
    }

    _openFailedModal(reason) {
      this.mode = 'FAILED';
      this.input.setGameplayActive(false);
      this.audio.stopAmbient();
      this.audio.playDenied();

      const repaired = this.repairSystem.getRepairedCount();
      const total = this.repairSystem.getTotalCount();
      const avoided = this.obstacleSystem.getAvoidedCount();
      const totalObs = this.obstacleSystem.getTotalCount();

      document.getElementById('failed-reason').textContent = reason;
      document.getElementById('failed-leaks').textContent = `${repaired}/${total}`;
      document.getElementById('failed-avoided').textContent = `${avoided}/${totalObs}`;
      document.getElementById('btn-failed-retry').textContent = `Retry Phase ${this.level.phaseNumber}`;
      this._syncHUD();
      this.dialogs.failed?.showModal();
    }

    _getPhase5Telemetry() {
      const phaseNum = this.level.phaseNumber;
      if (phaseNum < 5 || !this.phase5Progress) return null;

      const leaks = this.repairSystem.getAllLeaks();
      const entered = this.phase5Progress.enteredMaintenance;
      const exitUnlocked = this.repairSystem.allRepaired();
      const exitReached = this.phase5Progress.exitReached;
      const hasExit = Boolean(this.level.exitDoor);
      const rawList = this.level.objectivesList || [];
      let doneMap = {};
      let nextLabel = 'Mission complete!';

      if (phaseNum === 6) {
        const leakById = {};
        for (let i = 0; i < leaks.length; i += 1) {
          leakById[leaks[i].id] = leaks[i];
        }
        const laserAvoided = this.obstacleSystem.isAvoided('obs-laser');
        const platformAvoided = this.obstacleSystem.isAvoided('obs-platform');
        const crusherAvoided = this.obstacleSystem.isAvoided('obs-crusher');
        const droneAvoided = this.obstacleSystem.isAvoided('obs-drone');
        const pipeDone = Boolean(leakById['p6-pipe'] && leakById['p6-pipe'].state === 'repaired');
        const elecDone = Boolean(leakById['p6-electrical'] && leakById['p6-electrical'].state === 'repaired');
        const pressDone = Boolean(leakById['p6-pressure'] && leakById['p6-pressure'].state === 'repaired');

        doneMap = {
          'obj-enter': entered,
          'obj-laser': laserAvoided,
          'obj-platform': platformAvoided,
          'obj-crusher': crusherAvoided,
          'obj-drone': droneAvoided,
          'obj-pipe': pipeDone,
          'obj-electrical': elecDone,
          'obj-pressure': pressDone,
          'obj-exit': exitReached,
        };

        if (!entered) nextLabel = 'Enter maintenance area';
        else if (!this.player?.hasRepairTool && !pipeDone && !exitUnlocked) nextLabel = 'Collect Repair Tool [E]';
        else if (!laserAvoided) nextLabel = 'Avoid Rotating Laser';
        else if (!platformAvoided) nextLabel = 'Pass Moving Platform';
        else if (!crusherAvoided) nextLabel = 'Avoid Mechanical Crusher';
        else if (!droneAvoided && !exitUnlocked) nextLabel = 'Escape Moving Drone';
        else if (!pipeDone) nextLabel = 'Repair Oxygen Pipe';
        else if (!elecDone) nextLabel = 'Restore Electrical Panel';
        else if (!pressDone) nextLabel = 'Adjust Pressure Valve';
        else if (!exitReached) nextLabel = 'Reach Exit Door';
      } else if (phaseNum === 5) {
        const armAvoided = this.obstacleSystem.isAvoided('obs-arm');
        const cargoAvoided = this.obstacleSystem.isAvoided('obs-cargo');
        const fanAvoided = this.obstacleSystem.isAvoided('obs-fan');
        const leak1Done = Boolean(leaks[0] && leaks[0].state === 'repaired');
        const leak2Done = Boolean(leaks[1] && leaks[1].state === 'repaired');

        doneMap = {
          'obj-enter': entered,
          'obj-arm': armAvoided,
          'obj-cargo': cargoAvoided,
          'obj-fan': fanAvoided,
          'obj-leak1': leak1Done,
          'obj-leak2': leak2Done,
          'obj-exit': exitReached,
        };

        if (!entered) nextLabel = 'Enter maintenance area';
        else if (!this.player?.hasRepairTool && !exitUnlocked) nextLabel = 'Collect Repair Tool [E]';
        else if (!armAvoided) nextLabel = 'Avoid Mechanical Arm';
        else if (!cargoAvoided) nextLabel = 'Pass Cargo Box safely';
        else if (!fanAvoided && !exitUnlocked) nextLabel = 'Avoid Rotating Fan';
        else if (!leak1Done) nextLabel = 'Repair Oxygen Leak 1';
        else if (!leak2Done) nextLabel = 'Repair Oxygen Leak 2';
        else if (!exitReached) nextLabel = 'Reach Exit Door';
      } else {
        const leakById = {};
        for (let i = 0; i < leaks.length; i += 1) {
          leakById[leaks[i].id] = leaks[i];
        }
        const pickupById = {};
        for (let i = 0; i < this.oxygenPickups.length; i += 1) {
          pickupById[this.oxygenPickups[i].id] = this.oxygenPickups[i];
        }
        const sys = this.repairSystem.getSystemStatuses();
        const needsTool = leaks.some((l) => l.requiresTool);

        for (let i = 0; i < rawList.length; i += 1) {
          const obj = rawList[i];
          let done = false;
          if (obj.kind === 'enter') {
            done = Boolean(entered);
          } else if (obj.kind === 'avoid') {
            done = this.obstacleSystem.isAvoided(obj.targetId);
          } else if (obj.kind === 'pickup' || obj.kind === 'refill') {
            const pk = pickupById[obj.targetId];
            done = Boolean(
              pk && (pk.collected || pk.usedOnce || (pk.usesRemaining ?? 1) < (pk.maxUses ?? 1))
            );
          } else if (obj.kind === 'repair') {
            const lk = leakById[obj.targetId];
            done = Boolean(lk && lk.state === 'repaired');
          } else if (obj.kind === 'repair_group') {
            done = Boolean(sys.missionProgress.groupStatus[obj.targetId]?.complete);
          } else if (obj.kind === 'exit') {
            done = Boolean(exitReached);
          }
          doneMap[obj.id] = done;
        }

        if (!entered && rawList[0]) {
          nextLabel = rawList[0].text;
        } else if (needsTool && !this.player?.hasRepairTool && !exitUnlocked) {
          nextLabel = 'Collect Repair Tool [E]';
        } else if (exitUnlocked && hasExit && !exitReached) {
          nextLabel = 'Reach Exit Door';
        } else {
          const nextObj = rawList.find((obj) => !doneMap[obj.id]);
          nextLabel = nextObj ? nextObj.text : 'Mission complete!';
        }
      }

      let assignedNext = false;
      let completedCount = 0;
      const items = rawList.map((obj) => {
        const isDone = Boolean(doneMap[obj.id]);
        if (isDone) completedCount += 1;
        let state = isDone ? 'done' : 'pending';
        if (!isDone && !assignedNext) {
          state = 'next';
          assignedNext = true;
        }
        return { id: obj.id, text: obj.text, state };
      });

      return {
        items,
        completedCount,
        totalObjectives: items.length || (phaseNum === 6 ? 9 : 7),
        avoidedCount: this.obstacleSystem.getAvoidedCount(),
        totalObstacles: this.obstacleSystem.getTotalCount(),
        exitUnlocked,
        exitReached,
        hasExit,
        nextLabel,
      };
    }

    _formatDuration(totalSeconds) {
      const secs = Math.max(0, Math.round(totalSeconds));
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    _openCompletionModal() {
      this.mode = 'COMPLETED';
      this.audio.stopAmbient();
      this.audio.playMissionComplete();

      if (this.level?.isFinalGameMission && this.dialogs.victory) {
        const stats = SpaceLeak.Progression.getLifetimeStats();
        document.getElementById('win-score').textContent = String(Math.max(this.score, stats.totalScore));
        document.getElementById('win-phases').textContent = `${stats.completedCount}/20`;
        document.getElementById('win-repairs').textContent = String(stats.totalRepairs || this.repairSystem.getRepairedCount());
        document.getElementById('win-avoided').textContent = String(stats.totalAvoided || this.obstacleSystem.getAvoidedCount());
        document.getElementById('win-survival').textContent = `${this.oxygen.getPercentage()}% / ${this.player.health}%`;
        document.getElementById('win-time').textContent = this._formatDuration(stats.totalSeconds || this.phaseElapsed);
        this._syncHUD();
        this.dialogs.victory.showModal();
        return;
      }

      const comp = this.level.completion;
      if (comp) {
        document.getElementById('complete-eyebrow').textContent = comp.eyebrow;
        document.getElementById('complete-title').textContent = comp.title;
        document.getElementById('complete-brief').textContent = comp.brief;
        document.getElementById('stat-status').textContent = comp.statusText;
        document.getElementById('btn-continue-phase').textContent = comp.continueLabel;
      }

      const isPhase3 = this.level.phaseNumber === 3;
      const isPhase4 = this.level.phaseNumber === 4;
      const isPhase5 = this.level.phaseNumber === 5;
      const isSurvival = this.level.phaseNumber >= 5;
      const total = this.repairSystem.getTotalCount();
      const repaired = this.repairSystem.getRepairedCount();
      const sys = this.repairSystem.getSystemStatuses();

      document.getElementById('stat-level').textContent = String(this.level.levelNumber);
      document.getElementById('stat-phase').textContent = String(this.level.phaseNumber);
      document.getElementById('stat-total-label').textContent = isPhase3 ? 'Total systems' : 'Total leaks';
      document.getElementById('stat-total-leaks').textContent = String(total);

      if (isSurvival) {
        document.getElementById('stat-repaired-label').textContent = isPhase5
          ? 'Oxygen leaks repaired'
          : 'Repairs completed';
        document.getElementById('stat-leaks').textContent = `${repaired}/${total}`;
        const healthLabel = document.getElementById('stat-health-label');
        if (healthLabel) {
          healthLabel.textContent = isPhase5 ? 'Player health' : 'Health remaining';
        }
        document.getElementById('stat-health').textContent = `${this.player.health}%`;
        document.getElementById('stat-avoided').textContent =
          `${this.obstacleSystem.getAvoidedCount()}/${this.obstacleSystem.getTotalCount()}`;
        document.getElementById('stat-score-label').textContent = isPhase5 ? 'Score earned' : 'Total score';
        document.getElementById('stat-status-label').textContent = 'Mission status';
      } else if (isPhase4) {
        document.getElementById('stat-repaired-label').textContent = 'Oxygen leaks repaired';
        document.getElementById('stat-leaks').textContent = `${sys.o2Repaired}/${sys.o2Total}`;
        document.getElementById('stat-valve-label').textContent = 'Pressure system';
        document.getElementById('stat-valve').textContent = sys.pressureState || 'Restored';
        document.getElementById('stat-panel-label').textContent = 'Electrical system';
        document.getElementById('stat-panel').textContent = sys.electricalState || 'Online';
        document.getElementById('stat-switch').textContent = sys.switchState || 'Activated';
        document.getElementById('stat-score-label').textContent = 'Final score';
        document.getElementById('stat-status-label').textContent = 'Training status';
      } else {
        document.getElementById('stat-repaired-label').textContent = isPhase3 ? 'Systems restored' : 'Leaks repaired';
        document.getElementById('stat-leaks').textContent = `${repaired}/${total}`;
        document.getElementById('stat-score-label').textContent = 'Score earned';
        document.getElementById('stat-status-label').textContent = 'Mission status';
        if (isPhase3) {
          document.getElementById('stat-pipe').textContent = sys.pipeState === 'Repaired' ? 'Completed' : sys.pipeState;
          document.getElementById('stat-valve-label').textContent = 'Pressure system';
          document.getElementById('stat-valve').textContent = sys.pressureState || 'Restored';
          document.getElementById('stat-panel-label').textContent = 'Electrical system';
          document.getElementById('stat-panel').textContent = sys.electricalState || 'Online';
        }
      }

      document.getElementById('stat-oxygen').textContent = `${this.oxygen.getPercentage()}%`;
      document.getElementById('stat-score').textContent = String(this.score);

      this._syncHUD();
      this.dialogs.complete?.showModal();
    }

    _syncHUD() {
      const repairingLeak = this.repairSystem.getRepairingLeak();
      const nearbyLeak = this.player ? this.repairSystem.findNearbyLeak(this.player) : null;
      const nearestInfo = this.player ? this.repairSystem.findNearestActiveLeak(this.player) : null;
      const nearTool = this.player ? this._isNearToolStation() : false;
      const nearPickup = this.player ? this._findNearbyPickup() : null;

      this.hud.update({
        levelNumber: this.level.levelNumber,
        phaseNumber: this.level.phaseNumber,
        oxygenPct: this.oxygen.getPercentage(),
        oxygenStatus: this.oxygen.getStatus(),
        healthPct: this.player ? this.player.health : 100,
        repairedCount: this.repairSystem.getRepairedCount(),
        totalLeaks: this.repairSystem.getTotalCount(),
        activeOxygenLeaks: this.repairSystem.getActiveOxygenLeaks().length,
        repairProgress: repairingLeak ? repairingLeak.progress : 0,
        isRepairing: Boolean(repairingLeak),
        hasRepairTool: Boolean(this.player && this.player.hasRepairTool),
        score: this.score,
        preservedTotal: SpaceLeak.Progression.getPreservedTotalScore(),
        systemStatuses: this.repairSystem.getSystemStatuses(),
        emergencyWarnings: this.repairSystem.getEmergencyWarnings(this.oxygen.isLow()),
        phase5Telemetry: this._getPhase5Telemetry(),
        reactorCountdown: this.reactorCountdown,
        nextObjectiveKind: nearestInfo ? nearestInfo.leak.repairKind : null,
        canPause: this.mode === 'PLAYING' || this.mode === 'PAUSED',
        nearToolStation: nearTool,
        nearLeak: Boolean(
          (nearbyLeak && nearbyLeak.state !== 'repaired') ||
            this._isNearExitDoor() ||
            nearPickup
        ),
      });
    }

    _getRadarTargetInfo() {
      if (!this.player) return null;
      if (
        this.level.phaseNumber >= 5 &&
        !this.player.hasRepairTool &&
        this.level.toolStation &&
        !this.level.toolStation.collected
      ) {
        const st = this.level.toolStation;
        const dist = SpaceLeak.Collision.distance(this.player.x, this.player.y, st.x, st.y);
        return {
          leak: { ...st, repairKind: 'tool_station' },
          distance: dist,
          dx: st.x - this.player.x,
          dy: st.y - this.player.y,
        };
      }
      const nearestLeak = this.repairSystem.findNearestActiveLeak(this.player);
      if (nearestLeak) return nearestLeak;
      if (this.level.exitDoor && this.repairSystem.allRepaired()) {
        const door = this.level.exitDoor;
        const dist = SpaceLeak.Collision.distance(this.player.x, this.player.y, door.x, door.y);
        return {
          leak: { ...door, interactRadius: 44, repairKind: 'exit_door', number: 0 },
          distance: dist,
          dx: door.x - this.player.x,
          dy: door.y - this.player.y,
        };
      }
      return null;
    }

    _render() {
      const nearToolStation =
        this.player && this._isNearToolStation() ? this.level.toolStation : null;
      const nearbyLeak = this.player ? this.repairSystem.findNearbyLeak(this.player) : null;
      const nearExitDoor = this.player && this._isNearExitDoor() ? this.level.exitDoor : null;
      const nearPickup = this.player ? this._findNearbyPickup() : null;
      const nearestLeakInfo = this._getRadarTargetInfo();
      const sys = this.repairSystem.getSystemStatuses();
      const lightsRestored = !this.level.darknessMode || sys.electricalState === 'Online';

      this.renderer.render({
        level: this.level,
        player: this.player,
        oxygen: this.oxygen,
        repairSystem: this.repairSystem,
        obstacleSystem: this.obstacleSystem,
        particles: this.particles,
        time: this.simTime,
        nearToolStation,
        nearbyLeak,
        nearExitDoor,
        nearestLeakInfo,
        oxygenPickups: this.oxygenPickups,
        nearPickup,
        securityUnlocked: sys.securityUnlocked,
        lightsRestored,
        rescueAnimProgress: this.rescueAnimProgress,
        mode: this.mode,
      });
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    SpaceLeak.gameInstance = new SpaceLeakGame();
  });
})(window);
