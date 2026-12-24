import { WORLD } from '../config.js';
import { clamp } from '../utils/math.js';

export class Projectile {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.isEnemy = false;

    this.x = -999;
    this.y = -999;
    this.prevX = -999;
    this.prevY = -999;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;

    this.damage = 20;
    this.radius = 4;
    this.color = 0xffd43b;
    this.tracerLen = 18;
    this.maxDist = 800;
    this.distTraveled = 0;
    this.lifeMs = 1500;
    this.ageMs = 0;
    this.pierce = 1;
    this.isCrit = false;
    this.hitSet = new Set();

    this.graphics = scene.add.graphics();
    this.graphics.setDepth(24);
    this.graphics.setVisible(false);
  }

  spawn(opts = {}) {
    this.active = true;
    this.isEnemy = Boolean(opts.isEnemy);

    this.x = opts.x ?? 0;
    this.y = opts.y ?? 0;
    this.prevX = this.x;
    this.prevY = this.y;

    if (typeof opts.vx === 'number' && typeof opts.vy === 'number') {
      this.vx = opts.vx;
      this.vy = opts.vy;
      this.angle = Math.atan2(this.vy, this.vx);
    } else {
      const angle = opts.angle ?? 0;
      const speed = opts.speed ?? (this.isEnemy ? 290 : 980);
      this.angle = angle;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
    }

    this.damage = opts.damage ?? (this.isEnemy ? 14 : 25);
    this.radius = opts.radius ?? (this.isEnemy ? 7 : 4);
    this.color = opts.color ?? (this.isEnemy ? 0x94d82d : 0xffd43b);
    this.tracerLen = opts.tracerLen ?? (this.isEnemy ? 10 : 20);
    this.maxDist = opts.maxDist ?? (this.isEnemy ? 650 : 900);
    this.distTraveled = 0;
    this.lifeMs = opts.lifeMs ?? 2400;
    this.ageMs = 0;
    this.pierce = Math.max(1, opts.pierce ?? 1);
    this.isCrit = Boolean(opts.isCrit);
    this.hitSet.clear();

    this.graphics.setVisible(true);
    this._render();
    return this;
  }

  update(dtSec) {
    if (!this.active) return;
    const dt = clamp(dtSec || 0, 0, 0.1);

    this.prevX = this.x;
    this.prevY = this.y;

    const dx = this.vx * dt;
    const dy = this.vy * dt;
    this.x += dx;
    this.y += dy;

    this.distTraveled += Math.hypot(dx, dy);
    this.ageMs += dt * 1000;

    if (
      this.distTraveled >= this.maxDist ||
      this.ageMs >= this.lifeMs ||
      this.x < -40 ||
      this.y < -40 ||
      this.x > WORLD.width + 40 ||
      this.y > WORLD.height + 40
    ) {
      this.deactivate();
      return;
    }

    this._render();
  }

  _render() {
    this.graphics.clear();

    if (this.isEnemy) {
      // Glowing toxic / boss plasma orb with soft outer halo & short tail
      const tailX = this.x - Math.cos(this.angle) * (this.radius * 1.8);
      const tailY = this.y - Math.sin(this.angle) * (this.radius * 1.8);

      this.graphics.lineStyle(this.radius * 1.25, this.color, 0.25);
      this.graphics.beginPath();
      this.graphics.moveTo(tailX, tailY);
      this.graphics.lineTo(this.x, this.y);
      this.graphics.strokePath();

      this.graphics.fillStyle(this.color, 0.3);
      this.graphics.fillCircle(this.x, this.y, this.radius * 1.65);
      this.graphics.fillStyle(this.color, 0.95);
      this.graphics.fillCircle(this.x, this.y, this.radius);
      this.graphics.fillStyle(0xffffff, 0.85);
      this.graphics.fillCircle(this.x - 1, this.y - 1, this.radius * 0.4);
      return;
    }

    // Player bullet glowing tracer line
    const dirX = Math.cos(this.angle);
    const dirY = Math.sin(this.angle);
    const len = Math.min(this.tracerLen, Math.max(8, this.distTraveled + 8));
    const tailX = this.x - dirX * len;
    const tailY = this.y - dirY * len;

    // Outer glow
    this.graphics.lineStyle(this.pierce > 1 ? 7 : 5, this.color, 0.24);
    this.graphics.beginPath();
    this.graphics.moveTo(tailX, tailY);
    this.graphics.lineTo(this.x, this.y);
    this.graphics.strokePath();

    // Core beam
    this.graphics.lineStyle(this.pierce > 1 ? 3 : 2.2, this.color, 0.96);
    this.graphics.beginPath();
    this.graphics.moveTo(tailX + dirX * (len * 0.22), tailY + dirY * (len * 0.22));
    this.graphics.lineTo(this.x, this.y);
    this.graphics.strokePath();

    // Hot white tip
    this.graphics.fillStyle(0xffffff, 0.98);
    this.graphics.fillCircle(this.x, this.y, this.pierce > 1 ? 2.6 : 1.9);
  }

  hasHit(targetId) {
    return this.hitSet.has(targetId);
  }

  /**
   * Registers a hit against a target ID (e.g. zombie.uid or 'boss_active').
   * Returns true if the projectile is spent and should deactivate.
   */
  registerHit(targetId) {
    this.hitSet.add(targetId);
    if (this.hitSet.size >= this.pierce) {
      this.deactivate();
      return true;
    }
    return false;
  }

  deactivate() {
    this.active = false;
    this.hitSet.clear();
    this.graphics.clear();
    this.graphics.setVisible(false);
  }

  destroy() {
    this.graphics?.destroy();
  }
}
