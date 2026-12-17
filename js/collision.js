(function initCollisionModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Reusable 2D collision helpers for static bulkheads, consoles, and future moving obstacles.
   */
  const Collision = {
    distance(ax, ay, bx, by) {
      return Math.hypot(bx - ax, by - ay);
    },

    isWithinRange(entity, target, radius) {
      return this.distance(entity.x, entity.y, target.x, target.y) <= radius;
    },

    /** Resolve overlap between a circular actor and an axis-aligned rectangle. */
    resolveCircleRect(circle, rect) {
      const nearestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w));
      const nearestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h));
      const dx = circle.x - nearestX;
      const dy = circle.y - nearestY;
      const distSq = dx * dx + dy * dy;

      if (distSq >= circle.radius * circle.radius) {
        return;
      }

      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = circle.radius - dist;
        circle.x += (dx / dist) * overlap;
        circle.y += (dy / dist) * overlap;
        return;
      }

      // Circle center is inside the rectangle: push out along shallowest axis
      const leftPen = circle.x - rect.x;
      const rightPen = rect.x + rect.w - circle.x;
      const topPen = circle.y - rect.y;
      const bottomPen = rect.y + rect.h - circle.y;
      const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

      if (minPen === leftPen) {
        circle.x = rect.x - circle.radius;
      } else if (minPen === rightPen) {
        circle.x = rect.x + rect.w + circle.radius;
      } else if (minPen === topPen) {
        circle.y = rect.y - circle.radius;
      } else {
        circle.y = rect.y + rect.h + circle.radius;
      }
    },

    /** Clamp entity inside the playable cabin bounds. */
    clampToBounds(circle, bounds) {
      const minX = bounds.x + circle.radius;
      const maxX = bounds.x + bounds.w - circle.radius;
      const minY = bounds.y + circle.radius;
      const maxY = bounds.y + bounds.h - circle.radius;
      circle.x = Math.max(minX, Math.min(maxX, circle.x));
      circle.y = Math.max(minY, Math.min(maxY, circle.y));
    },

    /**
     * Resolve actor against all solid colliders (walls + equipment + moving obstacles)
     * across two passes so corner sliding stays smooth and reliable.
     */
    resolveEntityCollisions(circle, colliders, bounds) {
      for (let pass = 0; pass < 2; pass += 1) {
        for (let i = 0; i < colliders.length; i += 1) {
          this.resolveCircleRect(circle, colliders[i]);
        }
        if (bounds) {
          this.clampToBounds(circle, bounds);
        }
      }
    },
  };

  SpaceLeak.Collision = Collision;
})(window);
