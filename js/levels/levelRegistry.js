(function initLevelRegistry(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});
  const SAVE_KEY = 'space_leak_g0161_save_v1';

  /**
   * Persistent 20-phase campaign progression & statistics manager backed safely by localStorage.
   * Preserves Phases 1–6 completed/unlock states while unlocking Phases 7–20 sequentially
   * and recording lifetime repairs, hazards avoided, and campaign time.
   */
  const Progression = {
    load() {
      const defaults = {
        highestUnlockedPhase: 7,
        completedPhases: [],
        bestScores: {},
        level1Completed: false,
        level2Unlocked: true,
        level2Completed: false,
        level3Unlocked: false,
        level3Completed: false,
        level4Unlocked: false,
        level4Completed: false,
        level5Unlocked: false,
        gameCompleted: false,
        phase6Unlocked: true,
        phase7Unlocked: true,
        totalRepairsCount: 0,
        totalObstaclesAvoidedCount: 0,
        totalPlayTimeSeconds: 0,
        sandboxAllUnlocked: false,
      };
      try {
        const raw = global.localStorage.getItem(SAVE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        const completed = Array.isArray(parsed.completedPhases) ? parsed.completedPhases : [];
        const maxCompleted = completed.length > 0 ? Math.max(...completed) : 0;
        const highest = Math.min(
          20,
          Math.max(7, Number(parsed.highestUnlockedPhase) || 7, maxCompleted + 1)
        );
        return {
          highestUnlockedPhase: highest,
          completedPhases: completed,
          bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
          level1Completed: Boolean(parsed.level1Completed || completed.includes(4)),
          level2Unlocked: true,
          level2Completed: Boolean(parsed.level2Completed || completed.includes(8)),
          level3Unlocked: Boolean(parsed.level3Unlocked || highest >= 9 || completed.includes(8)),
          level3Completed: Boolean(parsed.level3Completed || completed.includes(12)),
          level4Unlocked: Boolean(parsed.level4Unlocked || highest >= 13 || completed.includes(12)),
          level4Completed: Boolean(parsed.level4Completed || completed.includes(16)),
          level5Unlocked: Boolean(parsed.level5Unlocked || highest >= 17 || completed.includes(16)),
          gameCompleted: Boolean(parsed.gameCompleted || completed.includes(20)),
          phase6Unlocked: true,
          phase7Unlocked: true,
          totalRepairsCount: Number(parsed.totalRepairsCount || 0),
          totalObstaclesAvoidedCount: Number(parsed.totalObstaclesAvoidedCount || 0),
          totalPlayTimeSeconds: Number(parsed.totalPlayTimeSeconds || 0),
          sandboxAllUnlocked: Boolean(parsed.sandboxAllUnlocked),
        };
      } catch (_err) {
        return defaults;
      }
    },

    save(state) {
      try {
        global.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      } catch (_err) {
        // Safe no-op when storage is unavailable
      }
    },

    recordPhaseCompletion(phaseNumber, score, stats = {}) {
      const data = this.load();
      if (!data.completedPhases.includes(phaseNumber)) {
        data.completedPhases.push(phaseNumber);
      }
      data.highestUnlockedPhase = Math.min(20, Math.max(data.highestUnlockedPhase, phaseNumber + 1));

      if (phaseNumber === 4 || data.highestUnlockedPhase >= 5) {
        data.level1Completed = true;
        data.level2Unlocked = true;
      }
      if (phaseNumber >= 6) {
        data.phase7Unlocked = true;
      }
      if (phaseNumber === 8 || data.highestUnlockedPhase >= 9) {
        data.level2Completed = true;
        data.level3Unlocked = true;
      }
      if (phaseNumber === 12 || data.highestUnlockedPhase >= 13) {
        data.level3Completed = true;
        data.level4Unlocked = true;
      }
      if (phaseNumber === 16 || data.highestUnlockedPhase >= 17) {
        data.level4Completed = true;
        data.level5Unlocked = true;
      }
      if (phaseNumber === 20) {
        data.gameCompleted = true;
      }

      const prevBest = Number(data.bestScores[phaseNumber] || 0);
      if (score > prevBest) {
        data.bestScores[phaseNumber] = score;
      }

      data.totalRepairsCount = (data.totalRepairsCount || 0) + Number(stats.repairs || 0);
      data.totalObstaclesAvoidedCount = (data.totalObstaclesAvoidedCount || 0) + Number(stats.avoided || 0);
      data.totalPlayTimeSeconds = (data.totalPlayTimeSeconds || 0) + Number(stats.elapsedSeconds || 0);

      this.save(data);
      return data;
    },

    unlockUpTo(phaseNumber) {
      const data = this.load();
      const clamped = Math.min(20, Math.max(data.highestUnlockedPhase, phaseNumber));
      data.highestUnlockedPhase = clamped;
      if (clamped >= 5) {
        data.level1Completed = true;
        data.level2Unlocked = true;
      }
      if (clamped >= 7) data.phase7Unlocked = true;
      if (clamped >= 9) {
        data.level2Completed = true;
        data.level3Unlocked = true;
      }
      if (clamped >= 13) {
        data.level3Completed = true;
        data.level4Unlocked = true;
      }
      if (clamped >= 17) {
        data.level4Completed = true;
        data.level5Unlocked = true;
      }
      this.save(data);
      return data;
    },

    unlockAllPreview() {
      const data = this.load();
      data.highestUnlockedPhase = 20;
      data.level2Unlocked = true;
      data.level3Unlocked = true;
      data.level4Unlocked = true;
      data.level5Unlocked = true;
      data.sandboxAllUnlocked = true;
      this.save(data);
      return data;
    },

    getPreservedTotalScore() {
      const data = this.load();
      let total = 0;
      Object.values(data.bestScores).forEach((val) => {
        total += Number(val) || 0;
      });
      return total;
    },

    getLifetimeStats() {
      const data = this.load();
      return {
        completedCount: data.completedPhases.length,
        totalScore: this.getPreservedTotalScore(),
        totalRepairs: data.totalRepairsCount || 0,
        totalAvoided: data.totalObstaclesAvoidedCount || 0,
        totalSeconds: Math.round(data.totalPlayTimeSeconds || 0),
        gameCompleted: Boolean(data.gameCompleted),
      };
    },
  };

  /**
   * Central 20-phase campaign registry for G0161: Space Leak.
   * All 5 Levels and all 20 Phases are fully implemented and playable.
   */
  SpaceLeak.Progression = Progression;
  SpaceLeak.LevelRegistry = {
    phases: [
      { phase: 1, level: 1, playable: true, title: 'Level 1 – Phase 1: First Leak', shortLabel: 'First Leak', desc: 'Collect repair tool & seal 1st breach.', difficulty: 'EASY', getData: () => structuredClone(SpaceLeak.Level1) },
      { phase: 2, level: 1, playable: true, title: 'Level 1 – Phase 2: Multiple Leaks', shortLabel: 'Multiple Leaks', desc: 'Locate & repair 3 separate leaks.', difficulty: 'EASY', getData: () => structuredClone(SpaceLeak.Level1Phase2) },
      { phase: 3, level: 1, playable: true, title: 'Level 1 – Phase 3: Advanced Repair Challenges', shortLabel: 'Adv. Challenges', desc: 'Pipe leak, valve & wire puzzle.', difficulty: 'SYSTEMS', getData: () => structuredClone(SpaceLeak.Level1Phase3) },
      { phase: 4, level: 1, playable: true, title: 'Level 1 – Phase 4: Final Training Mission', shortLabel: 'Final Training', desc: '2 leaks, power & Emergency Switch.', difficulty: 'FINAL L1', getData: () => structuredClone(SpaceLeak.Level1Phase4) },

      { phase: 5, level: 2, playable: true, title: 'Level 2 – Phase 5: Moving Obstacles', shortLabel: 'Moving Obstacles', desc: 'Dodge arm, cargo & fan; seal 2 leaks.', difficulty: 'MEDIUM', getData: () => structuredClone(SpaceLeak.Level2Phase5) },
      { phase: 6, level: 2, playable: true, title: 'Level 2 – Phase 6: Advanced Moving Obstacles', shortLabel: 'Adv. Obstacles', desc: 'Laser, crusher, drone & 3 repairs.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level2Phase6) },
      { phase: 7, level: 2, playable: true, title: 'Level 2 – Phase 7: Dangerous Maintenance Zone', shortLabel: 'Danger Zone', desc: 'Steam, electric floor & cooling unit.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level2Phase7) },
      { phase: 8, level: 2, playable: true, title: 'Level 2 – Phase 8: Level 2 Final Mission', shortLabel: 'L2 Final Mission', desc: 'Combined gauntlet & Emergency Panel.', difficulty: 'FINAL L2', getData: () => structuredClone(SpaceLeak.Level2Phase8) },

      { phase: 9, level: 3, playable: true, title: 'Level 3 – Phase 9: Critical Oxygen Failure', shortLabel: 'Critical O₂', desc: 'Seal main & secondary O₂ ruptures.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level3Phase9) },
      { phase: 10, level: 3, playable: true, title: 'Level 3 – Phase 10: Oxygen Supply Hunt', shortLabel: 'Supply Hunt', desc: 'O₂ tanks, refill stations & pipelines.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level3Phase10) },
      { phase: 11, level: 3, playable: true, title: 'Level 3 – Phase 11: Emergency Life Support', shortLabel: 'Life Support', desc: 'Filters, ventilation & control console.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level3Phase11) },
      { phase: 12, level: 3, playable: true, title: 'Level 3 – Phase 12: Final Oxygen Emergency', shortLabel: 'L3 Final O₂', desc: 'O₂ generator & central life support.', difficulty: 'FINAL L3', getData: () => structuredClone(SpaceLeak.Level3Phase12) },

      { phase: 13, level: 4, playable: true, title: 'Level 4 – Phase 13: Power Failure', shortLabel: 'Power Failure', desc: 'Dark corridors, backup generator & bus.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level4Phase13) },
      { phase: 14, level: 4, playable: true, title: 'Level 4 – Phase 14: Reactor Danger', shortLabel: 'Reactor Danger', desc: 'Overheating core & thermal countdown.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level4Phase14) },
      { phase: 15, level: 4, playable: true, title: 'Level 4 – Phase 15: Security Lockdown', shortLabel: 'Security Lock', desc: 'Drones, lasers & vault cipher panel.', difficulty: 'HARD', getData: () => structuredClone(SpaceLeak.Level4Phase15) },
      { phase: 16, level: 4, playable: true, title: 'Level 4 – Phase 16: Advanced Survival Mission', shortLabel: 'L4 Final Survival', desc: 'Power, reactor & lockdown combined.', difficulty: 'FINAL L4', getData: () => structuredClone(SpaceLeak.Level4Phase16) },

      { phase: 17, level: 5, playable: true, title: 'Level 5 – Phase 17: Final Mission Begins', shortName: 'Final Begins', shortLabel: 'Final Begins', desc: 'Breached aft deck, O₂ & power grid.', difficulty: 'EXTREME', getData: () => structuredClone(SpaceLeak.Level5Phase17) },
      { phase: 18, level: 5, playable: true, title: 'Level 5 – Phase 18: Deep Space Escape', shortLabel: 'Deep Space EVA', desc: 'Exterior hull platforms & debris.', difficulty: 'EXTREME', getData: () => structuredClone(SpaceLeak.Level5Phase18) },
      { phase: 19, level: 5, playable: true, title: 'Level 5 – Phase 19: Last System Restoration', shortLabel: 'System Restore', desc: 'O₂, Power, Navigation & Life Support.', difficulty: 'EXTREME', getData: () => structuredClone(SpaceLeak.Level5Phase19) },
      { phase: 20, level: 5, playable: true, title: 'Level 5 – Phase 20: Final Space Rescue', shortLabel: 'Final Rescue', desc: 'Final check, countdown & evacuation!', difficulty: 'FINALE', getData: () => structuredClone(SpaceLeak.Level5Phase20) },
    ],

    getPhase(phaseNumber) {
      return this.phases.find((entry) => entry.phase === phaseNumber) || null;
    },

    isUnlocked(phaseNumber) {
      const saved = Progression.load();
      return phaseNumber <= saved.highestUnlockedPhase;
    },

    hasPlayablePhase(phaseNumber) {
      const entry = this.getPhase(phaseNumber);
      return Boolean(entry && entry.playable && typeof entry.getData === 'function');
    },
  };
})(window);
