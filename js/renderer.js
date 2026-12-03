(function initRendererModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Single-screen 2D Spaceship Interior Canvas Renderer.
   * Supports both Phase 1 (single breach) and multi-leak Phase 2+ pipes, vents,
   * directional welding beams, leak radar markers, and contextual prompts.
   */
  class SpaceshipRenderer {
    constructor(canvas, spriteSheet) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.spriteSheet = spriteSheet;
      this.stars = this._createStarfield(38);
      this.reducedMotion = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    _createStarfield(count) {
      const stars = [];
      for (let i = 0; i < count; i += 1) {
        stars.push({
          x: Math.random() * 1120,
          y: 12 + Math.random() * 68,
          r: 0.7 + Math.random() * 1.4,
          speed: 4 + Math.random() * 10,
          alpha: 0.4 + Math.random() * 0.6,
        });
      }
      return stars;
    }

    render(state) {
      const {
        level,
        player,
        oxygen,
        repairSystem,
        obstacleSystem,
        particles,
        time,
        nearToolStation,
        nearbyLeak,
        nearExitDoor,
        nearestLeakInfo,
        oxygenPickups,
        nearPickup,
        securityUnlocked,
        lightsRestored,
        rescueAnimProgress,
        mode,
      } = state;
      const ctx = this.ctx;
      const W = level.world.width;
      const H = level.world.height;
      this.worldWidth = W;
      this.worldHeight = H;

      ctx.save();
      ctx.clearRect(0, 0, W, H);

      this._drawFloor(ctx, level, time, repairSystem, obstacleSystem);
      this._drawBulkheadsAndViewport(ctx, level, time, oxygen, repairSystem);
      this._drawPipesAndVents(ctx, level, time, repairSystem);
      this._drawControlPanel(ctx, level, time);
      this._drawInteriorWalls(ctx, level, repairSystem, time, securityUnlocked);
      this._drawOxygenWallMonitor(ctx, oxygen, repairSystem, time);
      this._drawCompletionIndicatorPanel(ctx, repairSystem, time, level.exitDoor);
      this._drawRelayEquipment(ctx, level, time);
      this._drawExitDoor(ctx, level, repairSystem, nearExitDoor, time);
      this._drawToolStation(ctx, level.toolStation, player, nearToolStation, time);
      this._drawLeaks(ctx, level, repairSystem, player, nearbyLeak, time);
      if (oxygenPickups && oxygenPickups.length > 0) {
        this._drawOxygenPickups(ctx, oxygenPickups, nearPickup, time);
      }

      const obstacles = obstacleSystem ? obstacleSystem.getAll() : (level.movingObstacles || []);
      if (obstacles.length > 0) {
        this._drawMovingObstacles(ctx, obstacles, time);
      }

      this._drawAstronaut(ctx, player, repairSystem, time);

      if (level.darknessMode && !lightsRestored) {
        this._drawPowerDarknessMask(ctx, level, player, repairSystem, time);
      }

      if (mode === 'PLAYING' && nearestLeakInfo && (level.leaks.length > 1 || level.exitDoor)) {
        this._drawLeakRadar(ctx, player, nearestLeakInfo, time);
      }

      particles.draw(ctx);

      if (mode === 'PLAYING' || mode === 'COMPLETED_ANIM') {
        this._drawContextualPrompts(ctx, state);
      }

      if (rescueAnimProgress > 0) {
        this._drawRescueCinematic(ctx, level, rescueAnimProgress, time);
      }

      ctx.restore();
    }

    _drawFloor(ctx, level, time, repairSystem, obstacleSystem) {
      const { x, y, w, h } = level.world.floorBounds;

      const variant = level.sectorVariant || 'standard';
      const isEngineering = variant === 'engineering';
      const isEmergency = variant === 'emergency';
      const isExterior = variant === 'exterior_space';
      const isReactor = variant === 'reactor_room';
      const isO2Emerg = variant === 'oxygen_emergency' || variant === 'life_support';
      const isMaintenance =
        variant === 'maintenance' ||
        variant === 'advanced_maintenance' ||
        level.phaseNumber >= 5;
      const isAdvMaint = variant === 'advanced_maintenance' || level.phaseNumber >= 6;

      if (isExterior) {
        ctx.fillStyle = '#030812';
        ctx.fillRect(x, y, w, h);
        for (let i = 0; i < this.stars.length; i += 1) {
          const s = this.stars[i];
          const sy = y + ((s.y * 7.1) % h);
          const sx = x + ((s.x * 1.13 + (this.reducedMotion ? 0 : time * s.speed * 1.4)) % w);
          ctx.fillStyle = `rgba(188, 226, 255, ${s.alpha * 0.85})`;
          ctx.beginPath();
          ctx.arc(sx, sy, s.r * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(18, 35, 62, 0.92)';
        ctx.strokeStyle = '#3c5f8a';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 6, y + 6, 174, h - 12);
        ctx.strokeRect(x + 6, y + 6, 174, h - 12);
        ctx.fillRect(x + 180, y + 30, w - 380, h - 60);
        ctx.strokeRect(x + 180, y + 30, w - 380, h - 60);
        ctx.fillRect(x + w - 200, y + 6, 194, h - 12);
        ctx.strokeRect(x + w - 200, y + 6, 194, h - 12);
      } else {
        const deckGrad = ctx.createLinearGradient(0, y, 0, y + h);
        deckGrad.addColorStop(
          0,
          isReactor ? '#1d1324' : isO2Emerg ? '#18142a' : isAdvMaint ? '#0e192d' : isMaintenance ? '#101d31' : isEmergency ? '#0f1b30' : isEngineering ? '#101d32' : '#122036'
        );
        deckGrad.addColorStop(
          0.5,
          isReactor ? '#24182e' : isO2Emerg ? '#1c1d36' : isAdvMaint ? '#122139' : isMaintenance ? '#14253e' : isEmergency ? '#14233d' : isEngineering ? '#15243d' : '#172844'
        );
        deckGrad.addColorStop(
          1,
          isReactor ? '#120a18' : isO2Emerg ? '#101022' : isAdvMaint ? '#091120' : isMaintenance ? '#0b1526' : isEmergency ? '#0b1424' : isEngineering ? '#0c1627' : '#0f1b2e'
        );
        ctx.fillStyle = deckGrad;
        ctx.fillRect(x, y, w, h);
      }

      ctx.strokeStyle = 'rgba(126, 159, 198, 0.14)';
      ctx.lineWidth = 1;
      const tileSize = 48;
      for (let gx = x; gx <= x + w; gx += tileSize) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + h);
        ctx.stroke();
      }
      for (let gy = y; gy <= y + h; gy += tileSize) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + w, gy);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(160, 192, 230, 0.2)';
      for (let gx = x + 6; gx < x + w; gx += tileSize * 2) {
        for (let gy = y + 6; gy < y + h; gy += tileSize * 2) {
          ctx.fillRect(gx, gy, 2, 2);
        }
      }

      // Floor recessed conduit runs in multi-leak phases
      if (level.extraConduits && level.extraConduits.length > 0) {
        ctx.save();
        for (let i = 0; i < level.extraConduits.length; i += 1) {
          const c = level.extraConduits[i];
          ctx.strokeStyle = 'rgba(51, 75, 107, 0.48)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(c.x1, c.y1);
          ctx.lineTo(c.x2, c.y2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
          ctx.lineWidth = 2;
          ctx.setLineDash([10, 10]);
          ctx.lineDashOffset = this.reducedMotion ? 0 : -time * 24;
          ctx.beginPath();
          ctx.moveTo(c.x1, c.y1);
          ctx.lineTo(c.x2, c.y2);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (isEmergency) {
        // Highlight Central Emergency Control Room floor zone
        const allOk = repairSystem.allRepaired();
        ctx.save();
        ctx.fillStyle = allOk ? 'rgba(34, 229, 138, 0.06)' : 'rgba(255, 78, 91, 0.06)';
        ctx.strokeStyle = allOk ? 'rgba(34, 229, 138, 0.35)' : 'rgba(255, 140, 36, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(374, 152, 372, 304, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = allOk ? 'rgba(34, 229, 138, 0.78)' : 'rgba(255, 184, 128, 0.72)';
        ctx.font = '700 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MAIN EMERGENCY CONTROL ROOM', 560, 174);
        ctx.restore();
      } else if (isMaintenance) {
        // Maintenance sector zone boundary & fixed floor hazard tracks
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(236, 114, 820, 454, 10);
        ctx.stroke();

        ctx.fillStyle = 'rgba(130, 186, 232, 0.72)';
        ctx.font = '700 10px monospace';
        ctx.textAlign = 'center';
        const sectorLabel = level.phaseNumber >= 7
          ? `L${level.levelNumber} · P${level.phaseNumber} · ${level.shortName}`
          : isAdvMaint
            ? 'ADV. MAINT · LEVEL 2'
            : 'SPACESHIP MAINTENANCE SECTOR · LEVEL 2';
        ctx.fillText(
          sectorLabel,
          isAdvMaint ? 463 : 435,
          isAdvMaint ? 155 : 158
        );

        if (isReactor) {
          const pulseR = this.reducedMotion ? 0.5 : 0.35 + 0.25 * Math.sin(time * 5);
          const cooled = repairSystem.getSystemStatuses().coolingDone;
          ctx.fillStyle = cooled ? 'rgba(34, 229, 138, 0.08)' : `rgba(255, 78, 91, ${pulseR * 0.24})`;
          ctx.strokeStyle = cooled ? 'rgba(34, 229, 138, 0.45)' : 'rgba(255, 110, 64, 0.5)';
          ctx.beginPath();
          ctx.arc(734, 294, 86, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        const obsList = obstacleSystem ? obstacleSystem.getAll() : (level.movingObstacles || []);
        for (let i = 0; i < obsList.length; i += 1) {
          const obs = obsList[i];
          if (obs.type === 'mechanical_arm') {
            const trackW = (obs.maxX - obs.minX) + obs.w + 24;
            ctx.fillStyle = 'rgba(255, 140, 36, 0.1)';
            ctx.strokeStyle = 'rgba(255, 140, 36, 0.45)';
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.roundRect(obs.minX - 10, obs.baseY - 8, trackW, obs.h + 16, 6);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(255, 189, 115, 0.8)';
            ctx.font = '700 9px monospace';
            ctx.fillText('HAZARD: MECHANICAL ARM RAIL', obs.minX - 10 + trackW / 2, obs.baseY + obs.h + 20);
          } else if (obs.type === 'cargo_box' || obs.type === 'moving_platform') {
            const trackH = (obs.maxY - obs.minY) + obs.h + 16;
            ctx.fillStyle = 'rgba(255, 184, 77, 0.08)';
            ctx.strokeStyle = 'rgba(255, 184, 77, 0.4)';
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.roundRect(obs.baseX - 6, obs.minY - 8, obs.w + 12, trackH, 6);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(255, 200, 118, 0.78)';
            ctx.font = '700 9px monospace';
            ctx.textAlign = 'right';
            ctx.fillText(
              obs.type === 'moving_platform' ? 'PLATFORM TRACK' : 'CARGO RAIL',
              obs.baseX - 10,
              obs.minY + 4
            );
            ctx.textAlign = 'center';
          } else if (obs.type === 'mechanical_crusher') {
            const isWarnOrDown = obs.crusherState === 'warning' || obs.crusherState === 'crushing';
            ctx.fillStyle = isWarnOrDown ? 'rgba(255, 78, 91, 0.16)' : 'rgba(255, 140, 36, 0.08)';
            ctx.strokeStyle = isWarnOrDown ? 'rgba(255, 78, 91, 0.65)' : 'rgba(255, 140, 36, 0.4)';
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.roundRect(obs.baseX - 4, obs.baseY + 46, obs.w + 8, (obs.downHeight || 178) - 42, 4);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (obs.type === 'patrol_drone' && obs.waypoints && obs.waypoints.length >= 2) {
            ctx.strokeStyle = obs.alerted ? 'rgba(255, 78, 91, 0.38)' : 'rgba(0, 229, 255, 0.24)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            obs.waypoints.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.closePath();
            ctx.stroke();
            ctx.setLineDash([]);
          } else if (obs.type === 'steam_vent') {
            ctx.strokeStyle = obs.hazardState === 'active' ? 'rgba(210, 246, 255, 0.5)' : 'rgba(0, 229, 255, 0.22)';
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
            ctx.setLineDash([]);
          } else if (obs.type === 'electrical_floor' || obs.type === 'unstable_floor') {
            ctx.strokeStyle = obs.hazardState === 'active' ? 'rgba(255, 78, 91, 0.5)' : 'rgba(255, 184, 77, 0.28)';
            ctx.setLineDash([6, 5]);
            ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
            ctx.setLineDash([]);
          } else if (obs.type === 'rotating_machinery') {
            ctx.strokeStyle = 'rgba(255, 140, 36, 0.25)';
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.arc(obs.cx, obs.cy, obs.bladeLength || 64, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        ctx.restore();
      }

      // Illuminated deck walkway guide connecting spawn -> tool station -> challenge zones
      const glowPulse = this.reducedMotion ? 0.28 : 0.2 + Math.sin(time * 2.5) * 0.08;
      ctx.save();
      ctx.strokeStyle = `rgba(0, 229, 255, ${glowPulse})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(level.spawn.x, level.spawn.y);
      ctx.lineTo(level.toolStation.x, level.toolStation.y - 38);
      if (isAdvMaint) {
        ctx.moveTo(level.spawn.x, level.spawn.y);
        ctx.lineTo(282, 300);
        ctx.lineTo(282, 424);
        ctx.moveTo(282, 300);
        ctx.lineTo(780, 260);
        ctx.lineTo(846, 176);
        ctx.moveTo(780, 260);
        ctx.lineTo(780, 510);
        ctx.lineTo(848, 510);
        ctx.moveTo(960, 449);
        ctx.lineTo(960, 212);
        ctx.lineTo(1024, 212);
      } else if (isMaintenance) {
        ctx.moveTo(level.spawn.x, level.spawn.y);
        ctx.lineTo(296, 300);
        ctx.lineTo(296, 424);
        ctx.moveTo(296, 300);
        ctx.lineTo(540, 300);
        ctx.lineTo(740, 300);
        ctx.lineTo(806, 176);
        ctx.moveTo(740, 300);
        ctx.lineTo(740, 458);
        ctx.lineTo(960, 458);
        ctx.moveTo(860, 214);
        ctx.lineTo(1026, 214);
      } else if (isEmergency) {
        ctx.moveTo(level.spawn.x, level.spawn.y);
        ctx.lineTo(274, 276);
        ctx.lineTo(274, 165);
        ctx.moveTo(274, 276);
        ctx.lineTo(860, 276);
        ctx.lineTo(980, 232);
        ctx.moveTo(860, 276);
        ctx.lineTo(860, 454);
        ctx.lineTo(980, 454);
      } else if (isEngineering) {
        ctx.lineTo(312, 340);
        ctx.lineTo(312, 175);
        ctx.moveTo(312, 340);
        ctx.lineTo(616, 360);
        ctx.lineTo(790, 271);
      } else {
        ctx.lineTo(420, 270);
        ctx.lineTo(790, 270);
        if (level.leaks.length > 1) {
          ctx.moveTo(420, 270);
          ctx.lineTo(324, 175);
          ctx.moveTo(608, 270);
          ctx.lineTo(608, 412);
        }
      }
      ctx.stroke();
      ctx.restore();

      if (isEngineering) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 140, 36, 0.14)';
        ctx.fillRect(422, 236, 112, 64);
        ctx.fillStyle = 'rgba(130, 178, 224, 0.55)';
        ctx.font = '700 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SECTOR B · ENGINEERING BAY', 478, 178);
        ctx.restore();
      }

      // Floor ventilation grates
      this._drawFloorGrate(ctx, 180, 196, 68, 42);
      this._drawFloorGrate(ctx, isEmergency ? 806 : 684, isEmergency ? 388 : 380, 84, 42);

      // Left airlock entry pad under astronaut spawn
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(0, 229, 255, 0.08)';
      ctx.beginPath();
      ctx.roundRect(level.spawn.x - 44, level.spawn.y - 44, 88, 88, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(176, 228, 255, 0.72)';
      ctx.font = '700 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AIRLOCK SAFE ZONE', level.spawn.x, level.spawn.y + 36);
      ctx.restore();
    }

    _drawFloorGrate(ctx, x, y, w, h) {
      ctx.save();
      ctx.fillStyle = '#091220';
      ctx.strokeStyle = '#334d6e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#233752';
      ctx.lineWidth = 2;
      for (let sx = x + 8; sx < x + w - 4; sx += 8) {
        ctx.beginPath();
        ctx.moveTo(sx, y + 5);
        ctx.lineTo(sx, y + h - 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawBulkheadsAndViewport(ctx, level, time, oxygen, repairSystem) {
      const W = level.world.width;
      const H = level.world.height;
      const fb = level.world.floorBounds;
      const topH = fb.y;
      const rightX = fb.x + fb.w;
      const botY = fb.y + fb.h;
      const isEmergency =
        level.sectorVariant === 'emergency' ||
        level.sectorVariant === 'oxygen_emergency' ||
        level.sectorVariant === 'reactor_room';
      const isMaintenance = level.phaseNumber >= 5;

      const wallGrad = ctx.createLinearGradient(0, 0, 0, topH);
      wallGrad.addColorStop(0, '#1e2e47');
      wallGrad.addColorStop(0.75, '#2b3e5c');
      wallGrad.addColorStop(1, '#162338');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, W, topH);

      this._drawStarViewport(ctx, 56, 12, (isEmergency || isMaintenance) ? 330 : 260, 56, time, W);
      this._drawStarViewport(ctx, W - 260, 12, 200, 56, time, W);

      ctx.fillStyle = '#1b2a42';
      ctx.fillRect(0, topH, fb.x, H - topH);
      ctx.fillRect(rightX, topH, W - rightX, H - topH);
      ctx.fillRect(0, botY, W, H - botY);

      ctx.strokeStyle = isEmergency && !repairSystem.allRepaired() ? '#7d4954' : '#4e6b91';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(fb.x, fb.y, fb.w, fb.h);

      // Left airlock door visual
      ctx.fillStyle = '#253957';
      ctx.strokeStyle = '#6080a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(8, level.spawn.y - 60, 38, 120, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(36, level.spawn.y - 10, 6, 20);

      // Warning beacon lights along upper bulkhead corners
      const allRepaired = repairSystem.allRepaired();
      const warningFlash = this.reducedMotion ? 0.85 : 0.45 + 0.55 * Math.abs(Math.sin(time * (isEmergency ? 5.5 : 4)));
      const beaconColor = allRepaired
        ? 'rgba(34, 229, 138, 0.9)'
        : oxygen.isLow() || isEmergency
          ? `rgba(255, 78, 91, ${warningFlash})`
          : `rgba(255, 140, 36, ${warningFlash})`;

      const beaconXs = (isEmergency || isMaintenance) ? [68, 360, W - 360, W - 68] : [68, W - 68];
      beaconXs.forEach((bx) => {
        ctx.save();
        ctx.fillStyle = beaconColor;
        ctx.shadowColor = beaconColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(bx, topH - 14, 5.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    _drawStarViewport(ctx, x, y, w, h, time, worldW = 960) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fillStyle = '#030812';
      ctx.fill();
      ctx.clip();

      for (let i = 0; i < this.stars.length; i += 1) {
        const s = this.stars[i];
        const drift = this.reducedMotion ? 0 : time * s.speed;
        const sx = ((s.x - drift) % worldW + worldW) % worldW;
        if (sx >= x && sx <= x + w && s.y >= y && s.y <= y + h) {
          ctx.fillStyle = `rgba(205, 236, 255, ${s.alpha})`;
          ctx.beginPath();
          ctx.arc(sx, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.restore();
    }

    _drawPipesAndVents(ctx, level, time, repairSystem) {
      const allRepaired = repairSystem.allRepaired();
      const fb = level.world.floorBounds;
      const rightPipeX = fb.x + fb.w - 28;
      const midStart = Math.round(level.world.width / 2 + 16);

      ctx.save();
      ctx.fillStyle = '#334b6b';
      ctx.strokeStyle = '#6283ab';
      ctx.lineWidth = 1.5;

      // Upper-left feeder pipe for multi-leak phases
      if (level.leaks.length > 1) {
        ctx.fillRect(216, 74, 136, 12);
        ctx.strokeRect(216, 74, 136, 12);
      }

      // Main overhead oxygen conduit leading to right bulkhead
      const conduitEndX = level.exitDoor ? fb.x + fb.w - 110 : rightPipeX + 10;
      ctx.fillRect(midStart, 74, conduitEndX - midStart, 12);
      ctx.strokeRect(midStart, 74, conduitEndX - midStart, 12);

      // Vertical pipe descending along right wall to starboard breach/valve junction
      if (!level.exitDoor) {
        ctx.fillRect(rightPipeX, 74, 14, 214);
        ctx.strokeRect(rightPipeX, 74, 14, 214);
      }

      ctx.strokeStyle = allRepaired ? '#22e58a' : '#00e5ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = this.reducedMotion ? 0 : -time * 36;
      ctx.beginPath();
      ctx.moveTo(midStart + 8, 80);
      ctx.lineTo(conduitEndX - 4, 80);
      if (!level.exitDoor) {
        ctx.lineTo(rightPipeX + 7, 270);
      }
      if (level.leaks.length > 1) {
        ctx.moveTo(220, 80);
        ctx.lineTo(348, 80);
      }
      ctx.stroke();
      ctx.restore();

      const manifold = level.walls.find((w) => w.id === 'pipe-manifold');
      if (manifold) {
        ctx.save();
        ctx.fillStyle = '#243854';
        ctx.strokeStyle = '#537399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(manifold.x, manifold.y, manifold.w, manifold.h, 5);
        ctx.fill();
        ctx.stroke();

        this._drawVentFan(ctx, manifold.x + 28, manifold.y + 18, 12, time);
        this._drawVentFan(ctx, manifold.x + 68, manifold.y + 18, 12, time);

        ctx.fillStyle = '#9fc0e6';
        ctx.font = '700 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('VENT SYSTEM', manifold.x + 124, manifold.y + 21);
        ctx.restore();
      }
    }

    _drawVentFan(ctx, cx, cy, r, time) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#0d1a2e';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4f6d91';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (!this.reducedMotion) ctx.rotate(time * 4.5);
      ctx.fillStyle = '#7ea3cc';
      for (let i = 0; i < 4; i += 1) {
        ctx.rotate(Math.PI / 2);
        ctx.fillRect(-1.5, -r + 2, 3, r - 3);
      }
      ctx.restore();
    }

    _drawControlPanel(ctx, level, time) {
      const panels = level.walls.filter((w) => w.kind === 'console');
      for (let p = 0; p < panels.length; p += 1) {
        const panel = panels[p];
        ctx.save();
        ctx.fillStyle = '#1d304b';
        ctx.strokeStyle = '#4e719c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(panel.x, panel.y, panel.w, panel.h, 6);
        ctx.fill();
        ctx.stroke();

        const screenW = Math.floor((panel.w - 36) / 2);
        ctx.fillStyle = '#071b30';
        ctx.fillRect(panel.x + 12, panel.y + 8, screenW, 20);
        ctx.fillRect(panel.x + 24 + screenW, panel.y + 8, screenW, 20);

        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= screenW - 8; i += 4) {
          const wy = panel.y + 18 + Math.sin(i * 0.25 + (this.reducedMotion ? 0 : time * 4)) * 5;
          if (i === 0) ctx.moveTo(panel.x + 16 + i, wy);
          else ctx.lineTo(panel.x + 16 + i, wy);
        }
        ctx.stroke();

        const leds = ['#00e5ff', '#22e58a', '#ff8c24', '#00e5ff'];
        const ledSpacing = Math.max(12, Math.floor((screenW - 8) / 4));
        leds.forEach((c, idx) => {
          ctx.fillStyle = c;
          ctx.fillRect(panel.x + 28 + screenW + idx * ledSpacing, panel.y + 14, 8, 6);
        });

        ctx.fillStyle = '#9ec4eb';
        ctx.font = '700 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(panel.label || 'SPACESHIP CONTROL PANEL', panel.x + panel.w / 2, panel.y + panel.h - 6);
        ctx.restore();
      }
    }

    _drawInteriorWalls(ctx, level, repairSystem, time, securityUnlocked = false) {
      const walls = level.walls.filter((w) => w.kind === 'interior_wall' || w.kind === 'security_gate');
      if (walls.length === 0) return;

      const allOk = repairSystem.allRepaired();
      const pulse = this.reducedMotion ? 0.9 : 0.6 + 0.4 * Math.sin(time * 4);
      ctx.save();
      for (let i = 0; i < walls.length; i += 1) {
        const w = walls[i];
        if (w.kind === 'security_gate') {
          if (securityUnlocked) {
            ctx.strokeStyle = '#22e58a';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.strokeRect(w.x + 6, w.y + 4, w.w - 12, w.h - 8);
            ctx.setLineDash([]);
            ctx.fillStyle = '#8ef5c8';
            ctx.font = '800 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('GATE OPEN', w.x + w.w / 2, w.y + w.h / 2);
          } else {
            ctx.fillStyle = 'rgba(255, 58, 78, 0.24)';
            ctx.strokeStyle = '#ff4e5b';
            ctx.lineWidth = 2.5;
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.strokeRect(w.x, w.y, w.w, w.h);
            ctx.fillStyle = '#ff9ea7';
            ctx.font = '800 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('LOCKED', w.x + w.w / 2, w.y + w.h / 2);
          }
          continue;
        }
        ctx.fillStyle = '#243752';
        ctx.strokeStyle = allOk ? '#22e58a' : '#537399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(w.x, w.y, w.w, w.h, 4);
        ctx.fill();
        ctx.stroke();

        // Doorway edge beacon strip
        ctx.fillStyle = allOk ? '#22e58a' : `rgba(0, 229, 255, ${pulse})`;
        const isTop = w.y < 220;
        ctx.fillRect(w.x + 5, isTop ? w.y + w.h - 8 : w.y + 4, w.w - 10, 4);
      }
      ctx.restore();
    }

    _drawOxygenWallMonitor(ctx, oxygen, repairSystem, time) {
      const W = this.worldWidth || 960;
      const x = W / 2 - 142;
      const y = 12;
      const w = 176;
      const h = 62;
      const pct = oxygen.getPercentage();
      const status = oxygen.getStatus();

      const accent =
        status === 'stabilized'
          ? '#22e58a'
          : status === 'critical'
            ? '#ff4e5b'
            : status === 'warning'
              ? '#ff8c24'
              : '#00e5ff';

      ctx.save();
      ctx.fillStyle = '#071324';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#93b7db';
      ctx.font = '700 10px monospace';
      ctx.fillText('O₂ MONITORING SCREEN', x + 10, y + 16);

      ctx.fillStyle = accent;
      ctx.font = '800 18px monospace';
      ctx.fillText(`${pct}%`, x + 10, y + 38);

      ctx.font = '700 10px monospace';
      const label =
        oxygen.stabilized || repairSystem.allRepaired()
          ? 'STABLE'
          : oxygen.isLow()
            ? 'LOW O₂!'
            : 'LEAKING';
      ctx.fillText(label, x + 78, y + 36);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(x + 10, y + 46, w - 20, 8);
      ctx.fillStyle = accent;
      ctx.fillRect(x + 10, y + 46, ((w - 20) * Math.max(0, Math.min(100, pct))) / 100, 8);

      if (this.reducedMotion || Math.sin(time * 5) > 0) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x + w - 14, y + 13, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawCompletionIndicatorPanel(ctx, repairSystem, time, exitDoor) {
      const W = this.worldWidth || 960;
      const x = W / 2 + 46;
      const y = 12;
      const w = 160;
      const h = 62;
      const repaired = repairSystem.getRepairedCount();
      const total = repairSystem.getTotalCount();
      const active = total - repaired;
      const complete = repairSystem.allRepaired();
      const accent = complete ? '#22e58a' : '#ff8c24';
      const pulse = this.reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(time * 4.2);

      ctx.save();
      ctx.fillStyle = '#071324';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();
      ctx.stroke();

      const sys = repairSystem.getSystemStatuses();
      const isPhase4 = Boolean(sys.switchState);
      const isPhase5 = Boolean(exitDoor);
      const elecOffline = sys.electricalState === 'Offline';

      ctx.fillStyle = '#93b7db';
      ctx.font = '700 10px monospace';
      ctx.fillText(
        isPhase5
          ? sys.electricalState
            ? 'SYSTEMS & EXIT'
            : 'MAINTENANCE REPAIR'
          : isPhase4
            ? 'TRAINING OBJECTIVES'
            : sys.electricalState
              ? 'ENGINEERING SYSTEMS'
              : 'HULL STATUS DISPLAY',
        x + 10,
        y + 16
      );

      ctx.fillStyle = accent;
      ctx.globalAlpha = complete ? 1 : pulse;
      ctx.font = '800 12px monospace';
      const statusStr = isPhase5
        ? complete
          ? `EXIT OPEN · ${repaired}/${total}`
          : sys.electricalState
            ? `${repaired}/${total} REPAIRED`
            : `${repaired}/${total} LEAKS REPAIRED`
        : isPhase4
          ? complete
            ? `STABILIZED · ${sys.objectivesCompleted}/${sys.objectivesTotal}`
            : `${sys.objectivesCompleted}/${sys.objectivesTotal} OBJECTIVES`
          : complete
            ? `SEALED · ${repaired}/${total} OK`
            : sys.electricalState
              ? `${repaired}/${total} RESTORED${elecOffline ? '!' : ''}`
              : total === 1
                ? 'BREACH DETECTED'
                : `${active} LEAK${active === 1 ? '' : 'S'} ACTIVE`;
      ctx.fillText(statusStr, x + 10, y + 36);
      ctx.globalAlpha = 1;

      ctx.fillStyle = complete ? 'rgba(34, 229, 138, 0.25)' : 'rgba(255, 140, 36, 0.2)';
      ctx.fillRect(x + 10, y + 44, w - 20, 10);
      ctx.fillStyle = accent;
      const ratio = isPhase4
        ? sys.objectivesCompleted / sys.objectivesTotal
        : total > 0
          ? repaired / total
          : 0;
      const fillW = complete ? w - 24 : Math.max(22, (w - 24) * ratio);
      ctx.fillRect(x + 12, y + 46, fillW, 6);
      ctx.restore();
    }

    _drawRelayEquipment(ctx, level, time) {
      const cargoProps = level.walls.filter((w) => w.kind === 'cargo_prop');
      for (let i = 0; i < cargoProps.length; i += 1) {
        const cp = cargoProps[i];
        ctx.save();
        ctx.fillStyle = '#21344f';
        ctx.strokeStyle = '#6082aa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cp.x, cp.y, cp.w, cp.h, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#142338';
        ctx.fillRect(cp.x + 6, cp.y + 6, cp.w - 12, cp.h - 12);
        ctx.fillStyle = '#ff8c24';
        ctx.fillRect(cp.x + 8, cp.y + 8, 12, 4);
        ctx.fillStyle = '#9ac0e8';
        ctx.font = '700 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(cp.label || 'CARGO', cp.x + cp.w / 2, cp.y + cp.h / 2 + 5);
        ctx.restore();
      }

      const relay = level.walls.find((w) => w.id === 'relay-crate');
      if (!relay) return;

      const isDamagedWall = relay.kind === 'damaged_bulkhead';
      ctx.save();
      ctx.fillStyle = isDamagedWall ? '#283952' : '#223550';
      ctx.strokeStyle = isDamagedWall ? '#ff8c24' : '#4f719c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(relay.x, relay.y, relay.w, relay.h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#122238';
      ctx.fillRect(relay.x + 8, relay.y + 8, relay.w - 16, relay.h - 16);

      if (isDamagedWall) {
        // Damaged metallic wall seam & caution chevron stripes
        ctx.strokeStyle = '#ff8c24';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(relay.x + 14, relay.y + 12);
        ctx.lineTo(relay.x + 28, relay.y + 24);
        ctx.lineTo(relay.x + 20, relay.y + 34);
        ctx.stroke();

        ctx.fillStyle = '#9cb8d9';
        ctx.font = '700 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('METAL WALL', relay.x + relay.w / 2 + 10, relay.y + 26);
      } else {
        ctx.fillStyle = this.reducedMotion || Math.sin(time * 3) > -0.3 ? '#00e5ff' : '#0b6880';
        ctx.fillRect(relay.x + 12, relay.y + 19, 8, 6);
        ctx.fillStyle = '#8cb2db';
        ctx.font = '700 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('LIFE SUPPORT', relay.x + relay.w / 2 + 8, relay.y + 25);
      }
      ctx.restore();
    }

    _drawToolStation(ctx, station, player, nearToolStation, time) {
      const box = station.collider;
      const collected = station.collected;
      const glow = this.reducedMotion ? 0.8 : 0.6 + 0.4 * Math.sin(time * 4);

      ctx.save();

      if (!collected) {
        ctx.strokeStyle = nearToolStation ? '#00e5ff' : `rgba(0, 229, 255, ${0.28 * glow})`;
        ctx.lineWidth = nearToolStation ? 2.5 : 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(station.x, station.y, 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = '#1d324e';
      ctx.strokeStyle = collected ? '#3b5778' : '#00e5ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.w, box.h, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = collected ? '#122136' : 'rgba(0, 229, 255, 0.16)';
      ctx.beginPath();
      ctx.roundRect(box.x + 10, box.y + 8, box.w - 20, box.h - 16, 4);
      ctx.fill();

      if (!collected) {
        const hoverY = this.reducedMotion ? 0 : Math.sin(time * 4) * 2.5;
        ctx.save();
        ctx.translate(station.x, station.y + hoverY);
        ctx.rotate(-0.35);
        ctx.fillStyle = '#ff8c24';
        ctx.strokeStyle = '#ffd79b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-14, -4, 24, 8, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#00e5ff';
        ctx.beginPath();
        ctx.arc(12, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#22e58a';
        ctx.font = '700 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('EQUIPPED', station.x, station.y + 4);
      }

      ctx.fillStyle = collected ? '#7c9bbf' : '#b7ebff';
      ctx.font = '700 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('REPAIR TOOL STATION', station.x, box.y - 7);

      if (!collected && player && !player.hasRepairTool && nearToolStation === false) {
        ctx.fillStyle = `rgba(0, 229, 255, ${0.7 * glow})`;
        ctx.font = '700 10px monospace';
        ctx.fillText('COLLECT [E]', station.x, box.y + box.h + 14);
      }

      ctx.restore();
    }

    _drawLeaks(ctx, level, repairSystem, player, nearbyLeak, time) {
      const leaks = repairSystem.getAllLeaks();
      const showNumbers = leaks.length > 1;

      for (let i = 0; i < leaks.length; i += 1) {
        const leak = leaks[i];
        const isRepaired = leak.state === 'repaired';
        const isRepairing = leak.state === 'repairing';
        const isLocked = repairSystem.isObjectiveLocked(leak);
        const isNear = nearbyLeak && nearbyLeak.id === leak.id;
        const pulse = this.reducedMotion ? 0.85 : 0.55 + 0.45 * Math.sin(time * 6);
        const horizontalPipe = leak.orientation === 'top' || leak.orientation === 'bottom';
        const jitterX = isRepairing && !this.reducedMotion ? (Math.random() - 0.5) * 2.2 : 0;
        const jitterY = isRepairing && !this.reducedMotion ? (Math.random() - 0.5) * 2.2 : 0;

        ctx.save();

        // Pipe / hull / pedestal casing box
        if (leak.pipeRect) {
          const pr = leak.pipeRect;
          ctx.fillStyle = isLocked ? '#1c2a3f' : '#283d59';
          ctx.strokeStyle = isRepaired
            ? '#22e58a'
            : isRepairing
              ? '#00e5ff'
              : isLocked
                ? '#566b87'
                : '#ff8c24';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(pr.x + jitterX, pr.y + jitterY, pr.w, pr.h, 6);
          ctx.fill();
          ctx.stroke();

          if (leak.repairKind !== 'emergency_switch') {
            ctx.fillStyle = '#607fa6';
            if (horizontalPipe) {
              ctx.fillRect(pr.x + 6, pr.y + 4, 4, pr.h - 8);
              ctx.fillRect(pr.x + pr.w - 10, pr.y + 4, 4, pr.h - 8);
            } else {
              ctx.fillRect(pr.x + 4, pr.y + 6, pr.w - 8, 4);
              ctx.fillRect(pr.x + 4, pr.y + pr.h - 10, pr.w - 8, 4);
            }
          }
        }

        // Interaction zone floor highlight
        ctx.strokeStyle = isRepaired
          ? 'rgba(34, 229, 138, 0.45)'
          : isLocked
            ? 'rgba(130, 150, 175, 0.35)'
            : isNear
              ? '#00e5ff'
              : `rgba(255, 140, 36, ${0.45 * pulse})`;
        ctx.lineWidth = isNear ? 2.5 : 1.6;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(leak.x, leak.y, 54, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isRepaired) {
          if (leak.repairKind === 'pressure_valve') {
            this._drawValveWheel(ctx, leak.emitX, leak.emitY, 0, '#22e58a', true);
          } else if (leak.repairKind === 'electrical_panel') {
            this._drawElectricalTerminal(ctx, leak.pipeRect, true, time);
          } else if (leak.repairKind === 'emergency_switch' || leak.repairKind === 'rescue_console') {
            this._drawEmergencySwitch(ctx, leak.pipeRect, 'activated', false, time);
          } else if (
            leak.repairKind === 'cooling_unit' ||
            leak.repairKind === 'access_code' ||
            leak.repairKind === 'life_support_console' ||
            leak.repairKind === 'navigation_panel'
          ) {
            this._drawSpecialTerminal(ctx, leak.pipeRect, leak.repairKind, true, false, time);
          } else {
            // Sealed metallic weld plate + glowing green confirmation LED
            ctx.fillStyle = '#385678';
            ctx.strokeStyle = '#22e58a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (horizontalPipe) {
              ctx.roundRect(leak.emitX - 24, leak.emitY - 12, 48, 24, 4);
            } else {
              ctx.roundRect(leak.emitX - 6, leak.emitY - 24, 26, 48, 4);
            }
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#22e58a';
            ctx.shadowColor = '#22e58a';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(
              horizontalPipe ? leak.emitX : leak.emitX + 7,
              leak.emitY,
              5.2,
              0,
              Math.PI * 2
            );
            ctx.fill();
            ctx.shadowBlur = 0;
          }

          if (leak.toastTimer > 0 && leak.toastText) {
            const ty = leak.orientation === 'top' ? leak.y + 36 : leak.y - 72;
            const tx = leak.orientation === 'right' ? leak.x - 95 : leak.x;
            this._drawFloatingPill(ctx, tx, ty, leak.toastText, '#22e58a');
          }
        } else if (leak.repairKind === 'pressure_valve') {
          const rot = leak.progress * Math.PI * 6;
          this._drawValveWheel(
            ctx,
            leak.emitX,
            leak.emitY,
            rot,
            isRepairing ? '#00e5ff' : '#ff8c24',
            false
          );
        } else if (leak.repairKind === 'electrical_panel') {
          this._drawElectricalTerminal(ctx, leak.pipeRect, false, time);
        } else if (leak.repairKind === 'emergency_switch' || leak.repairKind === 'rescue_console') {
          this._drawEmergencySwitch(
            ctx,
            leak.pipeRect,
            isLocked ? 'locked' : isRepairing ? 'verifying' : 'ready',
            isRepairing,
            time
          );
        } else if (
          leak.repairKind === 'cooling_unit' ||
          leak.repairKind === 'access_code' ||
          leak.repairKind === 'life_support_console' ||
          leak.repairKind === 'navigation_panel'
        ) {
          this._drawSpecialTerminal(ctx, leak.pipeRect, leak.repairKind, false, isLocked, time);
        } else {
          // Glowing orange crack / breach
          ctx.save();
          ctx.shadowColor = '#ff8c24';
          ctx.shadowBlur = 16 * pulse;
          ctx.fillStyle = `rgba(255, 120, 30, ${0.28 * pulse})`;
          ctx.beginPath();
          ctx.arc(leak.emitX, leak.emitY, 24, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#ffb347';
          ctx.lineWidth = 3;
          ctx.beginPath();
          if (horizontalPipe) {
            ctx.moveTo(leak.emitX - 24, leak.emitY - 2 + jitterY);
            ctx.lineTo(leak.emitX - 10, leak.emitY + 7 + jitterY);
            ctx.lineTo(leak.emitX + 2, leak.emitY - 4 + jitterY);
            ctx.lineTo(leak.emitX + 14, leak.emitY + 6 + jitterY);
            ctx.lineTo(leak.emitX + 24, leak.emitY - 2 + jitterY);
          } else {
            ctx.moveTo(leak.emitX + 12, leak.emitY - 26);
            ctx.lineTo(leak.emitX - 2, leak.emitY - 12);
            ctx.lineTo(leak.emitX + 7, leak.emitY);
            ctx.lineTo(leak.emitX - 5, leak.emitY + 14);
            ctx.lineTo(leak.emitX + 10, leak.emitY + 26);
          }
          ctx.stroke();
          ctx.restore();

          // Partially sealed weld plate appearing as progress rises
          if (leak.progress > 0) {
            ctx.fillStyle = 'rgba(0, 229, 255, 0.35)';
            ctx.strokeStyle = '#00e5ff';
            ctx.lineWidth = 1.8;
            if (horizontalPipe) {
              ctx.fillRect(leak.emitX - 22, leak.emitY - 10, 44 * leak.progress, 20);
              ctx.strokeRect(leak.emitX - 22, leak.emitY - 10, 44 * leak.progress, 20);
            } else {
              ctx.fillRect(leak.emitX - 5, leak.emitY - 22, 22, 44 * leak.progress);
              ctx.strokeRect(leak.emitX - 5, leak.emitY - 22, 22, 44 * leak.progress);
            }
          }
        }

        // Pulsing warning triangle + objective tag when incomplete, unlocked, and idle
        if (!isRepaired && !isRepairing && !isLocked) {
          const bob = this.reducedMotion ? 0 : Math.sin(time * 5 + i) * 3;
          let wx = leak.x;
          let wy = leak.y - 68 + bob;
          if (leak.orientation === 'top') {
            wx = leak.x;
            wy = leak.y + 42 + bob;
          } else if (leak.orientation === 'bottom') {
            wx = leak.x;
            wy = leak.y - 44 + bob;
          } else if (leak.orientation === 'center') {
            wx = leak.x;
            wy = leak.y - 54 + bob;
          }

          ctx.fillStyle = leak.repairKind === 'emergency_switch' ? '#00e5ff' : '#ff8c24';
          ctx.beginPath();
          ctx.moveTo(wx, wy - 14);
          ctx.lineTo(wx + 12, wy + 7);
          ctx.lineTo(wx - 12, wy + 7);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#071224';
          ctx.font = '900 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', wx, wy + 4);

          if (showNumbers) {
            ctx.fillStyle = leak.repairKind === 'emergency_switch' ? '#9cf5ff' : '#ffd199';
            ctx.font = '700 9.5px monospace';
            const tag =
              leak.repairKind === 'rescue_console'
                ? 'RESCUE'
                : leak.repairKind === 'emergency_switch'
                  ? 'SWITCH'
                  : leak.repairKind === 'pressure_valve'
                    ? 'VALVE'
                    : leak.repairKind === 'electrical_panel'
                      ? 'POWER'
                      : leak.repairKind === 'cooling_unit'
                        ? 'COOLING'
                        : leak.repairKind === 'access_code'
                          ? 'SECURITY'
                          : leak.repairKind === 'life_support_console'
                            ? 'LIFE SUP'
                            : leak.repairKind === 'navigation_panel'
                              ? 'NAV'
                              : leak.repairKind === 'pipe_leak'
                                ? `PIPE ${leak.number}`
                                : `LEAK ${leak.number}`;
            ctx.fillText(tag, wx, wy + 20);
          }
        } else if (isLocked && (leak.repairKind === 'emergency_switch' || leak.repairKind === 'rescue_console')) {
          ctx.fillStyle = '#92a8c4';
          ctx.font = '700 9.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            leak.repairKind === 'rescue_console' ? 'RESCUE CONSOLE · LOCKED' : 'EMERGENCY SWITCH · LOCKED',
            leak.x,
            leak.y - 36
          );
        }

        // Repair progress bar positioned safely inside cabin
        if (isRepairing || (leak.progress > 0 && !isRepaired)) {
          const barW = 122;
          const barH = 11;
          const maxRight = (this.worldWidth || 960) - 64;
          const bx = Math.max(60, Math.min(maxRight - barW, leak.x - barW / 2));
          const by = leak.orientation === 'top' ? leak.y + 48 : leak.y - 66;

          ctx.fillStyle = 'rgba(5, 11, 22, 0.92)';
          ctx.strokeStyle = '#00e5ff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(bx, by, barW, barH, 5);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#22e58a';
          ctx.beginPath();
          ctx.roundRect(bx + 2, by + 2, Math.max(4, (barW - 4) * leak.progress), barH - 4, 3);
          ctx.fill();

          ctx.fillStyle = '#e8f4ff';
          ctx.font = '700 10px monospace';
          ctx.textAlign = 'center';
          const actionVerb =
            leak.repairKind === 'pressure_valve'
              ? 'PRESSURE'
              : leak.repairKind === 'emergency_switch'
                ? 'INSPECTING'
                : 'PATCHING';
          ctx.fillText(`${actionVerb} ${Math.round(leak.progress * 100)}%`, bx + barW / 2, by - 5);
        }

        // Welding laser arc ONLY for welder pipe/hull leaks (not valve turning)
        if (
          isRepairing &&
          player &&
          (leak.repairKind === 'hull_breach' || leak.repairKind === 'pipe_leak')
        ) {
          const dx = leak.emitX - player.x;
          const dy = leak.emitY - player.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nozzleX = player.x + (dx / len) * 20;
          const nozzleY = player.y + (dy / len) * 20 - 4;
          ctx.save();
          ctx.strokeStyle = Math.random() > 0.4 ? '#00e5ff' : '#fff59d';
          ctx.lineWidth = 2.6;
          ctx.shadowColor = '#00e5ff';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(nozzleX, nozzleY);
          ctx.lineTo(
            leak.emitX + (Math.random() - 0.5) * 8,
            leak.emitY + (Math.random() - 0.5) * 8
          );
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();
      }
    }

    _drawExitDoor(ctx, level, repairSystem, nearExitDoor, time) {
      const door = level.exitDoor;
      if (!door) return;
      const unlocked = repairSystem.allRepaired();
      const pulse = this.reducedMotion ? 0.9 : 0.65 + 0.35 * Math.sin(time * 5);
      const accent = unlocked ? '#22e58a' : '#ff8c24';
      const dr = door.doorRect;

      ctx.save();

      // Floor arrival pad
      ctx.strokeStyle = unlocked ? (nearExitDoor ? '#00e5ff' : `rgba(34, 229, 138, ${pulse})`) : 'rgba(255, 140, 36, 0.45)';
      ctx.lineWidth = nearExitDoor ? 2.5 : 1.6;
      ctx.fillStyle = unlocked ? 'rgba(34, 229, 138, 0.12)' : 'rgba(255, 140, 36, 0.08)';
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(door.x, door.y, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Airlock exit frame on starboard bulkhead
      ctx.fillStyle = unlocked ? '#0c2b26' : '#2b2024';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      if (unlocked) {
        ctx.shadowColor = '#22e58a';
        ctx.shadowBlur = 14 * pulse;
      }
      ctx.beginPath();
      ctx.roundRect(dr.x, dr.y, dr.w, dr.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Inner portal slit / lock light
      ctx.fillStyle = unlocked ? '#22e58a' : '#ff4e5b';
      ctx.fillRect(dr.x + 5, dr.y + 18, 6, dr.h - 36);

      // Door badge label
      ctx.fillStyle = accent;
      ctx.font = '800 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(unlocked ? 'EXIT OPEN' : 'EXIT LOCKED', door.x - 14, dr.y - 10);

      if (unlocked) {
        ctx.fillStyle = '#a8ffd8';
        ctx.font = '700 9px monospace';
        ctx.fillText('ENTER →', door.x, door.y + 4);
      } else {
        const reqTotal = repairSystem.getTotalCount();
        ctx.fillStyle = '#ffbe7d';
        ctx.font = '700 8.5px monospace';
        ctx.fillText(reqTotal > 2 ? `SEAL ${reqTotal} SYSTEMS` : `SEAL ${reqTotal} LEAKS`, door.x - 14, dr.y + dr.h + 14);
      }

      ctx.restore();
    }

    _drawMovingObstacles(ctx, obstacles, time) {
      const pulse = this.reducedMotion ? 0.85 : 0.55 + 0.45 * Math.sin(time * 7);
      for (let i = 0; i < obstacles.length; i += 1) {
        const obs = obstacles[i];
        ctx.save();

        if (obs.type === 'mechanical_arm') {
          ctx.fillStyle = '#1e304a';
          ctx.strokeStyle = '#607fa6';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(obs.anchorX - 10, obs.baseY + 4, 18, obs.h - 8, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#3d5575';
          ctx.fillRect(obs.anchorX + 6, obs.baseY + 15, Math.max(4, obs.x - obs.anchorX + 2), 6);
          ctx.fillRect(obs.anchorX + 6, obs.baseY + obs.h - 21, Math.max(4, obs.x - obs.anchorX + 2), 6);

          ctx.fillStyle = '#2b3e59';
          ctx.strokeStyle = '#ff8c24';
          ctx.lineWidth = 2.4;
          ctx.shadowColor = 'rgba(255, 140, 36, 0.45)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 6);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.fillStyle = '#ff8c24';
          for (let sx = obs.x + 8; sx < obs.x + obs.w - 14; sx += 14) {
            ctx.fillRect(sx, obs.y + 4, 7, 5);
            ctx.fillRect(sx, obs.y + obs.h - 9, 7, 5);
          }
          ctx.fillStyle = '#9bb8db';
          ctx.fillRect(obs.x + obs.w - 6, obs.y + 7, 10, 8);
          ctx.fillRect(obs.x + obs.w - 6, obs.y + obs.h - 15, 10, 8);

          ctx.fillStyle = `rgba(255, 78, 91, ${pulse})`;
          ctx.beginPath();
          ctx.arc(obs.x + obs.w / 2, obs.y + obs.h / 2, 5.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.type === 'cargo_box') {
          ctx.strokeStyle = 'rgba(255, 184, 77, 0.35)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(obs.baseX + 12, obs.minY);
          ctx.lineTo(obs.baseX + 12, obs.maxY + obs.h);
          ctx.moveTo(obs.baseX + obs.w - 12, obs.minY);
          ctx.lineTo(obs.baseX + obs.w - 12, obs.maxY + obs.h);
          ctx.stroke();

          ctx.fillStyle = '#253954';
          ctx.strokeStyle = '#ffb74d';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 7);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#15253b';
          ctx.fillRect(obs.x + 8, obs.y + 10, obs.w - 16, obs.h - 20);

          ctx.fillStyle = '#ff8c24';
          ctx.fillRect(obs.x + 10, obs.y + obs.h / 2 - 4, obs.w - 20, 8);
          ctx.fillStyle = '#e8f4ff';
          ctx.font = '800 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('CARGO', obs.x + obs.w / 2, obs.y + 22);

          ctx.fillStyle = `rgba(255, 140, 36, ${pulse})`;
          ctx.beginPath();
          ctx.arc(obs.x + obs.w / 2, obs.y + obs.h - 14, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (obs.type === 'rotating_fan') {
          const dangerR = obs.dangerRadius || 54;
          const bladeR = obs.bladeRadius || 46;

          ctx.fillStyle = 'rgba(255, 78, 91, 0.14)';
          ctx.strokeStyle = `rgba(255, 78, 91, ${0.45 + 0.4 * pulse})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, dangerR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#0e1b2f';
          ctx.strokeStyle = '#5f80a8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, bladeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.translate(obs.cx, obs.cy);
          ctx.rotate(this.reducedMotion ? 0.35 : obs.angle);
          for (let b = 0; b < 4; b += 1) {
            ctx.rotate(Math.PI / 2);
            ctx.fillStyle = '#ff8c24';
            ctx.beginPath();
            ctx.roundRect(6, -6, bladeR - 10, 12, 4);
            ctx.fill();
            ctx.fillStyle = '#c5dcf5';
            ctx.fillRect(10, -3, bladeR - 18, 6);
          }
          ctx.restore();

          ctx.fillStyle = '#253954';
          ctx.strokeStyle = '#ff4e5b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 78, 91, ${pulse})`;
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ff9ea7';
          ctx.font = '800 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('DANGER: FAN', obs.cx, obs.cy - dangerR - 8);
        } else if (obs.type === 'rotating_laser') {
          const isWarn = obs.laserState === 'warning';
          const isActive = obs.laserState === 'active';
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(obs.cx, obs.cy);
          ctx.arc(obs.cx, obs.cy, obs.beamLength, obs.angleMin, obs.angleMax);
          ctx.closePath();
          ctx.fillStyle = isActive
            ? 'rgba(255, 78, 91, 0.09)'
            : isWarn
              ? 'rgba(255, 165, 36, 0.11)'
              : 'rgba(0, 229, 255, 0.05)';
          ctx.fill();
          ctx.restore();

          if (isActive) {
            ctx.strokeStyle = 'rgba(255, 78, 91, 0.55)';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(obs.cx, obs.cy);
            ctx.lineTo(obs.beamEndX, obs.beamEndY);
            ctx.stroke();

            ctx.strokeStyle = '#ffdfd9';
            ctx.lineWidth = 3.5;
            ctx.shadowColor = '#ff4e5b';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.moveTo(obs.cx, obs.cy);
            ctx.lineTo(obs.beamEndX, obs.beamEndY);
            ctx.stroke();
            ctx.shadowBlur = 0;
          } else if (isWarn) {
            ctx.strokeStyle = `rgba(255, 175, 40, ${0.45 + 0.55 * pulse})`;
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(obs.cx, obs.cy);
            ctx.lineTo(obs.beamEndX, obs.beamEndY);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = 'rgba(0, 229, 255, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 8]);
            ctx.beginPath();
            ctx.moveTo(obs.cx, obs.cy);
            ctx.lineTo(obs.beamEndX, obs.beamEndY);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          ctx.fillStyle = '#1b2b45';
          ctx.strokeStyle = isActive ? '#ff4e5b' : isWarn ? '#ffb74d' : '#00e5ff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, obs.hubRadius || 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isActive ? '#ff4e5b' : isWarn ? '#ffb74d' : '#22e58a';
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isActive ? '#ff9ea7' : isWarn ? '#ffd28a' : '#8df0c5';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isActive ? 'LASER ACTIVE' : isWarn ? '! LASER CHARGING !' : 'LASER SAFE',
            obs.cx + 18,
            obs.cy - (obs.beamLength - 14)
          );
        } else if (obs.type === 'moving_platform') {
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(obs.baseX + 14, obs.minY);
          ctx.lineTo(obs.baseX + 14, obs.maxY + obs.h);
          ctx.moveTo(obs.baseX + obs.w - 14, obs.minY);
          ctx.lineTo(obs.baseX + obs.w - 14, obs.maxY + obs.h);
          ctx.stroke();

          ctx.fillStyle = '#1f3654';
          ctx.strokeStyle = '#ff8c24';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 7);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0f2036';
          ctx.fillRect(obs.x + 8, obs.y + 8, obs.w - 16, obs.h - 16);
          ctx.fillStyle = '#00e5ff';
          ctx.fillRect(obs.x + 12, obs.y + 12, obs.w - 24, 5);
          ctx.fillRect(obs.x + 12, obs.y + obs.h - 17, obs.w - 24, 5);
          ctx.fillStyle = '#e8f4ff';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('PLATFORM', obs.x + obs.w / 2, obs.y + obs.h / 2 + 3);
        } else if (obs.type === 'mechanical_crusher') {
          const isWarn = obs.crusherState === 'warning';
          const isCrush = obs.crusherState === 'crushing' || obs.crusherState === 'retracting';
          const jitterX = isWarn && !this.reducedMotion ? (Math.random() - 0.5) * 3 : 0;

          ctx.fillStyle = '#2d3f59';
          ctx.fillRect(obs.x + 18, obs.baseY, obs.w - 36, Math.max(8, obs.h - 16));

          ctx.fillStyle = isCrush ? '#4b2431' : isWarn ? '#47331c' : '#263954';
          ctx.strokeStyle = isCrush ? '#ff4e5b' : isWarn ? '#ffb74d' : '#6384ab';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(obs.x + jitterX, obs.y + obs.h - 24, obs.w, 24, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isCrush ? '#ff4e5b' : '#ff8c24';
          for (let sx = obs.x + 8; sx < obs.x + obs.w - 10; sx += 14) {
            ctx.fillRect(sx + jitterX, obs.y + obs.h - 7, 8, 5);
          }

          ctx.fillStyle = isCrush ? '#ff9ea7' : isWarn ? '#ffd28a' : '#8df0c5';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isWarn ? '! CRUSHER DROPPING !' : isCrush ? 'CRUSHING!' : 'CRUSHER SAFE',
            obs.baseX + obs.w / 2,
            obs.baseY + (obs.downHeight || 178) + 14
          );
        } else if (obs.type === 'steam_vent') {
          const isWarn = obs.hazardState === 'warning';
          const isActive = obs.hazardState === 'active';
          ctx.fillStyle = isActive
            ? `rgba(210, 245, 255, ${0.34 + 0.14 * pulse})`
            : isWarn
              ? `rgba(255, 184, 77, ${0.14 + 0.12 * pulse})`
              : 'rgba(18, 36, 62, 0.35)';
          ctx.strokeStyle = isActive ? '#9df0ff' : isWarn ? '#ffb74d' : '#3d5d85';
          ctx.lineWidth = isActive ? 2.2 : 1.5;
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 8);
          ctx.fill();
          ctx.stroke();

          if (isActive) {
            ctx.fillStyle = 'rgba(235, 251, 255, 0.45)';
            for (let s = 0; s < 5; s += 1) {
              const bx = obs.x + 16 + ((s * 17 + time * 42) % Math.max(20, obs.w - 28));
              const by = obs.y + 18 + ((s * 29) % Math.max(20, obs.h - 36));
              ctx.beginPath();
              ctx.arc(bx, by, 10 + (s % 3) * 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          ctx.fillStyle = '#253c5c';
          ctx.strokeStyle = isActive ? '#9df0ff' : isWarn ? '#ffb74d' : '#00e5ff';
          ctx.beginPath();
          ctx.roundRect(obs.x - 10, obs.ventY - 14, 16, 28, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isActive ? '#c9f8ff' : isWarn ? '#ffd28a' : '#8df0c5';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isActive ? 'STEAM ACTIVE!' : isWarn ? '! STEAM VENTING !' : 'STEAM SAFE',
            obs.x + obs.w / 2,
            obs.y - 8
          );
        } else if (obs.type === 'electrical_floor') {
          const isWarn = obs.hazardState === 'warning';
          const isActive = obs.hazardState === 'active';
          ctx.fillStyle = isActive
            ? `rgba(0, 210, 255, ${0.22 + 0.16 * pulse})`
            : isWarn
              ? `rgba(255, 180, 40, ${0.15 + 0.14 * pulse})`
              : 'rgba(13, 28, 48, 0.72)';
          ctx.strokeStyle = isActive ? '#00e5ff' : isWarn ? '#ffb74d' : '#35567c';
          ctx.lineWidth = isActive || isWarn ? 2.4 : 1.5;
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 6);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = isActive ? '#a8f8ff' : isWarn ? '#ffcf70' : '#2a4364';
          ctx.lineWidth = 1.6;
          for (let gy = obs.y + 18; gy < obs.y + obs.h - 10; gy += 24) {
            ctx.beginPath();
            ctx.moveTo(obs.x + 8, gy);
            if (isActive) {
              ctx.lineTo(obs.x + obs.w * 0.35, gy - 5);
              ctx.lineTo(obs.x + obs.w * 0.65, gy + 5);
            }
            ctx.lineTo(obs.x + obs.w - 8, gy);
            ctx.stroke();
          }

          ctx.fillStyle = isActive ? '#7cf3ff' : isWarn ? '#ffd28a' : '#8df0c5';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isActive ? 'VOLTAGE ACTIVE!' : isWarn ? '! VOLTAGE FLASH !' : 'FLOOR SAFE',
            obs.x + obs.w / 2,
            obs.y - 8
          );
        } else if (obs.type === 'unstable_floor') {
          const isWarn = obs.hazardState === 'warning';
          const isActive = obs.hazardState === 'active';
          const jx = isWarn && !this.reducedMotion ? (Math.random() - 0.5) * 4 : 0;
          ctx.fillStyle = isActive
            ? 'rgba(42, 14, 22, 0.88)'
            : isWarn
              ? 'rgba(66, 40, 14, 0.72)'
              : 'rgba(20, 35, 56, 0.62)';
          ctx.strokeStyle = isActive ? '#ff4e5b' : isWarn ? '#ffb74d' : '#4a688d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(obs.x + jx, obs.y, obs.w, obs.h, 6);
          ctx.fill();
          ctx.stroke();

          if (isWarn || isActive) {
            ctx.strokeStyle = isActive ? '#ff4e5b' : '#ffab40';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(obs.x + 12 + jx, obs.y + 14);
            ctx.lineTo(obs.x + obs.w * 0.55 + jx, obs.y + obs.h * 0.45);
            ctx.lineTo(obs.x + 20 + jx, obs.y + obs.h * 0.72);
            ctx.lineTo(obs.x + obs.w - 14 + jx, obs.y + obs.h - 14);
            ctx.stroke();
          }

          ctx.fillStyle = isActive ? '#ff9ea7' : isWarn ? '#ffd28a' : '#8df0c5';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isActive ? 'FLOOR UNSAFE!' : isWarn ? '! CRACKING !' : 'PLATE SOLID',
            obs.x + obs.w / 2,
            obs.y - 8
          );
        } else if (obs.type === 'rotating_machinery') {
          const len = obs.bladeLength || 64;
          const isReactorCore = obs.visualVariant === 'reactor';
          const isDebris = obs.visualVariant === 'debris';
          ctx.fillStyle = isReactorCore
            ? 'rgba(255, 78, 91, 0.08)'
            : isDebris
              ? 'rgba(130, 170, 220, 0.07)'
              : 'rgba(255, 140, 36, 0.07)';
          ctx.strokeStyle = isReactorCore ? 'rgba(255, 78, 91, 0.48)' : 'rgba(255, 140, 36, 0.44)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, len, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.save();
          ctx.translate(obs.cx, obs.cy);
          ctx.rotate(obs.angle);
          const blades = obs.bladeCount || 2;
          for (let b = 0; b < blades; b += 1) {
            ctx.rotate((Math.PI * 2) / blades);
            ctx.fillStyle = isReactorCore ? '#4b2334' : isDebris ? '#2f3d52' : '#2a3e5c';
            ctx.strokeStyle = isReactorCore ? '#ff4e5b' : '#ff8c24';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(8, -6, len - 8, 12, 4);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = isReactorCore ? '#ff8f70' : '#ffd59a';
            ctx.fillRect(len - 12, -3, 8, 6);
          }
          ctx.restore();

          ctx.fillStyle = '#192a44';
          ctx.strokeStyle = isReactorCore ? '#ff4e5b' : '#00e5ff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(obs.cx, obs.cy, obs.hubRadius || 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ff9ea7';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            isReactorCore ? 'REACTOR ROTOR' : isDebris ? 'SPACE DEBRIS' : 'DANGER: ROTOR',
            obs.cx,
            obs.cy - len - 8
          );
        } else if (obs.type === 'patrol_drone') {
          const detectR = obs.detectRadius || 126;
          ctx.strokeStyle = obs.alerted
            ? `rgba(255, 78, 91, ${0.4 + 0.35 * pulse})`
            : 'rgba(0, 229, 255, 0.16)';
          ctx.lineWidth = obs.alerted ? 1.8 : 1;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, detectR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = obs.alerted ? '#4a1d28' : '#1b314e';
          ctx.strokeStyle = obs.alerted ? '#ff4e5b' : '#00e5ff';
          ctx.lineWidth = 2.4;
          ctx.shadowColor = obs.alerted ? '#ff4e5b' : '#00e5ff';
          ctx.shadowBlur = obs.alerted ? 14 : 8;
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, obs.radius || 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          ctx.fillStyle = '#88accf';
          ctx.fillRect(obs.x - 22, obs.y - 4, 6, 8);
          ctx.fillRect(obs.x + 16, obs.y - 4, 6, 8);
          ctx.fillStyle = obs.alerted ? '#ff4e5b' : '#00e5ff';
          ctx.beginPath();
          ctx.arc(
            obs.x + Math.cos(obs.angle) * 7,
            obs.y + Math.sin(obs.angle) * 7,
            5,
            0,
            Math.PI * 2
          );
          ctx.fill();

          ctx.fillStyle = obs.alerted ? '#ff9ea7' : '#a3e7ff';
          ctx.font = '800 8.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(obs.alerted ? 'DRONE ALERT!' : 'PATROL DRONE', obs.x, obs.y - 26);
        } else {
          ctx.fillStyle = '#3c4d69';
          ctx.strokeStyle = '#ff8c24';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 5);
          ctx.fill();
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    _drawAstronaut(ctx, player, repairSystem, time) {
      const isRepairing = Boolean(repairSystem.getRepairingLeak());
      const invuln = player.invulnTimer > 0;
      const flicker = invuln && !this.reducedMotion && Math.floor(time * 16) % 2 === 0;

      ctx.save();
      if (flicker) {
        ctx.globalAlpha = 0.5;
      }

      if (invuln) {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      this.spriteSheet.draw(ctx, player.x, player.y, player.direction, player.animFrame, {
        hasRepairTool: player.hasRepairTool,
        isRepairing,
        scaleSize: 58,
      });

      if (player.hasRepairTool && !isRepairing && Math.sin(time * 2) > -1) {
        ctx.fillStyle = 'rgba(0, 229, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(player.x + 18, player.y - 24, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (player.stunTimer > 0) {
        ctx.fillStyle = '#ff8c24';
        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HIT!', player.x, player.y - 34);
      }
      ctx.restore();
    }

    /** Draw compact directional radar chevron around player pointing to nearest active leak. */
    _drawLeakRadar(ctx, player, nearestInfo, time) {
      const { leak, distance, dx, dy } = nearestInfo;
      if (distance <= leak.interactRadius) return;

      const angle = Math.atan2(dy, dx);
      const orbit = 36;
      const ax = player.x + Math.cos(angle) * orbit;
      const ay = player.y + Math.sin(angle) * orbit;
      const pulse = this.reducedMotion ? 0.9 : 0.65 + 0.35 * Math.sin(time * 5);

      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(angle);
      ctx.fillStyle = `rgba(255, 140, 36, ${pulse})`;
      ctx.strokeStyle = '#ffd59a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const meters = Math.max(1, Math.round(distance / 28));
      const shortTag =
        leak.repairKind === 'exit_door'
          ? 'EXIT'
          : leak.repairKind === 'tool_station'
            ? 'TOOL'
            : leak.repairKind === 'rescue_console'
              ? 'RESCUE'
              : leak.repairKind === 'emergency_switch'
                ? 'SWITCH'
                : leak.repairKind === 'pressure_valve'
                  ? 'VALVE'
                  : leak.repairKind === 'electrical_panel'
                    ? 'POWER'
                    : leak.repairKind === 'cooling_unit'
                      ? 'COOL'
                      : leak.repairKind === 'access_code'
                        ? 'SEC'
                        : leak.repairKind === 'life_support_console'
                          ? 'LIFE'
                          : leak.repairKind === 'navigation_panel'
                            ? 'NAV'
                            : leak.repairKind === 'pipe_leak'
                              ? `PIPE ${leak.number}`
                              : `LEAK ${leak.number}`;
      const tag = `${shortTag} · ${meters}m`;
      ctx.save();
      ctx.font = '700 9.5px monospace';
      ctx.fillStyle = 'rgba(255, 182, 104, 0.92)';
      ctx.textAlign = 'center';
      ctx.fillText(tag, player.x, player.y - 38);
      ctx.restore();
    }

    _drawValveWheel(ctx, cx, cy, rotation, color, restored) {
      ctx.save();
      ctx.translate(cx + 8, cy);
      ctx.rotate(rotation);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.2;
      ctx.fillStyle = restored ? 'rgba(34, 229, 138, 0.16)' : 'rgba(255, 140, 36, 0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let s = 0; s < 4; s += 1) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(15, 0);
        ctx.stroke();
      }

      ctx.fillStyle = restored ? '#22e58a' : '#e8f4ff';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawElectricalTerminal(ctx, pipeRect, online, time) {
      if (!pipeRect) return;
      ctx.save();
      const x = pipeRect.x + 14;
      const y = pipeRect.y + 8;
      const w = pipeRect.w - 28;
      const h = pipeRect.h - 16;

      ctx.fillStyle = '#071324';
      ctx.fillRect(x, y, w, h);

      const colors = online ? ['#00e5ff', '#22e58a', '#22e58a'] : ['#ff4e5b', '#ff8c24', '#4b5e78'];
      colors.forEach((c, idx) => {
        const flicker = online || Math.sin(time * 9 + idx) > -0.2;
        ctx.fillStyle = flicker ? c : '#1c2a3d';
        ctx.fillRect(x + 10 + idx * 22, y + 6, 14, h - 12);
      });
      ctx.restore();
    }

    _drawSpecialTerminal(ctx, pipeRect, kind, online, locked, time) {
      if (!pipeRect) return;
      ctx.save();
      const x = pipeRect.x + 10;
      const y = pipeRect.y + 6;
      const w = pipeRect.w - 20;
      const h = pipeRect.h - 12;
      ctx.fillStyle = '#071324';
      ctx.fillRect(x, y, w, h);

      const accent = online
        ? '#22e58a'
        : locked
          ? '#6f85a3'
          : kind === 'cooling_unit'
            ? '#ff6b4a'
            : kind === 'access_code'
              ? '#ff4e5b'
              : '#00e5ff';

      const blink = online || Math.sin(time * 6) > -0.25;
      ctx.fillStyle = blink ? accent : '#22334a';
      ctx.fillRect(x + 6, y + 6, Math.max(8, w * 0.42), h - 12);
      ctx.fillStyle = online ? '#22e58a' : '#ffbd73';
      ctx.fillRect(x + w - 16, y + 6, 8, Math.max(4, (h - 12) / 2));
      ctx.restore();
    }

    _drawOxygenPickups(ctx, pickups, nearPickup, time) {
      const pulse = this.reducedMotion ? 0.85 : 0.65 + 0.35 * Math.sin(time * 5);
      for (let i = 0; i < pickups.length; i += 1) {
        const p = pickups[i];
        if (p.collected) continue;
        const isStation = p.kind === 'refill_station';
        const exhausted = isStation && (p.usesRemaining ?? 1) <= 0;
        const isNear = nearPickup && nearPickup.id === p.id;
        const hover = this.reducedMotion ? 0 : Math.sin(time * 3.5 + i) * 2.5;
        ctx.save();

        ctx.strokeStyle = exhausted
          ? 'rgba(130, 150, 175, 0.35)'
          : isNear
            ? '#22e58a'
            : `rgba(0, 229, 255, ${0.55 * pulse})`;
        ctx.lineWidth = isNear ? 2.4 : 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, isStation ? 32 : 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isStation) {
          ctx.fillStyle = '#132a47';
          ctx.strokeStyle = exhausted ? '#59708f' : '#00e5ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(p.x - 18, p.y - 16, 36, 32, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = exhausted ? '#6d84a3' : '#00e5ff';
          ctx.font = '800 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`O₂ ${p.usesRemaining ?? 0}`, p.x, p.y + 3);
        } else {
          ctx.fillStyle = '#0c3852';
          ctx.strokeStyle = '#6df3ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(p.x - 10, p.y - 14 + hover, 20, 28, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#00e5ff';
          ctx.fillRect(p.x - 4, p.y - 18 + hover, 8, 5);
          ctx.fillStyle = '#e8f9ff';
          ctx.font = '800 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('O₂', p.x, p.y + 3 + hover);
        }

        ctx.fillStyle = exhausted ? '#8aa1bd' : '#8ef5ff';
        ctx.font = '700 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(isStation ? 'O₂ REFILL' : `+${p.amount}% O₂`, p.x, p.y - (isStation ? 24 : 26));
        ctx.restore();
      }
    }

    _drawPowerDarknessMask(ctx, level, player, repairSystem, time) {
      const W = level.world.width;
      const H = level.world.height;
      const pulse = this.reducedMotion ? 1 : 0.94 + 0.06 * Math.sin(time * 6);
      const radius = 195 * pulse;

      ctx.save();
      const grad = ctx.createRadialGradient(player.x, player.y, 44, player.x, player.y, radius);
      grad.addColorStop(0, 'rgba(3, 8, 18, 0)');
      grad.addColorStop(0.55, 'rgba(3, 8, 18, 0.35)');
      grad.addColorStop(1, 'rgba(3, 8, 18, 0.76)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 100, W, H - 148);

      const leaks = repairSystem.getActiveLeaks();
      for (let i = 0; i < leaks.length; i += 1) {
        const l = leaks[i];
        const lGrad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 52);
        lGrad.addColorStop(0, 'rgba(255, 140, 36, 0.22)');
        lGrad.addColorStop(1, 'rgba(255, 140, 36, 0)');
        ctx.fillStyle = lGrad;
        ctx.fillRect(l.x - 52, l.y - 52, 104, 104);
      }
      ctx.restore();
    }

    _drawRescueCinematic(ctx, level, progress, time) {
      const W = level.world.width;
      const H = level.world.height;
      ctx.save();
      const fade = Math.min(1, progress * 3);
      ctx.fillStyle = `rgba(3, 9, 22, ${0.86 * fade})`;
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < this.stars.length; i += 1) {
        const s = this.stars[i];
        const sx = ((s.x - time * (80 + progress * 420)) % W + W) % W;
        const sy = (s.y * 8.2) % H;
        ctx.fillStyle = `rgba(210, 240, 255, ${s.alpha})`;
        ctx.fillRect(sx, sy, 6 + progress * 24, 1.8);
      }

      const shipX = 280 - progress * 80;
      const shuttleX = 360 + progress * 560;
      const shuttleY = H / 2 - 18 - Math.sin(progress * Math.PI) * 38;

      ctx.fillStyle = '#1b3150';
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(shipX - 110, H / 2 - 48, 220, 96, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#22e58a';
      ctx.shadowColor = '#22e58a';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(shuttleX - 42, shuttleY, 26 + Math.random() * 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#e8f6ff';
      ctx.strokeStyle = '#22e58a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(shuttleX + 46, shuttleY);
      ctx.lineTo(shuttleX - 24, shuttleY - 20);
      ctx.lineTo(shuttleX - 34, shuttleY);
      ctx.lineTo(shuttleX - 24, shuttleY + 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#22e58a';
      ctx.font = '800 22px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ESCAPE SHUTTLE LAUNCHED · SPACESHIP SAVED!', W / 2, H - 72);
      ctx.fillStyle = '#9fe7ff';
      ctx.font = '700 13px monospace';
      ctx.fillText('ALL 20 PHASES COMPLETED — PREPARING FINAL VICTORY TELEMETRY...', W / 2, H - 44);
      ctx.restore();
    }

    _drawEmergencySwitch(ctx, pipeRect, state, _verifying, time) {
      if (!pipeRect) return;
      ctx.save();
      const cx = pipeRect.x + pipeRect.w / 2;
      const cy = pipeRect.y + pipeRect.h / 2;
      const color =
        state === 'activated'
          ? '#22e58a'
          : state === 'verifying' || state === 'ready'
            ? '#00e5ff'
            : '#6c819c';

      ctx.fillStyle = '#091528';
      ctx.fillRect(pipeRect.x + 8, pipeRect.y + 8, pipeRect.w - 16, pipeRect.h - 16);

      // Glowing switch button / lever
      const glow = this.reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(time * 5);
      ctx.fillStyle = color;
      if (state !== 'locked') {
        ctx.shadowColor = color;
        ctx.shadowBlur = 12 * glow;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#071224';
      ctx.font = '800 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state === 'locked' ? '🔒' : state === 'activated' ? 'OK' : 'ON', cx, cy + 0.5);
      ctx.restore();
    }

    _drawContextualPrompts(ctx, state) {
      const { level, player, nearToolStation, nearbyLeak, nearExitDoor, nearPickup, repairSystem } = state;

      if (repairSystem.bannerText) {
        const isSuccess =
          repairSystem.bannerText.includes('PATCHED') ||
          repairSystem.bannerText.includes('REPAIRED') ||
          repairSystem.bannerText.includes('RESTORED') ||
          repairSystem.bannerText.includes('STABILIZED') ||
          repairSystem.bannerText.includes('UNLOCKED') ||
          repairSystem.bannerText.includes('ONLINE') ||
          repairSystem.bannerText.includes('DISABLED') ||
          repairSystem.bannerText.includes('CALIBRATED') ||
          repairSystem.bannerText.includes('OXYGEN') ||
          repairSystem.bannerText.includes('LAUNCHED') ||
          repairSystem.bannerText.includes('COLLECTED');
        this._drawTopBanner(
          ctx,
          repairSystem.bannerText,
          isSuccess ? '#22e58a' : '#ff8c24',
          isSuccess ? 'rgba(8, 34, 24, 0.92)' : 'rgba(38, 22, 8, 0.92)'
        );
      } else if (nearbyLeak && nearbyLeak.state === 'active') {
        const isLocked = repairSystem.isObjectiveLocked(nearbyLeak);
        const msg = isLocked
          ? 'LOCKED — COMPLETE PREREQUISITE REPAIRS FIRST'
          : level.phaseNumber >= 2
            ? `${level.detectMessage} (${nearbyLeak.label})`
            : level.detectMessage;
        this._drawTopBanner(
          ctx,
          msg,
          isLocked ? '#6f87a6' : '#ff8c24',
          isLocked ? 'rgba(14, 24, 42, 0.92)' : 'rgba(34, 18, 8, 0.92)'
        );
      }

      if (nearToolStation && !player.hasRepairTool) {
        this._drawFloatingPill(
          ctx,
          nearToolStation.x,
          nearToolStation.y - 46,
          'Press [E] or Interact to Collect Tool',
          '#00e5ff'
        );
      }

      if (nearPickup && !nearPickup.collected && !(nearPickup.kind === 'refill_station' && (nearPickup.usesRemaining ?? 1) <= 0)) {
        this._drawFloatingPill(
          ctx,
          nearPickup.x,
          nearPickup.y - 42,
          nearPickup.kind === 'refill_station'
            ? `Press [E] / [SPACE] to Refill O₂ (+${nearPickup.amount}%)`
            : `Press [E] / Walk to Collect O₂ (+${nearPickup.amount}%)`,
          '#00e5ff'
        );
      }

      if (nearExitDoor && !nearbyLeak) {
        const unlocked = repairSystem.allRepaired();
        const reqTotal = repairSystem.getTotalCount();
        this._drawFloatingPill(
          ctx,
          nearExitDoor.x - 42,
          nearExitDoor.y - 52,
          unlocked
            ? 'Exit Open — Move to Airlock to Complete!'
            : reqTotal > 2
              ? `Exit Locked — Complete All ${repairSystem.getMissionProgress().total} Missions!`
              : 'Exit Locked — Seal Both Leaks First!',
          unlocked ? '#22e58a' : '#ff8c24'
        );
      }

      if (nearbyLeak) {
        const pillY =
          nearbyLeak.orientation === 'bottom'
            ? nearbyLeak.y - 72
            : nearbyLeak.orientation === 'top'
              ? nearbyLeak.y + 68
              : nearbyLeak.orientation === 'center'
                ? nearbyLeak.y + 58
                : nearbyLeak.y + 72;
        const pillX = nearbyLeak.orientation === 'right' ? nearbyLeak.x - 105 : nearbyLeak.x;

        if (nearbyLeak.state === 'active') {
          let text = 'Collect Repair Tool [E] first!';
          let color = '#ff8c24';
          if (repairSystem.isObjectiveLocked(nearbyLeak)) {
            text = 'Locked — Restore Prerequisite Systems First';
            color = '#9db4d1';
          } else if (nearbyLeak.repairKind === 'rescue_console') {
            text = 'Press [E] / [SPACE] to Open Final Rescue Console';
            color = '#22e58a';
          } else if (nearbyLeak.repairKind === 'emergency_switch') {
            text = 'Press [SPACE] / [E] to Activate Emergency Switch';
            color = '#00e5ff';
          } else if (nearbyLeak.repairKind === 'pressure_valve') {
            text = 'Press [SPACE] / [E] to Turn Pressure Valve';
            color = '#00e5ff';
          } else if (nearbyLeak.repairKind === 'electrical_panel') {
            text = 'Press [E] / [SPACE] to Open Wire Puzzle';
            color = '#00e5ff';
          } else if (nearbyLeak.repairKind === 'cooling_unit') {
            text = 'Press [E] / [SPACE] to Adjust Cooling System';
            color = '#00e5ff';
          } else if (nearbyLeak.repairKind === 'access_code') {
            text = 'Press [E] / [SPACE] to Enter Security Code';
            color = '#00e5ff';
          } else if (nearbyLeak.repairKind === 'life_support_console') {
            text = 'Press [E] / [SPACE] to Calibrate Life Support';
            color = '#00e5ff';
          } else if (nearbyLeak.repairKind === 'navigation_panel') {
            text = 'Press [E] / [SPACE] to Calibrate Navigation';
            color = '#00e5ff';
          } else if (player.hasRepairTool) {
            text =
              level.leaks.length > 1
                ? `Press [SPACE] / [E] to Repair ${nearbyLeak.label}`
                : 'Press [SPACE] / [E] to Repair Leak';
            color = '#00e5ff';
          }
          this._drawFloatingPill(ctx, pillX, pillY, text, color);
        } else if (nearbyLeak.state === 'repaired' && !(nearbyLeak.toastTimer > 0)) {
          const doneLabel =
            nearbyLeak.repairKind === 'pressure_valve'
              ? 'PRESSURE NORMAL · RESTORED'
              : nearbyLeak.repairKind === 'electrical_panel'
                ? 'ELECTRICAL GRID · ONLINE'
                : nearbyLeak.repairKind === 'cooling_unit'
                  ? 'TEMPERATURE · STABILIZED'
                  : nearbyLeak.repairKind === 'access_code'
                    ? 'LOCKDOWN · CLEARED'
                    : nearbyLeak.repairKind === 'life_support_console'
                      ? 'LIFE SUPPORT · ONLINE'
                      : nearbyLeak.repairKind === 'navigation_panel'
                        ? 'NAVIGATION · ONLINE'
                        : nearbyLeak.repairKind === 'emergency_switch' || nearbyLeak.repairKind === 'rescue_console'
                          ? 'SYSTEMS VERIFIED · STABILIZED'
                          : 'SEALED · HULL SECURE';
          this._drawFloatingPill(ctx, pillX, pillY, doneLabel, '#22e58a');
        }
      }
    }

    _drawTopBanner(ctx, text, borderColor, bgColor) {
      const worldW = this.worldWidth || 960;
      ctx.save();
      ctx.font = '800 13px monospace';
      const padX = 20;
      const w = Math.max(320, ctx.measureText(text).width + padX * 2);
      const x = (worldW - w) / 2;
      const y = 112;

      ctx.fillStyle = bgColor;
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, w, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, worldW / 2, y + 16);
      ctx.restore();
    }

    _drawFloatingPill(ctx, x, y, text, accentColor) {
      const worldW = this.worldWidth || 960;
      ctx.save();
      ctx.font = '700 11px monospace';
      const w = ctx.measureText(text).width + 20;
      const clampedX = Math.max(60 + w / 2, Math.min(worldW - 60 - w / 2, x));

      ctx.fillStyle = 'rgba(5, 12, 24, 0.92)';
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(clampedX - w / 2, y - 13, w, 26, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, clampedX, y);
      ctx.restore();
    }
  }

  SpaceLeak.SpaceshipRenderer = SpaceshipRenderer;
})(window);
