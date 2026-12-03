(function initAudioModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Lightweight Web Audio API synthesizer for spaceship ambience and SFX.
   * Respects browser autoplay rules by unlocking on user gesture.
   */
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.ambientNodes = null;
      this.lastSparkTime = 0;
      this.lastWarningTime = 0;
    }

    /** Ensure an active AudioContext exists if supported and permitted. */
    unlock() {
      if (!this.enabled) return false;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    /** Toggle audio on or off and immediately stop ambient hum when muted. */
    setEnabled(nextEnabled) {
      this.enabled = Boolean(nextEnabled);
      if (!this.enabled) {
        this.stopAmbient();
      } else {
        this.unlock();
      }
    }

    isEnabled() {
      return this.enabled;
    }

    /** Play a soft tone envelope helper. */
    _playTone({ freq, endFreq = null, duration = 0.14, type = 'sine', gain = 0.08, delay = 0 }) {
      if (!this.enabled || !this.unlock() || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }

      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.exponentialRampToValueAtTime(gain, now + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(amp);
      amp.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    /** Start gentle background spaceship life-support drone. */
    startAmbient() {
      if (!this.enabled || !this.unlock() || !this.ctx || this.ambientNodes) return;
      const now = this.ctx.currentTime;
      const masterGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(180, now);

      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(58, now);
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(87, now);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.026, now + 0.8);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.ctx.destination);

      oscA.start(now);
      oscB.start(now);
      this.ambientNodes = { oscA, oscB, masterGain };
    }

    /** Fade out and dispose background spaceship drone. */
    stopAmbient() {
      if (!this.ambientNodes || !this.ctx) return;
      const { oscA, oscB, masterGain } = this.ambientNodes;
      const now = this.ctx.currentTime;
      try {
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        oscA.stop(now + 0.18);
        oscB.stop(now + 0.18);
      } catch (_err) {
        // Ignore already-stopped oscillator nodes.
      }
      this.ambientNodes = null;
    }

    playUiClick() {
      this._playTone({ freq: 520, endFreq: 660, duration: 0.07, type: 'triangle', gain: 0.05 });
    }

    playToolPickup() {
      this._playTone({ freq: 440, endFreq: 587, duration: 0.12, type: 'triangle', gain: 0.08, delay: 0 });
      this._playTone({ freq: 659, endFreq: 880, duration: 0.16, type: 'sine', gain: 0.09, delay: 0.09 });
    }

    playDenied() {
      this._playTone({ freq: 240, endFreq: 170, duration: 0.16, type: 'sawtooth', gain: 0.05 });
    }

    /** Throttled welding spark sound while patching a breach. */
    playRepairSpark(nowMs) {
      if (nowMs - this.lastSparkTime < 145) return;
      this.lastSparkTime = nowMs;
      const base = 780 + Math.random() * 420;
      this._playTone({ freq: base, endFreq: base * 0.6, duration: 0.055, type: 'sawtooth', gain: 0.032 });
    }

    /** Gentle periodic beep when oxygen drops into warning range. */
    playLowOxygenWarning(nowMs) {
      if (nowMs - this.lastWarningTime < 2800) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 520, duration: 0.11, type: 'sine', gain: 0.06, delay: 0 });
      this._playTone({ freq: 440, duration: 0.12, type: 'sine', gain: 0.055, delay: 0.14 });
    }

    playRepairComplete() {
      this._playTone({ freq: 523.25, duration: 0.14, type: 'sine', gain: 0.08, delay: 0 });
      this._playTone({ freq: 659.25, duration: 0.14, type: 'sine', gain: 0.08, delay: 0.1 });
      this._playTone({ freq: 783.99, duration: 0.24, type: 'triangle', gain: 0.09, delay: 0.2 });
    }

    playMissionComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this._playTone({
          freq,
          duration: idx === notes.length - 1 ? 0.36 : 0.16,
          type: 'triangle',
          gain: 0.085,
          delay: idx * 0.11,
        });
      });
    }

    playValveTurn(nowMs) {
      if (nowMs - this.lastSparkTime < 190) return;
      this.lastSparkTime = nowMs;
      this._playTone({ freq: 210, endFreq: 310, duration: 0.09, type: 'triangle', gain: 0.045 });
    }

    playElectricalConnect() {
      this._playTone({ freq: 587.33, endFreq: 880, duration: 0.11, type: 'sine', gain: 0.075 });
    }

    playElectricalOnline() {
      this._playTone({ freq: 392.0, duration: 0.12, type: 'triangle', gain: 0.07, delay: 0 });
      this._playTone({ freq: 523.25, duration: 0.14, type: 'triangle', gain: 0.08, delay: 0.08 });
      this._playTone({ freq: 783.99, duration: 0.25, type: 'sine', gain: 0.09, delay: 0.16 });
    }

    /** Throttled emergency klaxon chirp when critical spaceship warnings are active. */
    playEmergencyAlert(nowMs) {
      if (nowMs - this.lastWarningTime < 4500) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 620, endFreq: 480, duration: 0.12, type: 'sawtooth', gain: 0.036, delay: 0 });
      this._playTone({ freq: 620, endFreq: 480, duration: 0.12, type: 'sawtooth', gain: 0.032, delay: 0.16 });
    }

    playSwitchActivate() {
      this._playTone({ freq: 440, duration: 0.12, type: 'triangle', gain: 0.08, delay: 0 });
      this._playTone({ freq: 659.25, duration: 0.14, type: 'triangle', gain: 0.085, delay: 0.1 });
      this._playTone({ freq: 880, duration: 0.28, type: 'sine', gain: 0.095, delay: 0.2 });
    }

    /** Metallic hazard bump / damage cue on obstacle collision. */
    playObstacleHit() {
      this._playTone({ freq: 195, endFreq: 88, duration: 0.22, type: 'sawtooth', gain: 0.085, delay: 0 });
      this._playTone({ freq: 140, endFreq: 70, duration: 0.16, type: 'triangle', gain: 0.075, delay: 0.05 });
    }

    /** Crisp progression chirp when avoiding an obstacle or clearing a mission step. */
    playObjectiveComplete() {
      this._playTone({ freq: 587.33, endFreq: 880, duration: 0.14, type: 'sine', gain: 0.06 });
    }

    /** Airlock exit unlock chord when all Level 2 leaks are sealed. */
    playDoorUnlock() {
      this._playTone({ freq: 440, duration: 0.12, type: 'triangle', gain: 0.075, delay: 0 });
      this._playTone({ freq: 554.37, duration: 0.14, type: 'triangle', gain: 0.08, delay: 0.09 });
      this._playTone({ freq: 659.25, duration: 0.22, type: 'sine', gain: 0.085, delay: 0.18 });
    }

    /** High-tech warning chirp before the rotating laser beam fires. */
    playLaserWarning(nowMs) {
      if (nowMs - this.lastWarningTime < 1400) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 720, endFreq: 960, duration: 0.12, type: 'triangle', gain: 0.045, delay: 0 });
      this._playTone({ freq: 780, endFreq: 1040, duration: 0.12, type: 'triangle', gain: 0.04, delay: 0.14 });
    }

    /** Low pneumatic mechanical thump warning before the crusher drops. */
    playCrusherWarning(nowMs) {
      if (nowMs - this.lastWarningTime < 1400) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 180, endFreq: 120, duration: 0.16, type: 'sawtooth', gain: 0.045, delay: 0 });
    }

    /** Throttled proximity radar alert when a patrol drone locks onto the astronaut. */
    playDroneAlert(nowMs) {
      if (nowMs - this.lastWarningTime < 2200) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 880, duration: 0.08, type: 'sine', gain: 0.055, delay: 0 });
      this._playTone({ freq: 1174, duration: 0.1, type: 'sine', gain: 0.055, delay: 0.1 });
    }

    /** Pressurized steam vent warning hiss before release. */
    playSteamWarning(nowMs) {
      if (nowMs - this.lastWarningTime < 1400) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 640, endFreq: 320, duration: 0.18, type: 'sawtooth', gain: 0.035, delay: 0 });
    }

    /** High-voltage electrical floor or unstable panel warning crackle. */
    playElectricWarning(nowMs) {
      if (nowMs - this.lastWarningTime < 1400) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 920, endFreq: 520, duration: 0.09, type: 'square', gain: 0.032, delay: 0 });
      this._playTone({ freq: 1080, endFreq: 680, duration: 0.09, type: 'square', gain: 0.028, delay: 0.1 });
    }

    /** Mechanical gear/rotor hum chirp for rotating machinery & reactor zones. */
    playMachineryAlert(nowMs) {
      if (nowMs - this.lastWarningTime < 1800) return;
      this.lastWarningTime = nowMs;
      this._playTone({ freq: 240, endFreq: 165, duration: 0.16, type: 'triangle', gain: 0.045 });
    }

    playRefillOxygen() {
      this._playTone({ freq: 493.88, endFreq: 659.25, duration: 0.14, type: 'sine', gain: 0.075, delay: 0 });
      this._playTone({ freq: 783.99, endFreq: 987.77, duration: 0.18, type: 'triangle', gain: 0.075, delay: 0.1 });
    }

    playTempAdjust() {
      this._playTone({ freq: 420, endFreq: 510, duration: 0.06, type: 'triangle', gain: 0.045 });
    }

    playSecurityUnlock() {
      this._playTone({ freq: 523.25, duration: 0.1, type: 'triangle', gain: 0.07, delay: 0 });
      this._playTone({ freq: 783.99, duration: 0.12, type: 'triangle', gain: 0.075, delay: 0.09 });
      this._playTone({ freq: 1046.5, duration: 0.22, type: 'sine', gain: 0.085, delay: 0.18 });
    }

    playFinalCountdownTick() {
      this._playTone({ freq: 880, duration: 0.09, type: 'sine', gain: 0.065 });
    }

    playFinalRescue() {
      const notes = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, idx) => {
        this._playTone({
          freq,
          duration: idx === notes.length - 1 ? 0.55 : 0.18,
          type: idx % 2 === 0 ? 'triangle' : 'sine',
          gain: 0.085,
          delay: idx * 0.11,
        });
      });
    }
  }

  SpaceLeak.AudioEngine = AudioEngine;
})(window);
