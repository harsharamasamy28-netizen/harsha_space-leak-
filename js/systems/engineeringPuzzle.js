(function initEngineeringPuzzleModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Reusable Engineering & Bridge Terminal Puzzle Controller (Phases 7–20).
   * Handles Cooling/Reactor Temperature Adjustment, Security Access Code & Lock Bypass,
   * Life-Support / Navigation Frequency Calibration, and Phase 20 Final Rescue Console.
   */
  class EngineeringPuzzleController {
    constructor(audio, callbacks = {}) {
      this.audio = audio;
      this.onClose = callbacks.onClose || (() => {});

      this.dialog = document.getElementById('engineering-puzzle-dialog');
      this.eyebrowEl = document.getElementById('eng-eyebrow');
      this.titleEl = document.getElementById('eng-title');
      this.briefEl = document.getElementById('eng-brief');
      this.bodyEl = document.getElementById('eng-body');
      this.feedbackEl = document.getElementById('eng-feedback');
      this.closeBtn = document.getElementById('btn-eng-close');
      this.cancelBtn = document.getElementById('btn-eng-cancel');

      this.activeChallengeId = null;
      this.activeLeak = null;
      this.solved = false;
      this.state = {};

      this._bindEvents();
    }

    _bindEvents() {
      const handleCancel = () => {
        this.audio.playUiClick();
        if (this.dialog?.open) {
          this.dialog.returnValue = 'cancel';
          this.dialog.close();
        }
      };

      this.closeBtn?.addEventListener('click', handleCancel);
      this.cancelBtn?.addEventListener('click', handleCancel);

      this.dialog?.addEventListener('close', () => {
        const result = this.dialog.returnValue;
        this.dialog.returnValue = '';
        this.onClose(result === 'solved', this.activeChallengeId);
      });
    }

    open(leak) {
      if (!leak || !this.dialog) return;
      this.activeChallengeId = leak.id;
      this.activeLeak = leak;
      this.solved = false;

      const kind = leak.repairKind;
      const cfg = leak.puzzleConfig || {};

      if (kind === 'cooling_unit') {
        this.state = {
          kind,
          min: cfg.minTemp ?? 10,
          max: cfg.maxTemp ?? 150,
          safeMin: cfg.safeMin ?? 34,
          safeMax: cfg.safeMax ?? 48,
          currentTemp: cfg.initialTemp ?? 124,
        };
        this._setHeader(
          cfg.eyebrow || 'THERMAL ENGINEERING · COOLING CONTROL',
          cfg.title || leak.label || 'COOLING SYSTEM',
          cfg.brief ||
            `Adjust the coolant valve until system temperature stays inside the safe range (${this.state.safeMin}°C – ${this.state.safeMax}°C), then confirm stabilization.`
        );
      } else if (kind === 'access_code') {
        this.state = {
          kind,
          code: String(cfg.overrideCode || '7394'),
          entered: '',
          switches: (cfg.switchLabels || ['SECTOR GATE', 'DRONE LOCK']).map((label) => ({
            label,
            on: false,
          })),
        };
        this._setHeader(
          cfg.eyebrow || 'SECURITY OVERRIDE TERMINAL · LEVEL 4 ACCESS',
          cfg.title || leak.label || 'SECURITY ACCESS PANEL',
          cfg.brief ||
            'Enter the 4-digit security override cipher shown on the diagnostic readout and enable every bypass switch.'
        );
      } else if (kind === 'rescue_console') {
        this.state = {
          kind,
          armed: false,
          steps: (cfg.checkLabels || [
            'OXYGEN RESERVES SEALED',
            'ELECTRICAL BUS ONLINE',
            'NAVIGATION & BRIDGE READY',
          ]).map((label) => ({ label, checked: true })),
        };
        this._setHeader(
          cfg.eyebrow || 'FINAL BRIDGE SEQUENCE · G0161 RESCUE',
          cfg.title || 'EMERGENCY RESCUE CONSOLE',
          cfg.brief ||
            'All shipboard survival systems are restored. Arm the safety interlock and launch the final rescue sequence!'
        );
      } else {
        // life_support_console | navigation_panel
        const switchList =
          cfg.switchLabels ||
          (kind === 'navigation_panel'
            ? ['GYRO COMPASS', 'THRUSTER ALIGN', 'STAR BEACON']
            : ['AIR FILTERS', 'SCRUBBER VENT', 'O₂ MIXER']);
        this.state = {
          kind,
          targetMin: cfg.targetMin ?? 64,
          targetMax: cfg.targetMax ?? 76,
          freq: cfg.initialFreq ?? 32,
          switches: switchList.map((label) => ({ label, on: false })),
        };
        this._setHeader(
          cfg.eyebrow || (kind === 'navigation_panel' ? 'BRIDGE NAVIGATION CALIBRATION' : 'LIFE-SUPPORT CALIBRATION'),
          cfg.title || leak.label || 'SYSTEM CALIBRATION',
          cfg.brief ||
            `Activate all three subsystem relays and tune the frequency regulator into the green lock band (${this.state.targetMin} – ${this.state.targetMax} Hz).`
        );
      }

      this._render();
      this.dialog.showModal();
    }

    _setHeader(eyebrow, title, brief) {
      if (this.eyebrowEl) this.eyebrowEl.textContent = eyebrow;
      if (this.titleEl) this.titleEl.textContent = title;
      if (this.briefEl) this.briefEl.textContent = brief;
    }

    _setFeedback(msg, tone = 'neutral') {
      if (!this.feedbackEl) return;
      this.feedbackEl.textContent = msg;
      this.feedbackEl.setAttribute('data-tone', tone);
    }

    _solveAndClose(successMessage) {
      if (this.solved) return;
      this.solved = true;
      this._setFeedback(successMessage, 'success');
      if (this.state.kind === 'rescue_console') {
        this.audio.playSwitchActivate();
      } else if (this.state.kind === 'access_code') {
        this.audio.playSecurityUnlock();
      } else {
        this.audio.playElectricalOnline();
      }
      this._renderControlsDisabled();
      global.setTimeout(() => {
        if (this.dialog?.open) {
          this.dialog.returnValue = 'solved';
          this.dialog.close();
        }
      }, 480);
    }

    _renderControlsDisabled() {
      if (!this.bodyEl) return;
      this.bodyEl.querySelectorAll('button, input').forEach((el) => {
        el.disabled = true;
      });
    }

    _render() {
      if (!this.bodyEl) return;
      this.bodyEl.innerHTML = '';

      if (this.state.kind === 'cooling_unit') {
        this._renderCoolingUI();
      } else if (this.state.kind === 'access_code') {
        this._renderAccessCodeUI();
      } else if (this.state.kind === 'rescue_console') {
        this._renderRescueConsoleUI();
      } else {
        this._renderCalibrationUI();
      }
    }

    _renderCoolingUI() {
      const s = this.state;
      const inSafe = s.currentTemp >= s.safeMin && s.currentTemp <= s.safeMax;
      const pct = Math.max(0, Math.min(100, ((s.currentTemp - s.min) / (s.max - s.min)) * 100));
      const safeLeftPct = ((s.safeMin - s.min) / (s.max - s.min)) * 100;
      const safeWidthPct = ((s.safeMax - s.safeMin) / (s.max - s.min)) * 100;

      const wrap = document.createElement('div');
      wrap.className = 'eng-panel';

      const readout = document.createElement('div');
      readout.className = 'eng-readout-row';
      readout.innerHTML = `
        <div class="eng-metric">
          <span class="eng-metric-label">CURRENT TEMP</span>
          <strong class="eng-metric-val ${inSafe ? 'status-green' : 'status-warn'}" id="eng-temp-val">${s.currentTemp}°C</strong>
        </div>
        <div class="eng-metric">
          <span class="eng-metric-label">SAFE RANGE</span>
          <strong class="eng-metric-val status-cyan" id="eng-temp-range">${s.safeMin}°C – ${s.safeMax}°C</strong>
        </div>
      `;

      const gaugeWrap = document.createElement('div');
      gaugeWrap.className = 'eng-gauge-wrap';
      gaugeWrap.innerHTML = `
        <div class="eng-gauge-track">
          <div class="eng-gauge-safe" style="inset-inline-start:${safeLeftPct}%;inline-size:${safeWidthPct}%"></div>
          <div class="eng-gauge-fill ${inSafe ? 'is-safe' : ''}" style="inline-size:${pct}%"></div>
        </div>
      `;

      const btnRow = document.createElement('div');
      btnRow.className = 'eng-btn-row';
      [
        { label: '-15°C Vent', delta: -15 },
        { label: '-5°C Cool', delta: -5 },
        { label: '+5°C Warm', delta: 5 },
        { label: '+15°C Boost', delta: 15 },
      ].forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-secondary btn-sm eng-temp-step';
        b.setAttribute('data-delta', String(opt.delta));
        b.textContent = opt.label;
        b.addEventListener('click', () => {
          this.audio.playTempAdjust();
          this.state.currentTemp = Math.max(s.min, Math.min(s.max, this.state.currentTemp + opt.delta));
          this._render();
        });
        btnRow.appendChild(b);
      });

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = 'eng-temp-slider';
      slider.className = 'eng-slider';
      slider.min = String(s.min);
      slider.max = String(s.max);
      slider.value = String(s.currentTemp);
      slider.setAttribute('aria-label', 'Coolant temperature slider');
      slider.addEventListener('input', () => {
        this.state.currentTemp = Number(slider.value);
        this.audio.playTempAdjust();
        this._syncCoolingVisuals();
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.id = 'btn-eng-confirm';
      confirmBtn.className = 'btn btn-primary';
      confirmBtn.disabled = !inSafe;
      confirmBtn.textContent = inSafe ? 'Stabilize Cooling System' : 'Move Temperature Into Safe Range';
      confirmBtn.addEventListener('click', () => {
        if (this.state.currentTemp >= s.safeMin && this.state.currentTemp <= s.safeMax) {
          this._solveAndClose('COOLING SYSTEM STABILIZED! SAFE TEMPERATURE LOCKED.');
        } else {
          this.audio.playDenied();
        }
      });

      wrap.appendChild(readout);
      wrap.appendChild(gaugeWrap);
      wrap.appendChild(slider);
      wrap.appendChild(btnRow);
      wrap.appendChild(confirmBtn);
      this.bodyEl.appendChild(wrap);

      this._syncCoolingVisuals();
    }

    _syncCoolingVisuals() {
      const s = this.state;
      const inSafe = s.currentTemp >= s.safeMin && s.currentTemp <= s.safeMax;
      const pct = Math.max(0, Math.min(100, ((s.currentTemp - s.min) / (s.max - s.min)) * 100));
      const valEl = document.getElementById('eng-temp-val');
      const fillEl = this.bodyEl?.querySelector('.eng-gauge-fill');
      const sliderEl = document.getElementById('eng-temp-slider');
      const confirmBtn = document.getElementById('btn-eng-confirm');
      if (valEl) {
        valEl.textContent = `${s.currentTemp}°C`;
        valEl.className = `eng-metric-val ${inSafe ? 'status-green' : 'status-warn'}`;
      }
      if (fillEl) {
        fillEl.style.inlineSize = `${pct}%`;
        fillEl.classList.toggle('is-safe', inSafe);
      }
      if (sliderEl && Number(sliderEl.value) !== s.currentTemp) {
        sliderEl.value = String(s.currentTemp);
      }
      if (confirmBtn) {
        confirmBtn.disabled = !inSafe || this.solved;
        confirmBtn.textContent = inSafe ? 'Stabilize Cooling System' : 'Move Temperature Into Safe Range';
      }
      this._setFeedback(
        inSafe
          ? `Safe thermal window reached (${s.currentTemp}°C). Click Stabilize Cooling System!`
          : s.currentTemp > s.safeMax
            ? `Overheating (${s.currentTemp}°C). Reduce coolant temperature into ${s.safeMin}°C – ${s.safeMax}°C.`
            : `Too cold (${s.currentTemp}°C). Warm coolant into ${s.safeMin}°C – ${s.safeMax}°C.`,
        inSafe ? 'success' : 'info'
      );
    }

    _renderAccessCodeUI() {
      const s = this.state;
      const codeMatched = s.entered === s.code;
      const allSwitched = s.switches.every((sw) => sw.on);
      const ready = codeMatched && allSwitched;

      const wrap = document.createElement('div');
      wrap.className = 'eng-panel';

      const display = document.createElement('div');
      display.className = 'eng-readout-row';
      const masked = s.entered.padEnd(s.code.length, '_').split('').join(' ');
      display.innerHTML = `
        <div class="eng-metric">
          <span class="eng-metric-label">OVERRIDE CIPHER</span>
          <strong class="eng-metric-val status-cyan" id="eng-target-code">${s.code.split('').join(' - ')}</strong>
        </div>
        <div class="eng-metric">
          <span class="eng-metric-label">ENTERED PIN</span>
          <strong class="eng-metric-val ${codeMatched ? 'status-green' : ''}" id="eng-entered-code">${masked}</strong>
        </div>
      `;

      const swRow = document.createElement('div');
      swRow.className = 'eng-switch-row';
      s.switches.forEach((sw, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn btn-sm eng-switch-btn ${sw.on ? 'is-on btn-primary' : 'btn-secondary'}`;
        b.setAttribute('data-switch-idx', String(idx));
        b.textContent = `${sw.label}: ${sw.on ? 'UNLOCKED' : 'LOCKED'}`;
        b.addEventListener('click', () => {
          this.audio.playUiClick();
          s.switches[idx].on = !s.switches[idx].on;
          this._render();
        });
        swRow.appendChild(b);
      });

      const keypad = document.createElement('div');
      keypad.className = 'eng-keypad';
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'].forEach((key) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-secondary btn-sm eng-key-btn';
        btn.setAttribute('data-key', key);
        btn.textContent = key;
        btn.addEventListener('click', () => {
          this.audio.playUiClick();
          if (key === 'CLR') {
            s.entered = '';
          } else if (key === 'DEL') {
            s.entered = s.entered.slice(0, -1);
          } else if (s.entered.length < s.code.length) {
            s.entered += key;
          }
          this._render();
        });
        keypad.appendChild(btn);
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.id = 'btn-eng-confirm';
      confirmBtn.className = 'btn btn-primary';
      confirmBtn.disabled = !ready;
      confirmBtn.textContent = ready ? 'Disable Security Lockdown' : 'Enter Code & Enable Switches';
      confirmBtn.addEventListener('click', () => {
        if (s.entered === s.code && s.switches.every((sw) => sw.on)) {
          this._solveAndClose('SECURITY LOCKDOWN DISABLED! RESTRICTED AREA UNLOCKED.');
        } else {
          this.audio.playDenied();
        }
      });

      wrap.appendChild(display);
      wrap.appendChild(swRow);
      wrap.appendChild(keypad);
      wrap.appendChild(confirmBtn);
      this.bodyEl.appendChild(wrap);

      if (ready) {
        this._setFeedback('Override cipher verified and bypass relays active. Click Disable Security Lockdown!', 'success');
      } else {
        this._setFeedback(`Enter code ${s.code} and toggle all bypass switches (${s.switches.filter((x) => x.on).length}/${s.switches.length}).`, 'info');
      }
    }

    _renderCalibrationUI() {
      const s = this.state;
      const inBand = s.freq >= s.targetMin && s.freq <= s.targetMax;
      const allSwitched = s.switches.every((sw) => sw.on);
      const ready = inBand && allSwitched;

      const wrap = document.createElement('div');
      wrap.className = 'eng-panel';

      const swRow = document.createElement('div');
      swRow.className = 'eng-switch-row';
      s.switches.forEach((sw, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn btn-sm eng-switch-btn ${sw.on ? 'is-on btn-primary' : 'btn-secondary'}`;
        b.setAttribute('data-switch-idx', String(idx));
        b.textContent = `${sw.label}: ${sw.on ? 'ONLINE' : 'OFFLINE'}`;
        b.addEventListener('click', () => {
          this.audio.playElectricalConnect();
          s.switches[idx].on = !s.switches[idx].on;
          this._render();
        });
        swRow.appendChild(b);
      });

      const readout = document.createElement('div');
      readout.className = 'eng-readout-row';
      readout.innerHTML = `
        <div class="eng-metric">
          <span class="eng-metric-label">SIGNAL FREQUENCY</span>
          <strong class="eng-metric-val ${inBand ? 'status-green' : 'status-warn'}" id="eng-freq-val">${s.freq} Hz</strong>
        </div>
        <div class="eng-metric">
          <span class="eng-metric-label">LOCK BAND</span>
          <strong class="eng-metric-val status-cyan" id="eng-freq-range">${s.targetMin} – ${s.targetMax} Hz</strong>
        </div>
      `;

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = 'eng-freq-slider';
      slider.className = 'eng-slider';
      slider.min = '10';
      slider.max = '100';
      slider.value = String(s.freq);
      slider.setAttribute('aria-label', 'Frequency calibration slider');
      slider.addEventListener('input', () => {
        s.freq = Number(slider.value);
        this.audio.playTempAdjust();
        this._syncCalibrationVisuals();
      });

      const snapBtn = document.createElement('div');
      snapBtn.className = 'eng-btn-row';
      [-10, -4, 4, 10].forEach((delta) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-secondary btn-sm eng-freq-step';
        b.setAttribute('data-delta', String(delta));
        b.textContent = `${delta > 0 ? '+' : ''}${delta} Hz`;
        b.addEventListener('click', () => {
          s.freq = Math.max(10, Math.min(100, s.freq + delta));
          this.audio.playTempAdjust();
          this._syncCalibrationVisuals();
        });
        snapBtn.appendChild(b);
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.id = 'btn-eng-confirm';
      confirmBtn.className = 'btn btn-primary';
      confirmBtn.disabled = !ready;
      confirmBtn.textContent = ready ? 'Bring System Online' : 'Enable Relays & Align Frequency';
      confirmBtn.addEventListener('click', () => {
        if (s.freq >= s.targetMin && s.freq <= s.targetMax && s.switches.every((sw) => sw.on)) {
          this._solveAndClose('SYSTEM SYNCHRONIZED AND RESTORED ONLINE!');
        } else {
          this.audio.playDenied();
        }
      });

      wrap.appendChild(swRow);
      wrap.appendChild(readout);
      wrap.appendChild(slider);
      wrap.appendChild(snapBtn);
      wrap.appendChild(confirmBtn);
      this.bodyEl.appendChild(wrap);

      this._syncCalibrationVisuals();
    }

    _syncCalibrationVisuals() {
      const s = this.state;
      const inBand = s.freq >= s.targetMin && s.freq <= s.targetMax;
      const allSwitched = s.switches.every((sw) => sw.on);
      const ready = inBand && allSwitched;
      const valEl = document.getElementById('eng-freq-val');
      const sliderEl = document.getElementById('eng-freq-slider');
      const confirmBtn = document.getElementById('btn-eng-confirm');
      if (valEl) {
        valEl.textContent = `${s.freq} Hz`;
        valEl.className = `eng-metric-val ${inBand ? 'status-green' : 'status-warn'}`;
      }
      if (sliderEl && Number(sliderEl.value) !== s.freq) {
        sliderEl.value = String(s.freq);
      }
      if (confirmBtn) {
        confirmBtn.disabled = !ready || this.solved;
        confirmBtn.textContent = ready ? 'Bring System Online' : 'Enable Relays & Align Frequency';
      }
      this._setFeedback(
        ready
          ? 'All relays active and frequency locked. Click Bring System Online!'
          : `Switch on all ${s.switches.length} relays and align signal into ${s.targetMin} – ${s.targetMax} Hz.`,
        ready ? 'success' : 'info'
      );
    }

    _renderRescueConsoleUI() {
      const s = this.state;
      const wrap = document.createElement('div');
      wrap.className = 'eng-panel';

      const list = document.createElement('ul');
      list.className = 'eng-checklist';
      s.steps.forEach((step) => {
        const li = document.createElement('li');
        li.textContent = `✓ ${step.label}`;
        list.appendChild(li);
      });

      const armBtn = document.createElement('button');
      armBtn.type = 'button';
      armBtn.id = 'btn-eng-arm-rescue';
      armBtn.className = `btn btn-sm ${s.armed ? 'btn-primary is-on' : 'btn-secondary'}`;
      armBtn.textContent = s.armed ? 'LAUNCH INTERLOCK: ARMED ✓' : '1. ARM LAUNCH INTERLOCK';
      armBtn.addEventListener('click', () => {
        this.audio.playUiClick();
        s.armed = !s.armed;
        this._render();
      });

      const launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.id = 'btn-eng-confirm';
      launchBtn.className = 'btn btn-primary btn-lg';
      launchBtn.disabled = !s.armed;
      launchBtn.textContent = '2. ACTIVATE FINAL RESCUE SEQUENCE';
      launchBtn.addEventListener('click', () => {
        if (s.armed) {
          this._solveAndClose('RESCUE SEQUENCE LAUNCHED — INITIATING COUNTDOWN!');
        }
      });

      wrap.appendChild(list);
      wrap.appendChild(armBtn);
      wrap.appendChild(launchBtn);
      this.bodyEl.appendChild(wrap);

      this._setFeedback(
        s.armed
          ? 'Rescue interlock armed! Press Activate Final Rescue Sequence to evacuate!'
          : 'Confirm all diagnostics above and arm the Launch Interlock.',
        s.armed ? 'success' : 'info'
      );
    }
  }

  SpaceLeak.EngineeringPuzzleController = EngineeringPuzzleController;
})(window);
