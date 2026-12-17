(function initInputModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  const MOVE_KEY_MAP = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  /**
   * Unified keyboard and mobile touch input handler.
   * Normalizes directional vectors and separates continuous movement from edge-triggered actions.
   */
  class InputController {
    constructor(handlers = {}) {
      this.handlers = handlers;
      this.activeDirs = new Set();
      this.activeTouchDirs = new Set();
      this.gameplayActive = false;

      this._onKeyDown = this._handleKeyDown.bind(this);
      this._onKeyUp = this._handleKeyUp.bind(this);
      this._onBlur = this.clearAll.bind(this);

      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
      global.addEventListener('blur', this._onBlur);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.clearAll();
      });

      this._bindTouchControls();
    }

    setGameplayActive(active) {
      this.gameplayActive = Boolean(active);
      if (!this.gameplayActive) {
        this.clearAll();
      }
    }

    clearAll() {
      this.activeDirs.clear();
      this.activeTouchDirs.clear();
      document.querySelectorAll('.touch-btn.is-pressed').forEach((btn) => {
        btn.classList.remove('is-pressed');
      });
    }

    _handleKeyDown(e) {
      if (!this.gameplayActive) return;

      // Let native dialogs or focused buttons handle their own keyboard interactions cleanly
      const tag = e.target && e.target.tagName;
      const inDialog = Boolean(e.target && e.target.closest && e.target.closest('dialog[open]'));
      if (inDialog) return;

      const moveDir = MOVE_KEY_MAP[e.code];
      if (moveDir) {
        e.preventDefault();
        this.activeDirs.add(moveDir);
        return;
      }

      if (e.code === 'Space') {
        // Only intercept Space for gameplay when not focused on a HUD toolbar button
        if (tag !== 'BUTTON') {
          e.preventDefault();
          if (!e.repeat && this.handlers.onInteract) {
            this.handlers.onInteract();
          }
        }
        return;
      }

      if (e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat && this.handlers.onRepairTool) {
          this.handlers.onRepairTool();
        }
        return;
      }

      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        if (this.handlers.onPause) {
          this.handlers.onPause();
        }
      }
    }

    _handleKeyUp(e) {
      const moveDir = MOVE_KEY_MAP[e.code];
      if (moveDir) {
        this.activeDirs.delete(moveDir);
      }
    }

    _bindTouchControls() {
      const dpadButtons = document.querySelectorAll('.dpad [data-dir]');
      dpadButtons.forEach((btn) => {
        const dir = btn.getAttribute('data-dir');
        const press = (e) => {
          e.preventDefault();
          if (btn.setPointerCapture && e.pointerId !== undefined) {
            try {
              btn.setPointerCapture(e.pointerId);
            } catch (_err) {
              // Ignore synthetic pointer events without active pointerId
            }
          }
          this.activeTouchDirs.add(dir);
          btn.classList.add('is-pressed');
        };
        const release = (e) => {
          if (e) e.preventDefault();
          this.activeTouchDirs.delete(dir);
          btn.classList.remove('is-pressed');
        };

        btn.addEventListener('pointerdown', press);
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
      });

      const interactBtn = document.getElementById('btn-touch-interact');
      if (interactBtn) {
        interactBtn.addEventListener('click', () => {
          if (this.gameplayActive && this.handlers.onInteract) {
            this.handlers.onInteract();
          }
        });
      }

      const repairBtn = document.getElementById('btn-touch-repair');
      if (repairBtn) {
        repairBtn.addEventListener('click', () => {
          if (this.gameplayActive && this.handlers.onRepairTool) {
            this.handlers.onRepairTool();
          }
        });
      }
    }

    /** Compute normalized 2D movement vector { x, y } from keyboard + touch input. */
    getMoveVector() {
      let vx = 0;
      let vy = 0;

      const has = (dir) => this.activeDirs.has(dir) || this.activeTouchDirs.has(dir);
      if (has('left')) vx -= 1;
      if (has('right')) vx += 1;
      if (has('up')) vy -= 1;
      if (has('down')) vy += 1;

      if (vx !== 0 && vy !== 0) {
        const inv = 1 / Math.SQRT2;
        vx *= inv;
        vy *= inv;
      }

      return { x: vx, y: vy };
    }
  }

  SpaceLeak.InputController = InputController;
})(window);
