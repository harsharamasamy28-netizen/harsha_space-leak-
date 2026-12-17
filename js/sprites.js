(function initSpriteModule(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  const FRAME_SIZE = 64;
  const COLS = 4;
  const ROWS = 5; // 0: down, 1: up, 2: left, 3: right, 4: repair
  const DIR_ROW = {
    down: 0,
    up: 1,
    left: 2,
    right: 3,
    repair: 4,
  };

  /**
   * Procedural offscreen sprite sheet for the astronaut character.
   * Allows crisp sprite-sheet frame slicing via drawImage without external PNG failure risk.
   */
  class AstronautSpriteSheet {
    constructor() {
      this.canvas = document.createElement('canvas');
      this.canvas.width = FRAME_SIZE * COLS;
      this.canvas.height = FRAME_SIZE * ROWS;
      this.ctx = this.canvas.getContext('2d');
      this._buildSheet();
    }

    _buildSheet() {
      const directions = ['down', 'up', 'left', 'right', 'repair'];
      directions.forEach((dir, row) => {
        for (let col = 0; col < COLS; col += 1) {
          this._drawFrame(col * FRAME_SIZE, row * FRAME_SIZE, dir, col);
        }
      });
    }

    _drawFrame(ox, oy, dir, frame) {
      const ctx = this.ctx;
      const cx = ox + FRAME_SIZE / 2;
      const cy = oy + FRAME_SIZE / 2;
      const stride = [0, -3.5, 0, 3.5][frame];
      const bob = frame % 2 === 1 ? -1.5 : 0;

      ctx.save();
      ctx.translate(cx, cy);

      // Floor contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 21, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      const isSide = dir === 'left' || dir === 'right' || dir === 'repair';
      const facing = dir === 'left' ? -1 : 1;
      const bobY = bob;

      // Life-support backpack (behind torso for side/front, center for up)
      if (dir === 'up') {
        this._roundRect(ctx, -11, -6 + bobY, 22, 18, 4, '#243a59', '#5a789e');
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-5, -1 + bobY, 10, 3);
      } else if (isSide) {
        ctx.save();
        ctx.scale(facing, 1);
        this._roundRect(ctx, -14, -7 + bobY, 9, 17, 3, '#2b4469', '#5a789e');
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-12, -3 + bobY, 4, 5);
        ctx.restore();
      }

      // Boots / legs with animated stride
      const leftLegY = dir === 'up' || dir === 'down' ? stride * 0.7 : 0;
      const rightLegY = dir === 'up' || dir === 'down' ? -stride * 0.7 : 0;
      const leftLegX = isSide ? stride : -5;
      const rightLegX = isSide ? -stride : 5;

      if (isSide) {
        ctx.save();
        ctx.scale(facing, 1);
        this._drawBoot(ctx, leftLegX - 2, 13 + bobY * 0.4);
        this._drawBoot(ctx, rightLegX + 1, 13 + bobY * 0.4);
        ctx.restore();
      } else {
        this._drawBoot(ctx, leftLegX, 13 + leftLegY);
        this._drawBoot(ctx, rightLegX, 13 + rightLegY);
      }

      // Torso suit
      this._roundRect(ctx, -10, -7 + bobY, 20, 19, 6, '#e2eefb', '#7b95b5');

      // Suit dark-blue harness & cyan chest core
      ctx.fillStyle = '#1b3559';
      ctx.fillRect(-9, 1 + bobY, 18, 4);
      if (dir !== 'up') {
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-3, -3 + bobY, 6, 4);
      }

      // Arms
      if (dir === 'repair') {
        // Extended welding arm
        this._roundRect(ctx, 7, -4 + bobY, 13, 5, 2.5, '#d6e5f5', '#6883a6');
        this._roundRect(ctx, -13, -3 + bobY, 5, 11, 2.5, '#d6e5f5', '#6883a6');
      } else if (isSide) {
        ctx.save();
        ctx.scale(facing, 1);
        const armSwing = -stride * 0.6;
        this._roundRect(ctx, -2 + armSwing, -4 + bobY, 6, 12, 3, '#d6e5f5', '#6883a6');
        ctx.restore();
      } else {
        const lArm = stride * 0.5;
        const rArm = -stride * 0.5;
        this._roundRect(ctx, -14, -4 + bobY + lArm, 5, 12, 2.5, '#d6e5f5', '#6883a6');
        this._roundRect(ctx, 9, -4 + bobY + rArm, 5, 12, 2.5, '#d6e5f5', '#6883a6');
      }

      // Helmet
      ctx.fillStyle = '#eef6ff';
      ctx.strokeStyle = '#7b95b5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -14 + bobY, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Reflective visor
      if (dir === 'down') {
        this._drawVisor(ctx, -7.5, -18.5 + bobY, 15, 9.5, 4);
      } else if (isSide) {
        ctx.save();
        ctx.scale(facing, 1);
        this._drawVisor(ctx, 0.5, -18.5 + bobY, 10.5, 9.5, 4);
        ctx.restore();
      } else {
        // Helmet rear panel when facing up
        ctx.fillStyle = '#2b4469';
        ctx.fillRect(-5, -17 + bobY, 10, 4);
      }

      ctx.restore();
    }

    _drawBoot(ctx, x, y) {
      this._roundRect(ctx, x - 4.2, y - 3, 8.4, 7.5, 2.5, '#3b5170', '#8fa8c7');
      ctx.fillStyle = '#ff8c24';
      ctx.fillRect(x - 3, y + 1.5, 6, 1.8);
    }

    _drawVisor(ctx, x, y, w, h, r) {
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#00e5ff');
      grad.addColorStop(0.55, '#0b5c80');
      grad.addColorStop(1, '#08253d');
      this._roundRect(ctx, x, y, w, h, r, grad, '#6beeff');

      // Visor highlight glare
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.3, y + h * 0.3, Math.max(1.5, w * 0.16), 1.4, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    _roundRect(ctx, x, y, w, h, r, fill, stroke) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }

    /**
     * Draw an astronaut frame onto the main canvas plus optional held repair tool.
     */
    draw(ctx, x, y, direction, frameIndex, options = {}) {
      const row = options.isRepairing ? DIR_ROW.repair : (DIR_ROW[direction] ?? 0);
      const col = Math.abs(Math.floor(frameIndex)) % COLS;
      const size = options.scaleSize || 58;

      ctx.save();
      ctx.drawImage(
        this.canvas,
        col * FRAME_SIZE,
        row * FRAME_SIZE,
        FRAME_SIZE,
        FRAME_SIZE,
        x - size / 2,
        y - size / 2 - 4,
        size,
        size
      );

      // Draw held Plasma Hull Welder when collected
      if (options.hasRepairTool) {
        const dirOffset = direction === 'left' ? -15 : 15;
        const toolX = options.isRepairing ? x + 21 : x + (direction === 'up' ? 12 : dirOffset);
        const toolY = options.isRepairing ? y - 6 : y + 1;

        ctx.save();
        ctx.translate(toolX, toolY);
        if (direction === 'left' && !options.isRepairing) ctx.scale(-1, 1);

        ctx.fillStyle = '#ff8c24';
        ctx.strokeStyle = '#ffd59a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-4, -3, 12, 6, 2);
        ctx.fill();
        ctx.stroke();

        // Glowing nozzle tip
        ctx.fillStyle = options.isRepairing ? '#ffffff' : '#00e5ff';
        ctx.beginPath();
        ctx.arc(9, 0, options.isRepairing ? 3.2 : 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  SpaceLeak.AstronautSpriteSheet = AstronautSpriteSheet;
})(window);
