(function initParticlesModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  const MAX_PARTICLES = 220;

  /**
   * Lightweight canvas particle manager for independent oxygen bubble streams,
   * directional welding sparks, tool collection bursts, and completion rings.
   */
  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.bubbleTimers = new Map();
    }

    clear() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.popups.length = 0;
      this.bubbleTimers.clear();
    }

    _push(particle) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      this.particles.push(particle);
    }

    /** Emit escaping oxygen bubbles independently per active leak id. */
    emitOxygenBubbles(dt, leakId, x, y, dirX = -1, dirY = 0) {
      const key = leakId || 'default';
      const elapsed = (this.bubbleTimers.get(key) || 0) + dt;
      if (elapsed < 0.09) {
        this.bubbleTimers.set(key, elapsed);
        return;
      }
      this.bubbleTimers.set(key, 0);

      const spread = (Math.random() - 0.5) * 0.85;
      const speed = 40 + Math.random() * 52;
      const angle = Math.atan2(dirY, dirX) + spread;

      this._push({
        kind: 'bubble',
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 8,
        radius: 2.4 + Math.random() * 3.6,
        age: 0,
        life: 0.95 + Math.random() * 0.6,
        wobbleSeed: Math.random() * Math.PI * 2,
      });
    }

    /** Emit pressurized white/blue steam vapor clouds from active steam vents. */
    emitSteamPuff(dt, id, x, y, dirX = 1, dirY = 0) {
      const key = `steam-${id}`;
      const elapsed = (this.bubbleTimers.get(key) || 0) + dt;
      if (elapsed < 0.08) {
        this.bubbleTimers.set(key, elapsed);
        return;
      }
      this.bubbleTimers.set(key, 0);

      const angle = Math.atan2(dirY, dirX) + (Math.random() - 0.5) * 0.42;
      const speed = 75 + Math.random() * 65;
      this._push({
        kind: 'steam',
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 6,
        radius: 4.5 + Math.random() * 4.5,
        age: 0,
        life: 0.52 + Math.random() * 0.3,
        color: '#d9f4ff',
      });
    }

    /** Emit occasional small electrical sparks from an offline electrical panel. */
    emitElectricSpark(dt, id, x, y) {
      const key = `elec-${id}`;
      const elapsed = (this.bubbleTimers.get(key) || 0) + dt;
      if (elapsed < 0.45) {
        this.bubbleTimers.set(key, elapsed);
        return;
      }
      this.bubbleTimers.set(key, 0);
      for (let i = 0; i < 2; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
        const speed = 40 + Math.random() * 75;
        this._push({
          kind: 'spark',
          x: x + (Math.random() - 0.5) * 32,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 1.5 + Math.random() * 1.4,
          age: 0,
          life: 0.24 + Math.random() * 0.16,
          color: Math.random() > 0.4 ? '#00e5ff' : '#ffb74d',
        });
      }
    }

    /** Emit a floating score or status popup animation above an object. */
    emitScorePopup(x, y, value, color = '#22e58a') {
      if (!value) return;
      const text = typeof value === 'number' ? `+${value}` : String(value);
      this.popups.push({
        x,
        y,
        text,
        color,
        age: 0,
        life: 1.15,
      });
    }

    /** Emit glowing welding sparks spraying away from the repaired pipe surface. */
    emitSparks(x, y, dirX = -1, dirY = 0, count = 3) {
      const baseAngle = Math.atan2(dirY, dirX);
      for (let i = 0; i < count; i += 1) {
        const angle = baseAngle + (Math.random() - 0.5) * 2.0;
        const speed = 75 + Math.random() * 130;
        this._push({
          kind: 'spark',
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 14,
          radius: 1.6 + Math.random() * 1.8,
          age: 0,
          life: 0.28 + Math.random() * 0.24,
          color: Math.random() > 0.35 ? '#ffb74d' : '#fff59d',
        });
      }
    }

    /** Emit a radial burst when collecting the repair tool or sealing a hull breach. */
    emitBurst(x, y, color = '#00e5ff', count = 16) {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.25;
        const speed = 45 + Math.random() * 85;
        this._push({
          kind: 'burst',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2 + Math.random() * 2.5,
          age: 0,
          life: 0.45 + Math.random() * 0.35,
          color,
        });
      }
      this.rings.push({
        x,
        y,
        color,
        age: 0,
        life: 0.7,
        maxRadius: 68,
      });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          this.particles.splice(i, 1);
          continue;
        }
        if (p.kind === 'bubble') {
          p.x += p.vx * dt;
          p.y += p.vy * dt + Math.sin(p.age * 7 + p.wobbleSeed) * 14 * dt;
          p.vx *= 0.985;
        } else if (p.kind === 'steam') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.radius += 12 * dt;
          p.vx *= 0.96;
          p.vy *= 0.96;
        } else if (p.kind === 'spark') {
          p.vy += 210 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      }

      for (let i = this.rings.length - 1; i >= 0; i -= 1) {
        const r = this.rings[i];
        r.age += dt;
        if (r.age >= r.life) {
          this.rings.splice(i, 1);
        }
      }

      for (let i = this.popups.length - 1; i >= 0; i -= 1) {
        const pop = this.popups[i];
        pop.age += dt;
        pop.y -= 28 * dt;
        if (pop.age >= pop.life) {
          this.popups.splice(i, 1);
        }
      }
    }

    draw(ctx) {
      ctx.save();

      for (let i = 0; i < this.rings.length; i += 1) {
        const r = this.rings[i];
        const t = r.age / r.life;
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = (1 - t) * 0.75;
        ctx.lineWidth = 3 * (1 - t * 0.6);
        ctx.beginPath();
        ctx.arc(r.x, r.y, 12 + r.maxRadius * t, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        const alpha = 1 - p.age / p.life;
        ctx.globalAlpha = Math.max(0, alpha);

        if (p.kind === 'bubble') {
          ctx.fillStyle = 'rgba(130, 244, 255, 0.25)';
          ctx.strokeStyle = 'rgba(186, 251, 255, 0.85)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.beginPath();
          ctx.arc(
            p.x - p.radius * 0.3,
            p.y - p.radius * 0.3,
            Math.max(0.8, p.radius * 0.25),
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else if (p.kind === 'steam') {
          ctx.globalAlpha = Math.max(0, alpha * 0.46);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Floating score/damage animations
      ctx.font = '800 14px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < this.popups.length; i += 1) {
        const pop = this.popups[i];
        const alpha = 1 - pop.age / pop.life;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = '#071224';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color || '#22e58a';
        ctx.fillText(pop.text, pop.x, pop.y);
      }

      ctx.restore();
    }
  }

  SpaceLeak.ParticleSystem = ParticleSystem;
})(window);
