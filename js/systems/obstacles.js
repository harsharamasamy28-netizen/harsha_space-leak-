(function initObstaclesModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /** Point-to-segment minimum distance helper for laser beam and rotor blade collision. */
  function distToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq <= 0.0001) return { dist: Math.hypot(px - x1, py - y1), cx: x1, cy: y1 };
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
    const projX = x1 + t * vx;
    const projY = y1 + t * vy;
    return { dist: Math.hypot(px - projX, py - projY), cx: projX, cy: projY };
  }

  /**
   * Reusable Moving Obstacle System for Level 2+ (Phases 5 & 6+).
   * Simulates deterministic obstacle paths (Mechanical Arm, Cargo Box, Rotating Fan,
   * Rotating Laser Barrier, Moving Platform, Mechanical Crusher, and Patrolling Drone),
   * collision pushback, hit recovery frames, warning transitions, and avoidance tracking.
   */
  class ObstacleSystem {
    constructor() {
      this.obstacles = [];
      this.avoidedCount = 0;
    }

    loadObstacles(definitions = []) {
      const dummyEvents = { warningObstacle: null, droneAlert: null };
      this.obstacles = definitions.map((def) => {
        const startX = def.x ?? def.minX ?? def.baseX ?? def.cx ?? 0;
        const startY = def.y ?? def.minY ?? def.baseY ?? def.cy ?? 0;
        const obs = {
          ...def,
          time: def.phaseOffset || 0,
          x: startX,
          y: startY,
          w: def.w ?? 0,
          h: def.h ?? def.safeHeight ?? 0,
          angle: def.initialAngle || 0,
          laserState: 'safe', // 'safe' | 'warning' | 'active'
          crusherState: 'safe', // 'safe' | 'warning' | 'crushing' | 'retracting'
          hazardState: 'safe', // 'safe' | 'warning' | 'active' for steam_vent, electrical_floor, unstable_floor
          alerted: false,
          escapedDetect: false,
          inZone: false,
          dirtyPass: false,
          avoided: false,
          hitCooldown: 0,
          warningTriggered: false,
          alertTriggered: false,
          droneIdx: 0,
          beamEndX: def.cx ?? startX,
          beamEndY: def.cy ?? startY,
        };
        this._advanceObstacleState(obs, 0, null, SpaceLeak.Collision, dummyEvents);
        return obs;
      });
      this.avoidedCount = 0;
    }

    getAll() {
      return this.obstacles;
    }

    /** Return live axis-aligned colliders for physical barrier obstacles (Cargo Box, Moving Platform, Crusher Hub/Ram). */
    getSolidColliders() {
      const result = [];
      for (let i = 0; i < this.obstacles.length; i += 1) {
        const obs = this.obstacles[i];
        if (obs.solidCollider) {
          result.push({
            id: obs.id,
            x: obs.x,
            y: obs.y,
            w: obs.w,
            h: obs.h,
            kind: obs.type,
          });
        }
      }
      return result;
    }

    getAvoidedCount() {
      return this.avoidedCount;
    }

    getTotalCount() {
      return this.obstacles.length;
    }

    isAvoided(id) {
      const obs = this.obstacles.find((o) => o.id === id);
      return Boolean(obs && obs.avoided);
    }

    /**
     * Advance all moving obstacles smoothly, emit warning/alert events,
     * resolve hazard collisions against player, and track clean avoidance milestones.
     */
    update(dt, player) {
      const events = {
        hitObstacle: null,
        damageDealt: 0,
        hitX: 0,
        hitY: 0,
        newlyAvoided: [],
        warningObstacle: null,
        droneAlert: null,
      };

      const Collision = SpaceLeak.Collision;

      for (let i = 0; i < this.obstacles.length; i += 1) {
        const obs = this.obstacles[i];
        obs.time += dt;
        if (obs.hitCooldown > 0) {
          obs.hitCooldown = Math.max(0, obs.hitCooldown - dt);
        }

        this._advanceObstacleState(obs, dt, player, Collision, events);

        if (!player) continue;

        // Hazard contact detection with fair visual-matched hitboxes
        const hitInfo = this._checkCollisionAndResolve(obs, player, Collision);
        if (hitInfo.collided) {
          obs.dirtyPass = true;
          if (player.invulnTimer <= 0 && obs.hitCooldown <= 0) {
            const dmg = obs.damage ?? 12;
            player.health = Math.max(0, player.health - dmg);
            player.invulnTimer = obs.recoveryDuration ?? 1.5;
            player.stunTimer = obs.stunDuration ?? 0.3;
            obs.hitCooldown = 0.65;
            events.hitObstacle = obs;
            events.damageDealt = dmg;
            events.hitX = hitInfo.contactX;
            events.hitY = hitInfo.contactY;
          }
        }

        // Zone tracking for clean obstacle avoidance milestone
        this._trackAvoidance(obs, player, Collision, events);
      }

      return events;
    }

    _advanceObstacleState(obs, dt, player, Collision, events) {
      if (obs.type === 'mechanical_arm') {
        const span = obs.maxX - obs.minX;
        const wave = 0.5 - 0.5 * Math.cos((obs.time * Math.PI * 2) / (obs.period || 3.4));
        obs.x = obs.minX + span * wave;
        obs.y = obs.baseY;
      } else if (obs.type === 'cargo_box' || obs.type === 'moving_platform') {
        if (obs.axis === 'horizontal') {
          const span = obs.maxX - obs.minX;
          const wave = 0.5 - 0.5 * Math.cos((obs.time * Math.PI * 2) / (obs.period || 3.6));
          obs.x = obs.minX + span * wave;
          obs.y = obs.baseY;
        } else {
          const span = obs.maxY - obs.minY;
          const wave = 0.5 - 0.5 * Math.cos((obs.time * Math.PI * 2) / (obs.period || 4.0));
          obs.x = obs.baseX;
          obs.y = obs.minY + span * wave;
        }
      } else if (obs.type === 'rotating_fan' || obs.type === 'rotating_machinery') {
        obs.angle = (obs.angle + (obs.spinSpeed || 2.1) * dt) % (Math.PI * 2);
      } else if (obs.type === 'steam_vent' || obs.type === 'electrical_floor' || obs.type === 'unstable_floor') {
        const cycle = obs.cycleDuration || 4.8;
        const t = obs.time % cycle;
        const safeDur = obs.safeDuration ?? 1.9;
        const warnDur = obs.warningDuration ?? 1.05;
        const prevState = obs.hazardState;
        if (t < safeDur) {
          obs.hazardState = 'safe';
        } else if (t < safeDur + warnDur) {
          obs.hazardState = 'warning';
          if (prevState !== 'warning') {
            events.warningObstacle = obs;
          }
        } else {
          obs.hazardState = 'active';
        }
      } else if (obs.type === 'rotating_laser') {
        const cycle = obs.cycleDuration || 5.2;
        const t = obs.time % cycle;
        const safeDur = obs.safeDuration ?? 1.4;
        const warnDur = obs.warningDuration ?? 1.1;

        const prevState = obs.laserState;
        if (t < safeDur) {
          obs.laserState = 'safe';
        } else if (t < safeDur + warnDur) {
          obs.laserState = 'warning';
          if (prevState !== 'warning') {
            events.warningObstacle = obs;
          }
        } else {
          obs.laserState = 'active';
        }

        // Sweep beam angle smoothly between fixed bounds (angleMin..angleMax)
        const angleWave = 0.5 - 0.5 * Math.cos((obs.time * Math.PI * 2) / (obs.sweepPeriod || 3.6));
        obs.angle = (obs.angleMin ?? -1.1) + ((obs.angleMax ?? 1.1) - (obs.angleMin ?? -1.1)) * angleWave;
        const len = obs.beamLength || 126;
        obs.beamEndX = obs.cx + Math.cos(obs.angle) * len;
        obs.beamEndY = obs.cy + Math.sin(obs.angle) * len;
      } else if (obs.type === 'mechanical_crusher') {
        const cycle = obs.cycleDuration || 4.6;
        const t = obs.time % cycle;
        const safeDur = obs.safeDuration ?? 1.7;
        const warnDur = obs.warningDuration ?? 1.0;
        const slamDur = obs.slamDuration ?? 0.45;
        const holdDur = obs.holdDuration ?? 0.55;
        const dropSpan = (obs.downHeight || 168) - (obs.safeHeight || 52);

        const prevState = obs.crusherState;
        let curHeight = obs.safeHeight || 52;
        if (t < safeDur) {
          obs.crusherState = 'safe';
          curHeight = obs.safeHeight || 52;
        } else if (t < safeDur + warnDur) {
          obs.crusherState = 'warning';
          curHeight = obs.safeHeight || 52;
          if (prevState !== 'warning') {
            events.warningObstacle = obs;
          }
        } else if (t < safeDur + warnDur + slamDur) {
          obs.crusherState = 'crushing';
          const p = (t - safeDur - warnDur) / slamDur;
          curHeight = (obs.safeHeight || 52) + dropSpan * (p * p);
        } else if (t < safeDur + warnDur + slamDur + holdDur) {
          obs.crusherState = 'crushing';
          curHeight = obs.downHeight || 168;
        } else {
          obs.crusherState = 'retracting';
          const retractDur = Math.max(0.2, cycle - safeDur - warnDur - slamDur - holdDur);
          const p = (t - safeDur - warnDur - slamDur - holdDur) / retractDur;
          curHeight = (obs.downHeight || 168) - dropSpan * p;
        }

        obs.x = obs.baseX;
        obs.y = obs.baseY;
        obs.h = curHeight;
      } else if (obs.type === 'patrol_drone') {
        const waypoints = obs.waypoints || [];
        if (waypoints.length >= 2) {
          const target = waypoints[obs.droneIdx % waypoints.length];
          const dToPlayer = player
            ? Collision.distance(obs.x, obs.y, player.x, player.y)
            : Infinity;
          const wasAlerted = obs.alerted;
          obs.alerted = dToPlayer <= (obs.detectRadius || 126);

          if (obs.alerted && !wasAlerted) {
            events.droneAlert = obs;
          } else if (wasAlerted && !obs.alerted && dToPlayer > (obs.detectRadius || 126) + 12) {
            obs.escapedDetect = true;
          }

          const moveSpeed = obs.alerted ? (obs.alertSpeed || 138) : (obs.speed || 98);
          const dx = target.x - obs.x;
          const dy = target.y - obs.y;
          const dist = Math.hypot(dx, dy);

          if (dist <= Math.max(4, moveSpeed * dt)) {
            obs.x = target.x;
            obs.y = target.y;
            obs.droneIdx = (obs.droneIdx + 1) % waypoints.length;
          } else if (dist > 0.001) {
            obs.x += (dx / dist) * moveSpeed * dt;
            obs.y += (dy / dist) * moveSpeed * dt;
            obs.angle = Math.atan2(dy, dx);
          }
        }
      }
    }

    _trackAvoidance(obs, player, Collision, events) {
      if (obs.avoided) return;

      // Patrolling drone avoidance triggers cleanly either when escaping detection unharmed or crossing far side
      if (obs.type === 'patrol_drone') {
        const passX = obs.passX ?? 965;
        if (!obs.dirtyPass && player.invulnTimer <= 0.15) {
          if (obs.escapedDetect || player.x >= passX) {
            obs.avoided = true;
            this.avoidedCount += 1;
            events.newlyAvoided.push(obs);
          }
        } else if (
          player.invulnTimer <= 0 &&
          Collision.distance(obs.x, obs.y, player.x, player.y) > (obs.detectRadius || 126)
        ) {
          obs.dirtyPass = false;
        }
        return;
      }

      const minZoneX = obs.zoneMinX ?? 0;
      const passX = obs.passX ?? 0;
      if (player.x >= minZoneX && player.x < passX) {
        obs.inZone = true;
      } else if (player.x < minZoneX) {
        obs.inZone = false;
        obs.dirtyPass = false;
      } else if (player.x >= passX) {
        if (!obs.dirtyPass && player.invulnTimer <= 0.15) {
          obs.avoided = true;
          this.avoidedCount += 1;
          events.newlyAvoided.push(obs);
        } else if (player.invulnTimer <= 0) {
          obs.dirtyPass = false;
        }
      }
    }

    _checkCollisionAndResolve(obs, player, Collision) {
      if (obs.type === 'rotating_machinery') {
        const hubR = obs.hubRadius || 16;
        const hubDist = Collision.distance(player.x, player.y, obs.cx, obs.cy);
        if (hubDist < hubR + player.radius) {
          const ang = hubDist > 0.01 ? Math.atan2(player.y - obs.cy, player.x - obs.cx) : Math.PI;
          player.x = obs.cx + Math.cos(ang) * (hubR + player.radius + 3);
          player.y = obs.cy + Math.sin(ang) * (hubR + player.radius + 3);
          return {
            collided: true,
            contactX: obs.cx + Math.cos(ang) * hubR,
            contactY: obs.cy + Math.sin(ang) * hubR,
          };
        }

        const blades = obs.bladeCount || 2;
        const len = obs.bladeLength || 68;
        const halfW = obs.bladeHalfWidth || 7;
        for (let b = 0; b < blades; b += 1) {
          const a = obs.angle + (b * Math.PI * 2) / blades;
          const bx = obs.cx + Math.cos(a) * len;
          const by = obs.cy + Math.sin(a) * len;
          const seg = distToSegment(player.x, player.y, obs.cx, obs.cy, bx, by);
          const hitDist = player.radius + halfW;
          if (seg.dist < hitDist) {
            const dx = player.x - seg.cx;
            const dy = player.y - seg.cy;
            const d = Math.hypot(dx, dy);
            if (d > 0.01) {
              player.x += (dx / d) * (hitDist - d + 8);
              player.y += (dy / d) * (hitDist - d + 8);
            } else {
              player.x -= 16;
            }
            return { collided: true, contactX: seg.cx, contactY: seg.cy };
          }
        }
        return { collided: false, contactX: 0, contactY: 0 };
      }

      if (obs.type === 'steam_vent' || obs.type === 'electrical_floor' || obs.type === 'unstable_floor') {
        if (obs.hazardState !== 'active') {
          return { collided: false, contactX: 0, contactY: 0 };
        }
        const rect = { x: obs.x, y: obs.y, w: obs.w, h: obs.h };
        const nearestX = Math.max(rect.x, Math.min(player.x, rect.x + rect.w));
        const nearestY = Math.max(rect.y, Math.min(player.y, rect.y + rect.h));
        const dx = player.x - nearestX;
        const dy = player.y - nearestY;
        const pad = obs.type === 'steam_vent' ? -2 : -3;
        const hitRadius = Math.max(6, player.radius + pad);
        if (dx * dx + dy * dy < hitRadius * hitRadius) {
          const prevX = player.x;
          const prevY = player.y;
          Collision.resolveCircleRect(player, rect);
          const pdx = player.x - prevX;
          const pdy = player.y - prevY;
          const plen = Math.hypot(pdx, pdy);
          if (plen > 0.01) {
            player.x += (pdx / plen) * 8;
            player.y += (pdy / plen) * 8;
          }
          return { collided: true, contactX: nearestX, contactY: nearestY };
        }
        return { collided: false, contactX: 0, contactY: 0 };
      }

      if (obs.type === 'rotating_fan') {
        const hitDist = (obs.dangerRadius || 54) + player.radius - 4;
        const dist = Collision.distance(player.x, player.y, obs.cx, obs.cy);
        if (dist < hitDist) {
          const safeDist = hitDist + 6;
          const angle = dist > 0.01 ? Math.atan2(player.y - obs.cy, player.x - obs.cx) : Math.PI;
          player.x = obs.cx + Math.cos(angle) * safeDist;
          player.y = obs.cy + Math.sin(angle) * safeDist;
          return {
            collided: true,
            contactX: obs.cx + Math.cos(angle) * (obs.dangerRadius || 54),
            contactY: obs.cy + Math.sin(angle) * (obs.dangerRadius || 54),
          };
        }
        return { collided: false, contactX: 0, contactY: 0 };
      }

      if (obs.type === 'rotating_laser') {
        // Check emitter hub physical stop first
        const hubR = obs.hubRadius || 14;
        const hubDist = Collision.distance(player.x, player.y, obs.cx, obs.cy);
        if (hubDist < hubR + player.radius) {
          const ang = hubDist > 0.01 ? Math.atan2(player.y - obs.cy, player.x - obs.cx) : Math.PI;
          player.x = obs.cx + Math.cos(ang) * (hubR + player.radius + 2);
          player.y = obs.cy + Math.sin(ang) * (hubR + player.radius + 2);
        }
        if (obs.laserState !== 'active') {
          return { collided: false, contactX: 0, contactY: 0 };
        }
        const seg = distToSegment(player.x, player.y, obs.cx, obs.cy, obs.beamEndX, obs.beamEndY);
        const beamHitDist = player.radius + (obs.beamHalfWidth || 5);
        if (seg.dist < beamHitDist) {
          const dx = player.x - seg.cx;
          const dy = player.y - seg.cy;
          const d = Math.hypot(dx, dy);
          if (d > 0.01) {
            player.x += (dx / d) * (beamHitDist - d + 8);
            player.y += (dy / d) * (beamHitDist - d + 8);
          } else {
            player.x -= 18;
          }
          return { collided: true, contactX: seg.cx, contactY: seg.cy };
        }
        return { collided: false, contactX: 0, contactY: 0 };
      }

      if (obs.type === 'patrol_drone') {
        const hitDist = (obs.radius || 20) + player.radius - 2;
        const dist = Collision.distance(player.x, player.y, obs.x, obs.y);
        if (dist < hitDist) {
          const angle = dist > 0.01 ? Math.atan2(player.y - obs.y, player.x - obs.x) : Math.PI;
          player.x = obs.x + Math.cos(angle) * (hitDist + 8);
          player.y = obs.y + Math.sin(angle) * (hitDist + 8);
          return { collided: true, contactX: obs.x, contactY: obs.y };
        }
        return { collided: false, contactX: 0, contactY: 0 };
      }

      // Rect-based moving hazards: mechanical_arm, cargo_box, moving_platform, mechanical_crusher
      const rect = { x: obs.x, y: obs.y, w: obs.w, h: obs.h };
      const nearestX = Math.max(rect.x, Math.min(player.x, rect.x + rect.w));
      const nearestY = Math.max(rect.y, Math.min(player.y, rect.y + rect.h));
      const dx = player.x - nearestX;
      const dy = player.y - nearestY;
      const pad = obs.type === 'cargo_box' || obs.type === 'moving_platform' ? 2 : 0;
      const hitRadius = player.radius + pad;

      if (dx * dx + dy * dy < hitRadius * hitRadius) {
        // Resolve overlap cleanly and apply gentle pushback away from hazard
        if (obs.type === 'mechanical_crusher') {
          const pushLeft = player.x < rect.x + rect.w / 2;
          player.x = pushLeft
            ? rect.x - player.radius - 6
            : rect.x + rect.w + player.radius + 6;
          if (obs.crusherState === 'safe') {
            return { collided: false, contactX: 0, contactY: 0 };
          }
          return { collided: true, contactX: nearestX, contactY: nearestY };
        }

        const prevX = player.x;
        const prevY = player.y;
        Collision.resolveCircleRect(player, rect);
        const pushDx = player.x - prevX;
        const pushDy = player.y - prevY;
        const pushLen = Math.hypot(pushDx, pushDy);
        if (pushLen > 0.01) {
          player.x += (pushDx / pushLen) * 6;
          player.y += (pushDy / pushLen) * 6;
        }
        return { collided: true, contactX: nearestX, contactY: nearestY };
      }

      return { collided: false, contactX: 0, contactY: 0 };
    }
  }

  SpaceLeak.ObstacleSystem = ObstacleSystem;
})(window);
