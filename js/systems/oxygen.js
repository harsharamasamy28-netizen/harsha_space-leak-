(function initOxygenModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Reusable Oxygen Monitoring System for Phase 1 and multi-leak future phases.
   * Supports beginner training reserve protection (preventing sudden unfair loss in Phase 1).
   */
  class OxygenSystem {
    constructor(config = {}) {
      this.reset(config);
    }

    reset(config = {}) {
      this.max = config.max ?? 100;
      this.current = config.initial ?? this.max;
      this.warningThreshold = config.warningThreshold ?? 55;
      this.criticalThreshold = config.criticalThreshold ?? 25;
      this.trainingSafetyFloor = config.trainingSafetyFloor ?? 12;
      this.trainingReserveMode = config.trainingReserveMode ?? true;
      this.allowFailure = config.allowFailure ?? false;
      this.stabilized = false;
      this.currentDrainRate = 0;
    }

    /**
     * Update oxygen level based on currently active unpatched leaks.
     * Returns status ('nominal' | 'warning' | 'critical' | 'stabilized').
     */
    update(dt, activeLeaks = []) {
      if (activeLeaks.length === 0) {
        this.currentDrainRate = 0;
        this.stabilized = true;
        return this.getStatus();
      }

      this.stabilized = false;
      let drainRate = 0;
      for (let i = 0; i < activeLeaks.length; i += 1) {
        drainRate += activeLeaks[i].drainRate ?? 0.9;
      }

      // Training reserve slows drain dramatically below critical threshold so beginners aren't rushed
      if (this.trainingReserveMode && this.current <= this.criticalThreshold) {
        drainRate *= 0.2;
      }

      this.currentDrainRate = drainRate;
      const minFloor = this.allowFailure ? 0 : this.trainingSafetyFloor;
      this.current = Math.max(minFloor, this.current - drainRate * dt);
      return this.getStatus();
    }

    getPercentage() {
      return Math.round(this.current);
    }

    getExact() {
      return this.current;
    }

    isLow() {
      return !this.stabilized && this.current <= this.warningThreshold;
    }

    isCritical() {
      return !this.stabilized && this.current <= this.criticalThreshold;
    }

    isDepleted() {
      return this.allowFailure && this.current <= 0;
    }

    getStatus() {
      if (this.stabilized) return 'stabilized';
      if (this.current <= this.criticalThreshold) return 'critical';
      if (this.current <= this.warningThreshold) return 'warning';
      return 'nominal';
    }
  }

  SpaceLeak.OxygenSystem = OxygenSystem;
})(window);
