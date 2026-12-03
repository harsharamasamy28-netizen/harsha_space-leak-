(function initRepairModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Reusable Repair & Engineering Challenge System supporting Phases 1–4+:
   * hull breaches, pipe leaks, pressure valves, electrical puzzles, and locked emergency switches.
   */
  class RepairSystem {
    constructor() {
      this.leaks = [];
      this.activeRepairLeakId = null;
      this.bannerText = '';
      this.bannerTimer = 0;
      this.allPatchedMessage = 'HULL BREACH SUCCESSFULLY PATCHED!';
    }

    loadLeaks(leakDefinitions = [], options = {}) {
      this.leaks = leakDefinitions.map((def, idx) => ({
        id: def.id,
        number: def.number ?? idx + 1,
        label: def.label || 'Hull Breach',
        type: def.type || 'hull_breach',
        repairKind: def.repairKind || def.type || 'hull_breach',
        orientation: def.orientation || 'right',
        pipeRect: def.pipeRect ? { ...def.pipeRect } : null,
        x: def.x,
        y: def.y,
        emitX: def.emitX ?? def.x,
        emitY: def.emitY ?? def.y,
        emitDirX: def.emitDirX ?? -1,
        emitDirY: def.emitDirY ?? 0,
        interactRadius: def.interactRadius ?? 88,
        repairDuration: def.repairDuration ?? 2.3,
        drainRate: def.drainRate ?? 0,
        requiresTool: def.requiresTool !== false,
        lockedUntilPrecursorsDone: Boolean(def.lockedUntilPrecursorsDone),
        missionGroup: def.missionGroup || null,
        missionLabel: def.missionLabel || null,
        puzzleConfig: def.puzzleConfig ? { ...def.puzzleConfig } : null,
        repairedMessage: def.repairedMessage || null,
        state: 'active', // 'active' | 'repairing' | 'repaired'
        progress: 0,
        discovered: false,
        toastText: '',
        toastTimer: 0,
      }));
      this.activeRepairLeakId = null;
      this.bannerText = '';
      this.bannerTimer = 0;
      this.allPatchedMessage =
        options.allPatchedMessage ||
        (this.leaks.length > 1
          ? 'ALL HULL BREACHES SUCCESSFULLY PATCHED!'
          : 'HULL BREACH SUCCESSFULLY PATCHED!');
    }

    getAllLeaks() {
      return this.leaks;
    }

    getActiveLeaks() {
      return this.leaks.filter((leak) => leak.state !== 'repaired');
    }

    getOxygenLeaks() {
      return this.leaks.filter((leak) => leak.drainRate > 0);
    }

    getActiveOxygenLeaks() {
      return this.leaks.filter((leak) => leak.state !== 'repaired' && leak.drainRate > 0);
    }

    getRepairedOxygenLeaksCount() {
      return this.leaks.filter((leak) => leak.drainRate > 0 && leak.state === 'repaired').length;
    }

    getActiveCount() {
      return this.leaks.length - this.getRepairedCount();
    }

    getRepairedCount() {
      let count = 0;
      for (let i = 0; i < this.leaks.length; i += 1) {
        if (this.leaks[i].state === 'repaired') count += 1;
      }
      return count;
    }

    getTotalCount() {
      return this.leaks.length;
    }

    allRepaired() {
      return this.leaks.length > 0 && this.getRepairedCount() === this.leaks.length;
    }

    arePrecursorsComplete() {
      for (let i = 0; i < this.leaks.length; i += 1) {
        const leak = this.leaks[i];
        if (!leak.lockedUntilPrecursorsDone && leak.state !== 'repaired') {
          return false;
        }
      }
      return true;
    }

    isObjectiveLocked(leak) {
      return Boolean(leak && leak.lockedUntilPrecursorsDone && !this.arePrecursorsComplete());
    }

    findByRepairKind(kind) {
      return this.leaks.find((item) => item.repairKind === kind) || null;
    }

    /**
     * Count distinct mission objectives (grouping sub-tasks that share missionGroup,
     * such as Phase 7's two Emergency Oxygen pipe connections = 1 mission).
     */
    getMissionProgress() {
      const groups = new Map();
      let ungroupedTotal = 0;
      let ungroupedDone = 0;

      for (let i = 0; i < this.leaks.length; i += 1) {
        const item = this.leaks[i];
        if (item.missionGroup) {
          const prev = groups.get(item.missionGroup) || { total: 0, done: 0 };
          prev.total += 1;
          if (item.state === 'repaired') prev.done += 1;
          groups.set(item.missionGroup, prev);
        } else {
          ungroupedTotal += 1;
          if (item.state === 'repaired') ungroupedDone += 1;
        }
      }

      let total = ungroupedTotal;
      let completed = ungroupedDone;
      const groupStatus = {};
      groups.forEach((info, key) => {
        total += 1;
        const done = info.done >= info.total;
        if (done) completed += 1;
        groupStatus[key] = { ...info, complete: done };
      });

      return { completed, total, groupStatus };
    }

    /** Compute detailed system status for Phases 3–20 HUDs, alerts, and trackers. */
    getSystemStatuses() {
      const o2Leaks = this.getOxygenLeaks();
      const o2Repaired = this.getRepairedOxygenLeaksCount();
      const o2Total = o2Leaks.length;

      const pipe = this.findByRepairKind('pipe_leak');
      const valve = this.findByRepairKind('pressure_valve');
      const panel = this.findByRepairKind('electrical_panel');
      const cooling = this.findByRepairKind('cooling_unit');
      const security = this.findByRepairKind('access_code');
      const lifeSupport = this.findByRepairKind('life_support_console');
      const navigation = this.findByRepairKind('navigation_panel');
      const emergencySwitch =
        this.findByRepairKind('emergency_switch') || this.findByRepairKind('rescue_console');

      let pressurePct = 100;
      if (valve) {
        pressurePct =
          valve.state === 'repaired'
            ? 100
            : Math.round(42 + valve.progress * 58);
      }

      let switchState = null;
      if (emergencySwitch) {
        if (emergencySwitch.state === 'repaired') switchState = 'Activated';
        else if (emergencySwitch.state === 'repairing') switchState = 'Verifying';
        else if (this.isObjectiveLocked(emergencySwitch)) switchState = 'Locked';
        else switchState = 'Ready';
      }

      const o2Done = o2Total > 0 ? o2Repaired >= o2Total : true;
      const valveDone = valve ? valve.state === 'repaired' : true;
      const elecDone = panel ? panel.state === 'repaired' : true;
      const coolingDone = cooling ? cooling.state === 'repaired' : true;
      const securityUnlocked = security ? security.state === 'repaired' : true;
      const lifeSupportDone = lifeSupport ? lifeSupport.state === 'repaired' : true;
      const navDone = navigation ? navigation.state === 'repaired' : true;
      const switchDone = emergencySwitch ? emergencySwitch.state === 'repaired' : false;

      let coolingTemp = null;
      if (cooling) {
        const cfg = cooling.puzzleConfig || {};
        coolingTemp =
          cooling.state === 'repaired'
            ? (cfg.stabilizedTemp ?? 40)
            : (cfg.initialTemp ?? 124);
      }

      const missionProgress = this.getMissionProgress();

      let objectivesCompleted = 0;
      let objectivesTotal = 0;
      if (emergencySwitch && !pipe && o2Total <= 2 && !cooling && !navigation && !security && !lifeSupport) {
        objectivesTotal = 4;
        if (o2Done) objectivesCompleted += 1;
        if (valveDone) objectivesCompleted += 1;
        if (elecDone) objectivesCompleted += 1;
        if (switchDone) objectivesCompleted += 1;
      } else {
        objectivesTotal = missionProgress.total;
        objectivesCompleted = missionProgress.completed;
      }

      return {
        o2Repaired,
        o2Total,
        o2Active: o2Total - o2Repaired,
        o2Done,
        pipeState: pipe
          ? o2Done
            ? 'Repaired'
            : pipe.state === 'repairing'
              ? 'Repairing'
              : o2Total > 1
                ? `${o2Repaired}/${o2Total}`
                : 'Active'
          : null,
        pressureState: valve ? (valve.state === 'repaired' ? 'Restored' : valve.state === 'repairing' ? 'Restoring' : emergencySwitch ? 'Pending' : 'Damaged') : null,
        pressurePct,
        electricalState: panel ? (panel.state === 'repaired' ? 'Online' : 'Offline') : null,
        coolingState: cooling ? (coolingDone ? 'Stable' : 'Overheat') : null,
        coolingTemp,
        coolingDone,
        securityState: security ? (securityUnlocked ? 'Unlocked' : 'Lockdown') : null,
        securityUnlocked,
        lifeSupportState: lifeSupport ? (lifeSupportDone ? 'Online' : 'Critical') : null,
        navigationState: navigation ? (navDone ? 'Online' : 'Offline') : null,
        switchState,
        objectivesCompleted,
        objectivesTotal,
        missionProgress,
        restoredCount: missionProgress.completed,
        totalCount: missionProgress.total,
      };
    }

    /** Compute highest-priority active emergency warning messages for Phase 4 HUD alerts. */
    getEmergencyWarnings(oxygenIsLow = false) {
      const sys = this.getSystemStatuses();
      const warnings = [];
      if (sys.o2Active > 0) warnings.push('OXYGEN LEAK DETECTED');
      if (sys.pressureState && sys.pressureState !== 'Restored') warnings.push('PRESSURE SYSTEM FAILURE');
      if (sys.electricalState === 'Offline') warnings.push('ELECTRICAL SYSTEM OFFLINE');

      const critical = (warnings.length >= 2) || oxygenIsLow;
      let headline = 'SPACESHIP SYSTEMS STABILIZED!';
      if (warnings.length > 0) {
        headline = critical
          ? `CRITICAL SPACESHIP WARNING · ${warnings.join(' · ')}`
          : warnings[0];
      } else if (sys.switchState === 'Ready') {
        headline = 'EMERGENCY SWITCH UNLOCKED — ACTIVATE IN CONTROL ROOM!';
      } else if (sys.switchState === 'Verifying') {
        headline = 'VERIFYING SPACESHIP SYSTEMS...';
      }

      return { warnings, critical, headline, hasActiveWarnings: warnings.length > 0 };
    }

    /** Find the nearest challenge within interaction range of the astronaut. */
    findNearbyLeak(player) {
      const Collision = SpaceLeak.Collision;
      let nearest = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.leaks.length; i += 1) {
        const leak = this.leaks[i];
        const dist = Collision.distance(player.x, player.y, leak.x, leak.y);
        if (dist <= leak.interactRadius && dist < bestDist) {
          nearest = leak;
          bestDist = dist;
        }
      }
      return nearest;
    }

    /** Locate the nearest unlocked incomplete objective for radar guidance. */
    findNearestActiveLeak(player) {
      const Collision = SpaceLeak.Collision;
      let nearest = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.leaks.length; i += 1) {
        const leak = this.leaks[i];
        if (leak.state === 'repaired' || this.isObjectiveLocked(leak)) continue;
        const dist = Collision.distance(player.x, player.y, leak.x, leak.y);
        if (dist < bestDist) {
          nearest = leak;
          bestDist = dist;
        }
      }
      if (!nearest) return null;
      return {
        leak: nearest,
        distance: bestDist,
        dx: nearest.x - player.x,
        dy: nearest.y - player.y,
      };
    }

    markDiscovered(leak) {
      if (!leak || leak.discovered) return false;
      leak.discovered = true;
      return true;
    }

    /**
     * Trigger repair interaction on a nearby incomplete objective.
     * Returns { started, reason, leak }.
     */
    tryStartRepair(player) {
      const leak = this.findNearbyLeak(player);
      if (!leak) {
        return { started: false, reason: 'out_of_range', leak: null };
      }
      if (leak.state === 'repaired') {
        return { started: false, reason: 'already_repaired', leak };
      }
      if (this.isObjectiveLocked(leak)) {
        this.showBanner('EMERGENCY SWITCH LOCKED — COMPLETE O₂, PRESSURE & POWER FIRST!', 2.6);
        return { started: false, reason: 'locked', leak };
      }
      if (leak.requiresTool && !player.hasRepairTool) {
        this.showBanner('Collect the Repair Tool at the Tool Station first!', 2.4);
        return { started: false, reason: 'missing_tool', leak };
      }
      if (
        leak.repairKind === 'electrical_panel' ||
        leak.repairKind === 'cooling_unit' ||
        leak.repairKind === 'access_code' ||
        leak.repairKind === 'life_support_console' ||
        leak.repairKind === 'navigation_panel' ||
        leak.repairKind === 'rescue_console'
      ) {
        return { started: true, reason: 'open_puzzle', leak };
      }
      if (leak.state === 'repairing') {
        if (leak.repairKind === 'pressure_valve') {
          leak.progress = Math.min(0.95, leak.progress + 0.16);
        }
        return { started: true, reason: 'already_repairing', leak };
      }

      leak.state = 'repairing';
      this.activeRepairLeakId = leak.id;
      return { started: true, reason: 'started', leak };
    }

    completeChallenge(leakId) {
      const leak = this.leaks.find((item) => item.id === leakId);
      if (!leak || leak.state === 'repaired') return null;
      return this._finalizeRepair(leak);
    }

    _finalizeRepair(leak) {
      leak.progress = 1;
      leak.state = 'repaired';
      if (this.activeRepairLeakId === leak.id) {
        this.activeRepairLeakId = null;
      }

      const allDone = this.allRepaired();
      const hasSwitch = Boolean(this.findByRepairKind('emergency_switch'));
      const activeO2Remaining = this.getActiveOxygenLeaks().length;

      if (hasSwitch && leak.drainRate > 0 && activeO2Remaining === 0 && !allDone) {
        leak.toastText = 'ALL OXYGEN LEAKS REPAIRED!';
        leak.toastTimer = 3.0;
        this.showBanner(
          this.arePrecursorsComplete()
            ? 'ALL OXYGEN LEAKS REPAIRED! EMERGENCY SWITCH UNLOCKED!'
            : 'ALL OXYGEN LEAKS REPAIRED!',
          3.4
        );
      } else if (leak.repairedMessage) {
        leak.toastText = leak.repairedMessage;
        leak.toastTimer = 2.8;
        if (hasSwitch && !allDone && this.arePrecursorsComplete()) {
          this.showBanner(`${leak.repairedMessage} · EMERGENCY SWITCH UNLOCKED!`, 3.6);
        } else {
          this.showBanner(
            allDone && leak.repairedMessage !== this.allPatchedMessage
              ? `${leak.repairedMessage} · ${this.allPatchedMessage}`
              : leak.repairedMessage,
            3.6
          );
        }
      } else if (this.leaks.length === 1) {
        this.showBanner(this.allPatchedMessage, 4.0);
      } else {
        leak.toastText = `LEAK ${leak.number} REPAIRED!`;
        leak.toastTimer = 2.6;
        this.showBanner(allDone ? this.allPatchedMessage : `LEAK ${leak.number} REPAIRED!`, allDone ? 4.0 : 2.6);
      }

      return leak;
    }

    showBanner(text, duration = 3.0) {
      this.bannerText = text;
      this.bannerTimer = duration;
    }

    update(dt, player) {
      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
        if (this.bannerTimer === 0) {
          this.bannerText = '';
        }
      }

      let repairingLeak = null;
      let completedLeak = null;

      for (let i = 0; i < this.leaks.length; i += 1) {
        const leak = this.leaks[i];
        if (leak.toastTimer > 0) {
          leak.toastTimer = Math.max(0, leak.toastTimer - dt);
          if (leak.toastTimer === 0) leak.toastText = '';
        }

        if (leak.state !== 'repairing') continue;

        const inRange = SpaceLeak.Collision.isWithinRange(player, leak, leak.interactRadius + 16);
        if (!inRange) {
          leak.state = 'active';
          if (this.activeRepairLeakId === leak.id) {
            this.activeRepairLeakId = null;
          }
          continue;
        }

        leak.progress = Math.min(1, leak.progress + dt / leak.repairDuration);
        repairingLeak = leak;

        if (leak.progress >= 1) {
          completedLeak = this._finalizeRepair(leak);
          repairingLeak = null;
        }
      }

      return { repairingLeak, completedLeak };
    }

    getRepairingLeak() {
      return this.leaks.find((leak) => leak.state === 'repairing') || null;
    }
  }

  SpaceLeak.RepairSystem = RepairSystem;
})(window);
