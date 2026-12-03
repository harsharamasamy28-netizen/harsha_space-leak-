(function initHudModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Synchronizes game simulation state to the DOM HUD without unnecessary per-frame reflows.
   */
  class HUDController {
    constructor() {
      this.els = {
        levelPhase: document.getElementById('hud-level-phase'),
        oxygenCard: document.getElementById('hud-oxygen-card'),
        oxygenValue: document.getElementById('hud-oxygen-value'),
        oxygenBar: document.getElementById('hud-oxygen-bar'),
        oxygenState: document.getElementById('hud-oxygen-state'),
        healthCard: document.getElementById('hud-health-card'),
        healthValue: document.getElementById('hud-health-value'),
        healthState: document.getElementById('hud-health-state'),
        repairCard: document.getElementById('hud-repair-card'),
        repairTitle: document.getElementById('hud-repair-title'),
        repairStatus: document.getElementById('hud-repair-status'),
        activeLeaks: document.getElementById('hud-active-leaks'),
        repairBar: document.getElementById('hud-repair-bar'),
        toolCard: document.getElementById('hud-tool-card'),
        toolStatus: document.getElementById('hud-tool-status'),
        toolHint: document.getElementById('hud-tool-hint'),
        scoreValue: document.getElementById('hud-score-value'),
        scoreTotal: document.getElementById('hud-score-total'),
        p3Counter: document.getElementById('hud-p3-counter'),
        emergencyAlert: document.getElementById('hud-emergency-alert'),
        p3Pipe: document.getElementById('hud-p3-pipe'),
        p3PipeLabel: document.getElementById('hud-p3-pipe-label'),
        p3PipeVal: document.getElementById('hud-p3-pipe-val'),
        p3Pressure: document.getElementById('hud-p3-pressure'),
        p3PressureLabel: document.getElementById('hud-p3-pressure-label'),
        p3PressureVal: document.getElementById('hud-p3-pressure-val'),
        p3Electrical: document.getElementById('hud-p3-electrical'),
        p3ElectricalLabel: document.getElementById('hud-p3-electrical-label'),
        p3ElectricalVal: document.getElementById('hud-p3-electrical-val'),
        p4Switch: document.getElementById('hud-p4-switch'),
        p4SwitchVal: document.getElementById('hud-p4-switch-val'),
        p7Cooling: document.getElementById('hud-p7-cooling'),
        p7CoolingVal: document.getElementById('hud-p7-cooling-val'),
        p11LifeSup: document.getElementById('hud-p11-lifesup'),
        p11LifeSupVal: document.getElementById('hud-p11-lifesup-val'),
        p15Security: document.getElementById('hud-p15-security'),
        p15SecurityVal: document.getElementById('hud-p15-security-val'),
        p18Nav: document.getElementById('hud-p18-nav'),
        p18NavVal: document.getElementById('hud-p18-nav-val'),
        p14Reactor: document.getElementById('hud-p14-reactor'),
        p14ReactorVal: document.getElementById('hud-p14-reactor-val'),
        p5Next: document.getElementById('hud-p5-next'),
        p5Avoided: document.getElementById('hud-p5-avoided'),
        p5AvoidedVal: document.getElementById('hud-p5-avoided-val'),
        p5Exit: document.getElementById('hud-p5-exit'),
        p5ExitVal: document.getElementById('hud-p5-exit-val'),
        p5ObjList: document.getElementById('phase5-objectives-list'),
        pauseBtn: document.getElementById('btn-pause'),
        audioBtn: document.getElementById('btn-audio-toggle'),
        touchBtn: document.getElementById('btn-touch-toggle'),
        touchInteract: document.getElementById('btn-touch-interact'),
        touchRepair: document.getElementById('btn-touch-repair'),
        roadmapTag5: document.getElementById('roadmap-tag-5'),
        roadmapTag6: document.getElementById('roadmap-tag-6'),
        roadmapTag7: document.getElementById('roadmap-tag-7'),
        roadmapTagL3: document.getElementById('roadmap-tag-l3'),
        roadmapTagL4: document.getElementById('roadmap-tag-l4'),
        roadmapTagL5: document.getElementById('roadmap-tag-l5'),
        menuL1Badge: document.getElementById('menu-l1-badge'),
        srAnnouncer: document.getElementById('sr-announcer'),
        srAlert: document.getElementById('sr-alert'),
      };

      this.cache = {};
      this.scorePopTimeout = null;
    }

    announce(message, urgent = false) {
      const target = urgent ? this.els.srAlert : this.els.srAnnouncer;
      if (!target || !message || this.cache[urgent ? 'lastAlert' : 'lastPolite'] === message) return;
      this.cache[urgent ? 'lastAlert' : 'lastPolite'] = message;
      target.textContent = '';
      global.requestAnimationFrame(() => {
        target.textContent = message;
      });
    }

    _setText(key, el, value) {
      if (!el || this.cache[key] === value) return;
      this.cache[key] = value;
      el.textContent = value;
    }

    _setAttr(key, el, attr, value) {
      if (!el || this.cache[key] === value) return;
      this.cache[key] = value;
      el.setAttribute(attr, value);
    }

    triggerScorePop() {
      const el = this.els.scoreValue;
      if (!el) return;
      el.classList.add('is-pop');
      if (this.scorePopTimeout) global.clearTimeout(this.scorePopTimeout);
      this.scorePopTimeout = global.setTimeout(() => {
        el.classList.remove('is-pop');
      }, 280);
    }

    update(snapshot) {
      const {
        levelNumber,
        phaseNumber,
        oxygenPct,
        oxygenStatus,
        healthPct,
        repairedCount,
        totalLeaks,
        activeOxygenLeaks,
        repairProgress,
        isRepairing,
        hasRepairTool,
        score,
        preservedTotal,
        systemStatuses,
        emergencyWarnings,
        phase5Telemetry,
        nextObjectiveKind,
        canPause,
        nearToolStation,
        nearLeak,
        reactorCountdown,
      } = snapshot;

      const activeRemaining = Math.max(0, totalLeaks - repairedCount);
      const isPhase3 = phaseNumber === 3;
      const isPhase4 = phaseNumber === 4;
      const isPhase5 = phaseNumber === 5;
      const isPhase6 = phaseNumber === 6;
      const isLevel2Track = phaseNumber >= 5;

      this._setText('levelPhase', this.els.levelPhase, `Level ${levelNumber} · Phase ${phaseNumber}`);
      this._setAttr('bodyPhase', document.body, 'data-phase', String(phaseNumber));
      this._setAttr('bodySurvival', document.body, 'data-survival', isLevel2Track ? 'true' : 'false');
      this._setAttr('bodyObjCols', document.body, 'data-objective-cols', isPhase5 ? '4' : '3');

      // Oxygen meter & status
      this._setText('oxygenPct', this.els.oxygenValue, `${oxygenPct}%`);
      this._setAttr('oxygenStatus', this.els.oxygenCard, 'data-status', oxygenStatus);
      if (this.cache.oxygenFill !== oxygenPct) {
        this.cache.oxygenFill = oxygenPct;
        document.documentElement.style.setProperty('--oxygen-fill', `${Math.max(0, Math.min(100, oxygenPct))}%`);
      }

      const o2ActiveCount = activeOxygenLeaks ?? activeRemaining;
      const oxygenStateLabel =
        oxygenStatus === 'stabilized'
          ? 'STABILIZED'
          : oxygenStatus === 'critical'
            ? 'TRAINING RESERVE'
            : oxygenStatus === 'warning'
              ? 'LOW O₂ WARNING'
              : o2ActiveCount > 1
                ? `${o2ActiveCount} LEAKS DRAINING`
                : 'LEAKING SLOWLY';
      this._setText('oxygenState', this.els.oxygenState, oxygenStateLabel);

      // Suit Health
      const hp = healthPct ?? 100;
      const hpStatus = hp <= 30 ? 'critical' : hp <= 65 ? 'warning' : 'nominal';
      this._setAttr('healthStatus', this.els.healthCard, 'data-status', hpStatus);
      this._setText('healthPct', this.els.healthValue, `${hp}%`);
      this._setText(
        'healthState',
        this.els.healthState,
        hp <= 30 ? 'SUIT CRITICAL!' : hp <= 65 ? 'SUIT DAMAGED' : 'SUIT NOMINAL'
      );
      if (this.cache.healthFill !== hp) {
        this.cache.healthFill = hp;
        document.documentElement.style.setProperty('--health-fill', `${Math.max(0, Math.min(100, hp))}%`);
      }

      // Repair / Objective status card
      this._setText('repairTitle', this.els.repairTitle, phaseNumber >= 6 ? 'REPAIRS & MISSION' : isPhase5 ? 'LEAKS & MISSION' : isPhase4 ? 'OBJECTIVES' : isPhase3 ? 'SYSTEMS' : 'REPAIRS');
      let repairStateAttr = 'alert';
      let repairLabel = '';
      let progressPct = 0;

      if (isLevel2Track && phase5Telemetry) {
        const done = phase5Telemetry.completedCount;
        const tot = phase5Telemetry.totalObjectives;
        const noun = phaseNumber >= 6 ? 'REPAIRS' : 'LEAKS REPAIRED';
        const showCompleted =
          totalLeaks > 0 ? repairedCount >= totalLeaks : done >= tot;
        if (showCompleted) {
          repairStateAttr = 'repaired';
          repairLabel = `${noun}: ${repairedCount}/${totalLeaks}`;
          progressPct = 100;
        } else if (isRepairing) {
          repairStateAttr = 'repairing';
          progressPct = Math.round(repairProgress * 100);
          repairLabel = `REPAIRING ${progressPct}%`;
        } else {
          repairLabel = `${noun}: ${repairedCount}/${totalLeaks}`;
          progressPct = totalLeaks > 0 ? Math.round((repairedCount / totalLeaks) * 100) : Math.round((done / Math.max(1, tot)) * 100);
        }
        this._setText(
          'activeLeaks',
          this.els.activeLeaks,
          `OBJECTIVES: ${done}/${tot} · AVOIDED: ${phase5Telemetry.avoidedCount}/${phase5Telemetry.totalObstacles}`
        );
      } else if (isPhase4 && systemStatuses) {
        const done = systemStatuses.objectivesCompleted;
        const tot = systemStatuses.objectivesTotal;
        repairLabel = done >= tot ? `ALL COMPLETED (${done}/${tot})` : `OBJECTIVES: ${done}/${tot}`;
        if (done >= tot) {
          repairStateAttr = 'repaired';
          progressPct = 100;
        } else if (isRepairing) {
          repairStateAttr = 'repairing';
          progressPct = Math.round(repairProgress * 100);
          repairLabel = `PROGRESS ${progressPct}%`;
        } else {
          progressPct = Math.round((done / tot) * 100);
        }
        this._setText(
          'activeLeaks',
          this.els.activeLeaks,
          systemStatuses.o2Active === 0
            ? 'O₂ LEAKS: 2/2 REPAIRED'
            : `REMAINING LEAKS: ${systemStatuses.o2Active}`
        );
      } else {
        repairLabel = isPhase3
          ? `SYSTEMS RESTORED: ${repairedCount}/${totalLeaks}`
          : `LEAKS REPAIRED: ${repairedCount}/${totalLeaks}`;
        if (repairedCount >= totalLeaks && totalLeaks > 0) {
          repairStateAttr = 'repaired';
          repairLabel = totalLeaks === 1 ? 'PATCHED (1/1)' : repairLabel;
          progressPct = 100;
        } else if (isRepairing) {
          repairStateAttr = 'repairing';
          progressPct = Math.round(repairProgress * 100);
          repairLabel = `REPAIRING ${progressPct}%`;
        } else {
          progressPct = totalLeaks > 0 ? Math.round((repairedCount / totalLeaks) * 100) : 0;
        }
        this._setText(
          'activeLeaks',
          this.els.activeLeaks,
          activeRemaining === 0
            ? 'ALL SYSTEMS STABLE'
            : isPhase3
              ? `${activeRemaining} SYSTEM${activeRemaining === 1 ? '' : 'S'} DAMAGED`
              : `ACTIVE LEAKS: ${activeRemaining}`
        );
      }

      this._setAttr('repairState', this.els.repairCard, 'data-status', repairStateAttr);
      this._setText('repairLabel', this.els.repairStatus, repairLabel);

      if (this.cache.repairFill !== progressPct) {
        this.cache.repairFill = progressPct;
        document.documentElement.style.setProperty('--repair-fill', `${progressPct}%`);
      }

      // Extended Telemetry Strip (Phases 3–20)
      if (isLevel2Track && phase5Telemetry) {
        this._updateLevel2Strip(phaseNumber, phase5Telemetry, systemStatuses, nextObjectiveKind, repairedCount, totalLeaks, reactorCountdown);
      } else {
        this._hideDynamicP7PlusPills();
        if (this.els.p3Pipe) this.els.p3Pipe.hidden = false;
        if (this.els.p3Pressure) this.els.p3Pressure.hidden = false;
        if (this.els.p3Electrical) this.els.p3Electrical.hidden = false;
        if (this.els.p4Switch) this.els.p4Switch.hidden = false;
        if ((isPhase3 || isPhase4) && systemStatuses) {
          this._updateTelemetryStrip(isPhase4, systemStatuses, emergencyWarnings, nextObjectiveKind, repairedCount, totalLeaks);
        }
      }

      // Repair Tool availability
      this._setAttr('toolEquipped', this.els.toolCard, 'data-equipped', String(hasRepairTool));
      this._setText('toolStatus', this.els.toolStatus, hasRepairTool ? 'AVAILABLE' : 'NOT COLLECTED');
      this._setText(
        'toolHint',
        this.els.toolHint,
        hasRepairTool ? 'Ready for repairs [SPACE / E]' : 'Collect at Tool Station [E]'
      );

      // Score & Preserved Career Total
      if (this.cache.score !== String(score)) {
        if (this.cache.score !== undefined && Number(score) > Number(this.cache.score)) {
          this.triggerScorePop();
        }
        this._setText('score', this.els.scoreValue, String(score));
      }
      this._setText('scoreTotal', this.els.scoreTotal, `TOTAL: ${Math.max(score, preservedTotal || 0)}`);

      if (this.els.pauseBtn && this.els.pauseBtn.disabled !== !canPause) {
        this.els.pauseBtn.disabled = !canPause;
      }

      if (this.els.touchRepair) {
        this.els.touchRepair.classList.toggle('is-highlighted', Boolean((nearToolStation && !hasRepairTool) || nearLeak));
      }
      if (this.els.touchInteract) {
        this.els.touchInteract.classList.toggle('is-highlighted', Boolean(nearToolStation || nearLeak));
      }
    }

    _updateTelemetryStrip(isPhase4, sys, emergencyWarnings, nextKind, repairedCount, totalLeaks) {
      if (isPhase4) {
        const done = sys.objectivesCompleted;
        const tot = sys.objectivesTotal;
        const counterText =
          done >= tot
            ? `ALL OBJECTIVES COMPLETED: ${done}/${tot}`
            : `FINAL TRAINING OBJECTIVES: ${done}/${tot}`;
        this._setText('p3Counter', this.els.p3Counter, counterText);

        if (emergencyWarnings) {
          this._setText('emergAlert', this.els.emergencyAlert, emergencyWarnings.headline);
          const sev = !emergencyWarnings.hasActiveWarnings
            ? sys.switchState === 'Activated'
              ? 'ok'
              : 'ready'
            : emergencyWarnings.critical
              ? 'critical'
              : 'warning';
          this._setAttr('emergSev', this.els.emergencyAlert, 'data-severity', sev);
        }

        const o2State = sys.o2Done
          ? 'restored'
          : nextKind === 'pipe_leak' || nextKind === 'hull_breach'
            ? 'next'
            : 'active';
        this._setAttr('p3PipeState', this.els.p3Pipe, 'data-state', o2State);
        if (this.els.p3PipeLabel) {
          const valSpan = this.els.p3PipeVal;
          this._setText('p3PipePrefix', this.els.p3PipeLabel.firstChild, 'Oxygen leaks: ');
          this._setText('p3PipeVal', valSpan, `${sys.o2Repaired}/${sys.o2Total}`);
        }

        const presDone = sys.pressureState === 'Restored';
        this._setAttr(
          'p3PresState',
          this.els.p3Pressure,
          'data-state',
          presDone ? 'restored' : sys.pressureState === 'Restoring' ? 'repairing' : nextKind === 'pressure_valve' ? 'next' : 'active'
        );
        this._setText(
          'p3PresVal',
          this.els.p3PressureVal,
          presDone ? 'Restored' : `${sys.pressureState} (${sys.pressurePct}%)`
        );

        const elecDone = sys.electricalState === 'Online';
        this._setAttr(
          'p3ElecState',
          this.els.p3Electrical,
          'data-state',
          elecDone ? 'restored' : nextKind === 'electrical_panel' ? 'next' : 'active'
        );
        this._setText('p3ElecVal', this.els.p3ElectricalVal, sys.electricalState || 'Offline');

        const sw = sys.switchState || 'Locked';
        const swAttr =
          sw === 'Activated'
            ? 'restored'
            : sw === 'Verifying'
              ? 'repairing'
              : sw === 'Ready'
                ? 'next'
                : 'locked';
        this._setAttr('p4SwitchState', this.els.p4Switch, 'data-state', swAttr);
        this._setText('p4SwitchVal', this.els.p4SwitchVal, sw);
      } else {
        this._setText('p3Counter', this.els.p3Counter, `SYSTEMS RESTORED: ${repairedCount}/${totalLeaks}`);
        const pipeDone = sys.pipeState === 'Repaired';
        this._setAttr(
          'p3PipeState',
          this.els.p3Pipe,
          'data-state',
          pipeDone ? 'restored' : sys.pipeState === 'Repairing' ? 'repairing' : nextKind === 'pipe_leak' ? 'next' : 'active'
        );
        if (this.els.p3PipeLabel) {
          this._setText('p3PipePrefix', this.els.p3PipeLabel.firstChild, 'Pipe Leak: ');
          this._setText('p3PipeVal', this.els.p3PipeVal, sys.pipeState || 'Active');
        }

        const presDone = sys.pressureState === 'Restored';
        this._setAttr(
          'p3PresState',
          this.els.p3Pressure,
          'data-state',
          presDone ? 'restored' : sys.pressureState === 'Restoring' ? 'repairing' : nextKind === 'pressure_valve' ? 'next' : 'active'
        );
        this._setText('p3PresVal', this.els.p3PressureVal, `${sys.pressureState} (${sys.pressurePct}%)`);

        const elecDone = sys.electricalState === 'Online';
        this._setAttr(
          'p3ElecState',
          this.els.p3Electrical,
          'data-state',
          elecDone ? 'restored' : nextKind === 'electrical_panel' ? 'next' : 'active'
        );
        this._setText('p3ElecVal', this.els.p3ElectricalVal, sys.electricalState || 'Offline');
      }
    }

    _hideDynamicP7PlusPills() {
      if (this.els.p7Cooling) this.els.p7Cooling.hidden = true;
      if (this.els.p11LifeSup) this.els.p11LifeSup.hidden = true;
      if (this.els.p15Security) this.els.p15Security.hidden = true;
      if (this.els.p18Nav) this.els.p18Nav.hidden = true;
      if (this.els.p14Reactor) this.els.p14Reactor.hidden = true;
    }

    _updateLevel2Strip(phaseNumber, p5, sys, nextKind, repairedCount, totalLeaks, reactorCountdown) {
      const done = p5.completedCount;
      const tot = p5.totalObjectives;
      this._setText(
        'p3Counter',
        this.els.p3Counter,
        done >= tot ? `ALL OBJECTIVES COMPLETED: ${done}/${tot}` : `MISSION OBJECTIVES: ${done}/${tot}`
      );
      this._setText('p5Next', this.els.p5Next, `NEXT: ${p5.nextLabel}`);
      this._setAttr(
        'p5NextSev',
        this.els.p5Next,
        'data-severity',
        done >= tot ? 'ok' : p5.exitUnlocked ? 'ready' : 'warning'
      );

      const hasObstacles = p5.totalObstacles > 0;
      if (this.els.p5Avoided) {
        this.els.p5Avoided.hidden = !hasObstacles;
        if (hasObstacles) {
          const avoidedAll = p5.avoidedCount >= p5.totalObstacles;
          this._setAttr('p5AvoidedState', this.els.p5Avoided, 'data-state', avoidedAll ? 'restored' : 'active');
          this._setText('p5AvoidedVal', this.els.p5AvoidedVal, `${p5.avoidedCount}/${p5.totalObstacles}`);
        }
      }

      if (phaseNumber === 5) {
        if (this.els.p3Pipe) {
          this.els.p3Pipe.hidden = false;
          if (this.els.p3PipeLabel) {
            this._setText('p3PipePrefix', this.els.p3PipeLabel.firstChild, 'Oxygen Leaks: ');
            this._setText('p3PipeVal', this.els.p3PipeVal, `${repairedCount}/${totalLeaks}`);
          }
          this._setAttr('p3PipeState', this.els.p3Pipe, 'data-state', repairedCount >= totalLeaks ? 'restored' : 'active');
        }
        if (this.els.p3Pressure) this.els.p3Pressure.hidden = true;
        if (this.els.p3Electrical) this.els.p3Electrical.hidden = true;
        this._hideDynamicP7PlusPills();
      } else if (phaseNumber === 6 && sys) {
        if (this.els.p3Pipe) {
          this.els.p3Pipe.hidden = false;
          const pipeDone = sys.pipeState === 'Repaired';
          this._setAttr(
            'p3PipeState',
            this.els.p3Pipe,
            'data-state',
            pipeDone ? 'restored' : sys.pipeState === 'Repairing' ? 'repairing' : nextKind === 'pipe_leak' ? 'next' : 'active'
          );
          if (this.els.p3PipeLabel) {
            this._setText('p3PipePrefix', this.els.p3PipeLabel.firstChild, 'Oxygen Pipe: ');
            this._setText('p3PipeVal', this.els.p3PipeVal, sys.pipeState || 'Active');
          }
        }
        if (this.els.p3Electrical) {
          this.els.p3Electrical.hidden = false;
          const elecDone = sys.electricalState === 'Online';
          this._setAttr(
            'p3ElecState',
            this.els.p3Electrical,
            'data-state',
            elecDone ? 'restored' : nextKind === 'electrical_panel' ? 'next' : 'active'
          );
          this._setText('p3ElecVal', this.els.p3ElectricalVal, sys.electricalState || 'Offline');
        }
        if (this.els.p3Pressure) {
          this.els.p3Pressure.hidden = false;
          const presDone = sys.pressureState === 'Restored';
          this._setAttr(
            'p3PresState',
            this.els.p3Pressure,
            'data-state',
            presDone ? 'restored' : sys.pressureState === 'Restoring' ? 'repairing' : nextKind === 'pressure_valve' ? 'next' : 'active'
          );
          this._setText('p3PresVal', this.els.p3PressureVal, `${sys.pressureState} (${sys.pressurePct}%)`);
        }
        this._hideDynamicP7PlusPills();
      } else if (sys) {
        const showO2 = sys.o2Total > 0;
        if (this.els.p3Pipe) {
          this.els.p3Pipe.hidden = !showO2;
          if (showO2) {
            this._setAttr(
              'p3PipeState',
              this.els.p3Pipe,
              'data-state',
              sys.o2Done ? 'restored' : sys.pipeState === 'Repairing' ? 'repairing' : nextKind === 'pipe_leak' || nextKind === 'hull_breach' ? 'next' : 'active'
            );
            if (this.els.p3PipeLabel) {
              const prefix = sys.pipeState && sys.o2Total > 1 ? 'O₂ Pipes: ' : sys.pipeState ? 'Oxygen Pipe: ' : 'Oxygen Leaks: ';
              const val = sys.pipeState && sys.o2Total === 1 ? sys.pipeState : `${sys.o2Repaired}/${sys.o2Total}`;
              this._setText('p3PipePrefix', this.els.p3PipeLabel.firstChild, prefix);
              this._setText('p3PipeVal', this.els.p3PipeVal, val);
            }
          }
        }

        const showPres = Boolean(sys.pressureState);
        if (this.els.p3Pressure) {
          this.els.p3Pressure.hidden = !showPres;
          if (showPres) {
            const presDone = sys.pressureState === 'Restored';
            this._setAttr(
              'p3PresState',
              this.els.p3Pressure,
              'data-state',
              presDone ? 'restored' : sys.pressureState === 'Restoring' ? 'repairing' : nextKind === 'pressure_valve' ? 'next' : 'active'
            );
            this._setText('p3PresVal', this.els.p3PressureVal, `${sys.pressureState} (${sys.pressurePct}%)`);
          }
        }

        const showElec = Boolean(sys.electricalState);
        if (this.els.p3Electrical) {
          this.els.p3Electrical.hidden = !showElec;
          if (showElec) {
            const elecDone = sys.electricalState === 'Online';
            this._setAttr(
              'p3ElecState',
              this.els.p3Electrical,
              'data-state',
              elecDone ? 'restored' : nextKind === 'electrical_panel' ? 'next' : 'active'
            );
            this._setText('p3ElecVal', this.els.p3ElectricalVal, sys.electricalState);
          }
        }

        const showCool = Boolean(sys.coolingState);
        if (this.els.p7Cooling) {
          this.els.p7Cooling.hidden = !showCool;
          if (showCool) {
            this._setAttr(
              'p7CoolingState',
              this.els.p7Cooling,
              'data-state',
              sys.coolingDone ? 'restored' : nextKind === 'cooling_unit' ? 'next' : 'active'
            );
            const tLabel = sys.coolingTemp !== null ? `${sys.coolingTemp}°C` : sys.coolingState;
            this._setText('p7CoolingVal', this.els.p7CoolingVal, `${sys.coolingState} (${tLabel})`);
          }
        }

        const showLifeSup = Boolean(sys.lifeSupportState);
        if (this.els.p11LifeSup) {
          this.els.p11LifeSup.hidden = !showLifeSup;
          if (showLifeSup) {
            const lsDone = sys.lifeSupportState === 'Online';
            this._setAttr(
              'p11LifeSupState',
              this.els.p11LifeSup,
              'data-state',
              lsDone ? 'restored' : nextKind === 'life_support_console' ? 'next' : 'active'
            );
            this._setText('p11LifeSupVal', this.els.p11LifeSupVal, sys.lifeSupportState);
          }
        }

        const showSecurity = Boolean(sys.securityState);
        if (this.els.p15Security) {
          this.els.p15Security.hidden = !showSecurity;
          if (showSecurity) {
            this._setAttr(
              'p15SecurityState',
              this.els.p15Security,
              'data-state',
              sys.securityUnlocked ? 'restored' : nextKind === 'access_code' ? 'next' : 'active'
            );
            this._setText('p15SecurityVal', this.els.p15SecurityVal, sys.securityState);
          }
        }

        const showNav = Boolean(sys.navigationState);
        if (this.els.p18Nav) {
          this.els.p18Nav.hidden = !showNav;
          if (showNav) {
            const navDone = sys.navigationState === 'Online';
            this._setAttr(
              'p18NavState',
              this.els.p18Nav,
              'data-state',
              navDone ? 'restored' : nextKind === 'navigation_panel' ? 'next' : 'active'
            );
            this._setText('p18NavVal', this.els.p18NavVal, sys.navigationState);
          }
        }

        const showReactor = reactorCountdown !== null && reactorCountdown !== undefined;
        if (this.els.p14Reactor) {
          this.els.p14Reactor.hidden = !showReactor;
          if (showReactor) {
            const cooled = Boolean(sys.coolingDone);
            const secs = Math.max(0, Math.ceil(reactorCountdown));
            this._setAttr(
              'p14ReactorSev',
              this.els.p14Reactor,
              'data-severity',
              cooled ? 'ok' : secs <= 25 ? 'critical' : 'warning'
            );
            this._setText('p14ReactorVal', this.els.p14ReactorVal, cooled ? 'STABLE' : `${secs}s`);
          }
        }
      }

      if (this.els.p5Exit) {
        const showExit = p5.hasExit !== false;
        this.els.p5Exit.hidden = !showExit;
        if (showExit) {
          this._setAttr(
            'p5ExitState',
            this.els.p5Exit,
            'data-state',
            p5.exitReached ? 'restored' : p5.exitUnlocked ? 'next' : 'locked'
          );
          this._setText(
            'p5ExitVal',
            this.els.p5ExitVal,
            p5.exitReached ? 'Cleared' : p5.exitUnlocked ? 'Open' : 'Locked'
          );
        }
      }

      // Update numbered mission objectives checklist without recreating nodes unnecessarily
      const sig = p5.items.map((it) => `${it.id}:${it.state}`).join('|');
      if (this.els.p5ObjList && this.cache.p5ObjSig !== sig) {
        this.cache.p5ObjSig = sig;
        this.els.p5ObjList.innerHTML = '';
        for (let i = 0; i < p5.items.length; i += 1) {
          const item = p5.items[i];
          const li = document.createElement('li');
          li.className = 'p5-obj-item';
          li.setAttribute('data-state', item.state);

          const icon = document.createElement('span');
          icon.className = 'p5-obj-icon';
          icon.textContent = item.state === 'done' ? '✓' : item.state === 'next' ? '▶' : `${i + 1}.`;

          const label = document.createElement('span');
          label.textContent = item.text;

          li.appendChild(icon);
          li.appendChild(label);
          this.els.p5ObjList.appendChild(li);
        }
      }
    }

    syncProgression(savedData) {
      const high = Number(savedData?.highestUnlockedPhase || 1);
      const allPreview = Boolean(savedData?.sandboxAllUnlocked);

      const item5 = document.querySelector('#menu-roadmap-list [data-phase="5"]');
      if (item5 && this.els.roadmapTag5) {
        item5.classList.add('is-active');
        this.els.roadmapTag5.textContent = 'Playable';
      }
      const item6 = document.querySelector('#menu-roadmap-list [data-phase="6"]');
      if (item6 && this.els.roadmapTag6) {
        item6.classList.add('is-active');
        this.els.roadmapTag6.textContent = 'Playable';
      }
      const p7Unlocked = Boolean(allPreview || savedData?.phase7Unlocked || high >= 7);
      const item7 = document.querySelector('#menu-roadmap-list [data-phase="7"]');
      if (item7 && this.els.roadmapTag7) {
        item7.classList.toggle('is-active', p7Unlocked);
        item7.classList.toggle('is-unlocked', p7Unlocked);
        this.els.roadmapTag7.textContent = p7Unlocked ? 'Playable' : 'Locked';
      }

      const l3Unlocked = Boolean(allPreview || savedData?.level3Unlocked || high >= 9);
      const itemL3 = document.querySelector('#menu-roadmap-list [data-phase="9"]');
      if (itemL3 && this.els.roadmapTagL3) {
        itemL3.classList.toggle('is-active', l3Unlocked);
        itemL3.classList.toggle('is-unlocked', l3Unlocked);
        this.els.roadmapTagL3.textContent = l3Unlocked ? 'Playable' : 'Locked';
      }

      const l4Unlocked = Boolean(allPreview || savedData?.level4Unlocked || high >= 13);
      const itemL4 = document.querySelector('#menu-roadmap-list [data-phase="13"]');
      if (itemL4 && this.els.roadmapTagL4) {
        itemL4.classList.toggle('is-active', l4Unlocked);
        itemL4.classList.toggle('is-unlocked', l4Unlocked);
        this.els.roadmapTagL4.textContent = l4Unlocked ? 'Playable' : 'Locked';
      }

      const l5Unlocked = Boolean(allPreview || savedData?.level5Unlocked || high >= 17);
      const itemL5 = document.querySelector('#menu-roadmap-list [data-phase="17"]');
      if (itemL5 && this.els.roadmapTagL5) {
        itemL5.classList.toggle('is-active', l5Unlocked);
        itemL5.classList.toggle('is-unlocked', l5Unlocked);
        this.els.roadmapTagL5.textContent = l5Unlocked ? 'Playable' : 'Locked';
      }

      if (this.els.menuL1Badge) {
        if (savedData?.gameCompleted) {
          this.els.menuL1Badge.textContent = 'CAMPAIGN MASTERED ★';
        } else if (l5Unlocked) {
          this.els.menuL1Badge.textContent = 'LEVEL 5 RESCUE UNLOCKED';
        } else if (l4Unlocked) {
          this.els.menuL1Badge.textContent = 'LEVEL 4 SURVIVAL UNLOCKED';
        } else if (l3Unlocked) {
          this.els.menuL1Badge.textContent = 'LEVEL 3 O₂ CRISIS UNLOCKED';
        } else if (savedData?.level1Completed) {
          this.els.menuL1Badge.textContent = 'LEVEL 1 COMPLETED ★';
        } else {
          this.els.menuL1Badge.textContent = 'LEVEL 1 TRAINING';
        }
      }
    }

    syncToggles(audioEnabled, touchActive) {
      if (this.els.audioBtn) {
        this.els.audioBtn.setAttribute('aria-pressed', String(audioEnabled));
        const icon = this.els.audioBtn.querySelector('span[aria-hidden="true"]');
        if (icon) icon.textContent = audioEnabled ? '🔊' : '🔇';
      }
      if (this.els.touchBtn) {
        this.els.touchBtn.setAttribute('aria-pressed', String(touchActive));
      }
    }
  }

  SpaceLeak.HUDController = HUDController;
})(window);
