(function initElectricalPuzzleModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  const WIRE_Y = {
    source: { cyan: 30, orange: 90, green: 150 },
    target: { orange: 30, green: 90, cyan: 150 },
  };

  const WIRE_META = {
    cyan: { label: 'O₂ RELAY', stroke: '#00e5ff' },
    orange: { label: 'PRESSURE', stroke: '#ff8c24' },
    green: { label: 'CORE GRID', stroke: '#22e58a' },
  };

  /**
   * Beginner-friendly interactive wire-connection puzzle for Phase 3 Electrical Panel.
   * Supports mouse, touch, and full keyboard navigation inside a native modal <dialog>.
   */
  class ElectricalPuzzleController {
    constructor(audio, callbacks = {}) {
      this.audio = audio;
      this.onSuccess = callbacks.onSuccess || (() => {});
      this.onClose = callbacks.onClose || (() => {});

      this.dialog = document.getElementById('electrical-puzzle-dialog');
      this.eyebrowEl = this.dialog?.querySelector('.dialog-eyebrow') || null;
      this.titleEl = document.getElementById('puzzle-title');
      this.feedbackEl = document.getElementById('puzzle-feedback');
      this.svgEl = document.getElementById('puzzle-wires-svg');
      this.resetBtn = document.getElementById('btn-puzzle-reset');
      this.cancelBtn = document.getElementById('btn-puzzle-cancel');
      this.closeBtn = document.getElementById('btn-puzzle-close');

      this.sourceBtns = Array.from(document.querySelectorAll('.puzzle-node-left'));
      this.targetBtns = Array.from(document.querySelectorAll('.puzzle-node-right'));

      this.selectedWire = null;
      this.connected = new Set();
      this.activeChallengeId = null;
      this.solved = false;

      this._bindEvents();
    }

    _bindEvents() {
      this.sourceBtns.forEach((btn) => {
        btn.addEventListener('click', () => this._selectSource(btn.getAttribute('data-wire')));
      });

      this.targetBtns.forEach((btn) => {
        btn.addEventListener('click', () => this._connectTarget(btn.getAttribute('data-wire')));
      });

      this.resetBtn?.addEventListener('click', () => {
        this.audio.playUiClick();
        this.reset();
      });

      const handleCancel = () => {
        this.audio.playUiClick();
        this.dialog.returnValue = 'cancel';
        this.dialog.close();
      };

      this.cancelBtn?.addEventListener('click', handleCancel);
      this.closeBtn?.addEventListener('click', handleCancel);

      this.dialog?.addEventListener('close', () => {
        const result = this.dialog.returnValue;
        this.dialog.returnValue = '';
        this.onClose(result === 'solved', this.activeChallengeId);
      });
    }

    open(challengeId, config = null) {
      this.activeChallengeId = challengeId;
      const cfg = config || {};
      if (this.eyebrowEl) {
        this.eyebrowEl.textContent = cfg.eyebrow || 'ENGINEERING PANEL · CIRCUIT RESTORATION';
      }
      if (this.titleEl) {
        this.titleEl.textContent = cfg.title || 'ELECTRICAL CONTROL PANEL';
      }
      const labels = cfg.labels || { cyan: 'O₂ RELAY', orange: 'PRESSURE', green: 'CORE GRID' };
      this.wireLabels = labels;
      [...this.sourceBtns, ...this.targetBtns].forEach((btn) => {
        const w = btn.getAttribute('data-wire');
        const spans = btn.querySelectorAll('span:not(.wire-swatch)');
        if (spans[0] && labels[w]) spans[0].textContent = labels[w];
      });
      this.reset();
      this.dialog?.showModal();
    }

    reset() {
      this.selectedWire = null;
      this.connected.clear();
      this.solved = false;
      this._clearFeedbackError();
      this._setFeedback('Select a power source on the left, then click its matching receiver (0/3 connected).', 'neutral');
      this._renderState();
    }

    _selectSource(wire) {
      if (this.solved || !wire || this.connected.has(wire)) return;
      this.audio.playUiClick();
      this.selectedWire = this.selectedWire === wire ? null : wire;
      this._clearFeedbackError();
      if (this.selectedWire) {
        const label = this.wireLabels?.[this.selectedWire] || WIRE_META[this.selectedWire]?.label || this.selectedWire;
        this._setFeedback(`Selected ${label}. Now connect it to the matching ${label} receiver.`, 'info');
      } else {
        this._setFeedback(`Selection cleared (${this.connected.size}/3 connected).`, 'neutral');
      }
      this._renderState();
    }

    _connectTarget(targetWire) {
      if (this.solved || !targetWire || this.connected.has(targetWire)) return;
      if (!this.selectedWire) {
        this.audio.playDenied();
        this._setFeedback('Select a left power source wire first, then match it on the right.', 'error');
        return;
      }

      if (this.selectedWire === targetWire) {
        this.connected.add(targetWire);
        this.selectedWire = null;
        this.audio.playElectricalConnect();
        this._clearFeedbackError();

        const label = this.wireLabels?.[targetWire] || WIRE_META[targetWire]?.label || targetWire;
        if (this.connected.size === 3) {
          this.solved = true;
          this._setFeedback('ALL 3 CIRCUITS ENERGIZED! ELECTRICAL SYSTEM RESTORED!', 'success');
          this._renderState();
          global.setTimeout(() => {
            if (this.dialog?.open) {
              this.dialog.returnValue = 'solved';
              this.dialog.close();
            }
          }, 520);
          return;
        }

        this._setFeedback(`${label} connected! (${this.connected.size}/3 circuits online)`, 'success');
        this._renderState();
      } else {
        const expected = this.wireLabels?.[this.selectedWire] || WIRE_META[this.selectedWire]?.label || this.selectedWire;
        const picked = this.wireLabels?.[targetWire] || WIRE_META[targetWire]?.label || targetWire;
        this.audio.playDenied();
        this._setFeedback(`Mismatch: ${expected} does not match ${picked}. Try again or click Reset.`, 'error');
        const targetBtn = this.targetBtns.find((b) => b.getAttribute('data-wire') === targetWire);
        if (targetBtn) {
          targetBtn.classList.add('is-wrong');
          global.setTimeout(() => targetBtn.classList.remove('is-wrong'), 420);
        }
      }
    }

    _clearFeedbackError() {
      this.targetBtns.forEach((b) => b.classList.remove('is-wrong'));
    }

    _setFeedback(text, tone) {
      if (!this.feedbackEl) return;
      this.feedbackEl.textContent = text;
      this.feedbackEl.setAttribute('data-tone', tone);
    }

    _renderState() {
      this.sourceBtns.forEach((btn) => {
        const wire = btn.getAttribute('data-wire');
        const isConn = this.connected.has(wire);
        const isSel = this.selectedWire === wire;
        btn.classList.toggle('is-selected', isSel);
        btn.classList.toggle('is-connected', isConn);
        btn.setAttribute('aria-pressed', String(isSel));
        btn.disabled = isConn || this.solved;
      });

      this.targetBtns.forEach((btn) => {
        const wire = btn.getAttribute('data-wire');
        const isConn = this.connected.has(wire);
        btn.classList.toggle('is-connected', isConn);
        btn.disabled = isConn || this.solved;
      });

      if (this.svgEl) {
        this.svgEl.innerHTML = '';
        this.connected.forEach((wire) => {
          const y1 = WIRE_Y.source[wire];
          const y2 = WIRE_Y.target[wire];
          const color = WIRE_META[wire]?.stroke || '#00e5ff';
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', `M 6 ${y1} C 68 ${y1}, 112 ${y2}, 174 ${y2}`);
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', color);
          path.setAttribute('stroke-width', '5');
          path.setAttribute('stroke-linecap', 'round');
          this.svgEl.appendChild(path);
        });
      }
    }
  }

  SpaceLeak.ElectricalPuzzleController = ElectricalPuzzleController;
})(window);
