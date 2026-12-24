import { ZOMBIE_TYPES, COLORS } from '../config.js';
import { clamp } from '../utils/math.js';

let _nextZombieUid = 1;

export class Zombie {
  constructor(scene) {
    this.scene = scene;
    this.uid = _nextZombieUid++;

    this.active = false;
    this.isSummon = false;
    this.isMiniBoss = false;
    this.miniBossKind = null;
    this.typeId = 'walker';
    this.x = -999;
    this.y = -999;
    this.vx = 0;
    this.vy = 0;
    this.knockVx = 0;
    this.knockVy = 0;
    this.angle = 0;

    this.radius = 20;
    this.hp = 65;
    this.maxHp = 65;
    this.speed = 98;
    this.damage = 11;
    this.ranged = false;
    this.attackRange = 44;
    this.attackCooldownMs = 950;
    this.attackTimerMs = 0;
    this.rewardCoins = 10;
    this.scoreValue = 25;

    // AI steering / anti-stuck state
    this.stuckTimer = 0;
    this.steerAngle = 0;
    this.steerDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.jitterTimerMs = 0;
    this.lastX = this.x;
    this.lastY = this.y;

    this.hurtTimerMs = 0;
    this.attackAnimTimerMs = 0;
    this.flashTimerMs = 0;
    this.auraTime = 0;
    this.baseScale = 1.0;
    this.currentAnimKey = '';

    this.shadow = scene.add.ellipse(this.x, this.y + 6, 40, 24, 0x000000, 0.34);
    this.shadow.setDepth(14);
    this.shadow.setVisible(false);

    // Lazily created only for mini-boss spawns so regular pooled zombies stay lightweight
    this.auraGraphics = null;

    const fallbackTex = scene.textures.exists('zombie_walker_sheet') ? 'zombie_walker_sheet' : '__DEFAULT';
    this.sprite = scene.add.sprite(this.x, this.y, fallbackTex, 0);
    this.sprite.setOrigin(0.5, 0.5);
    this.sprite.setDepth(16);
    this.sprite.setVisible(false);

    // Compact overhead HP bar (shown only when damaged)
    this.hpBarWidth = 38;
    this.hpBarHeight = 5;
    this.hpBarGraphics = scene.add.graphics();
    this.hpBarGraphics.setDepth(26);
    this.hpBarGraphics.setVisible(false);
  }

  _playAnim(key) {
    if (this.currentAnimKey === key) return;
    if (!this.sprite || !this.scene.anims.exists(key)) return;
    this.currentAnimKey = key;
    this.sprite.play(key, true);
  }

  _ensureAuraGraphics() {
    if (!this.auraGraphics) {
      this.auraGraphics = this.scene.add.graphics();
      this.auraGraphics.setDepth(15);
      this.auraGraphics.setVisible(false);
    }
    return this.auraGraphics;
  }

  _drawMiniBossAura() {
    if (!this.isMiniBoss || !this.active) {
      if (this.auraGraphics) {
        this.auraGraphics.clear();
        this.auraGraphics.setVisible(false);
      }
      return;
    }
    const g = this._ensureAuraGraphics();
    const pulse = 0.5 + 0.5 * Math.sin(this.auraTime * 6.5);
    const isElite = this.miniBossKind === 'alpha_elite';
    const primaryColor = isElite ? 0xff5252 : 0xffb347;
    const outerColor = isElite ? 0xffb347 : 0xff5252;

    g.clear();
    // Outer soft halo visible even at 0.50 tactical zoom-out
    g.lineStyle(6.5, outerColor, 0.20 + pulse * 0.16);
    g.strokeCircle(this.x, this.y, this.radius + 11 + pulse * 4);
    // Inner crisp pulsing ring
    g.lineStyle(3.2, primaryColor, 0.62 + pulse * 0.30);
    g.strokeCircle(this.x, this.y, this.radius + 7 + pulse * 2.5);
    g.setVisible(true);
  }

  spawn(typeId, x, y, hpMult = 1, speedMult = 1, opts = {}) {
    const cfg = ZOMBIE_TYPES[typeId] || ZOMBIE_TYPES.walker;
    const safeOpts = opts && typeof opts === 'object' ? opts : {};
    const damageMult =
      Number.isFinite(safeOpts.damageMult) && safeOpts.damageMult > 0 ? safeOpts.damageMult : 1.0;
    const rewardMult =
      Number.isFinite(safeOpts.rewardMult) && safeOpts.rewardMult > 0 ? safeOpts.rewardMult : 1.0;
    const miniBossKind =
      safeOpts.miniBossKind === 'alpha_brute' || safeOpts.miniBossKind === 'alpha_elite'
        ? safeOpts.miniBossKind
        : null;
    const isMiniBoss = Boolean(miniBossKind);

    this.active = true;
    this.isSummon = false;
    this.isMiniBoss = isMiniBoss;
    this.miniBossKind = miniBossKind;
    this.typeId = cfg.id;
    this.x = x;
    this.y = y;
    this.lastX = x;
    this.lastY = y;
    this.vx = 0;
    this.vy = 0;
    this.knockVx = 0;
    this.knockVy = 0;

    const miniHpMult = miniBossKind === 'alpha_brute' ? 1.9 : miniBossKind === 'alpha_elite' ? 1.8 : 1.0;
    const miniDamageMult = isMiniBoss ? 1.2 : 1.0;
    const miniCoinMult = isMiniBoss ? 2.6 : 1.0;
    const miniScoreMult = isMiniBoss ? 3.0 : 1.0;

    this.radius = cfg.radius + (isMiniBoss ? 5 : 0);
    this.maxHp = Math.max(1, Math.round(cfg.hp * hpMult * miniHpMult));
    this.hp = this.maxHp;
    this.speed = cfg.speed * speedMult;
    this.damage = Math.max(1, Math.round(cfg.damage * damageMult * miniDamageMult));
    this.ranged = Boolean(cfg.ranged);
    this.attackRange = cfg.attackRange + (isMiniBoss ? 6 : 0);
    this.attackCooldownMs = cfg.attackCooldownMs;
    this.attackTimerMs = 200 + Math.random() * 250;
    this.rewardCoins = Math.max(1, Math.round(cfg.rewardCoins * rewardMult * miniCoinMult));
    this.scoreValue = Math.max(1, Math.round(cfg.scoreValue * rewardMult * miniScoreMult));

    this.stuckTimer = 0;
    this.steerAngle = 0;
    this.steerDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.jitterTimerMs = 0;

    this.hurtTimerMs = 0;
    this.attackAnimTimerMs = 0;
    this.flashTimerMs = 0;
    this.auraTime = 0;
    this.baseScale = (cfg.scale ?? 1.0) * 0.78 * (isMiniBoss ? 1.18 : 1.0);
    this.hpBarWidth = (cfg.id === 'tank' ? 50 : cfg.id === 'elite' ? 42 : 34) + (isMiniBoss ? 12 : 0);

    const sheetKey = `${cfg.texture}_sheet`;
    if (this.scene.textures.exists(sheetKey)) {
      this.sprite.setTexture(sheetKey, 0);
    }
    this.sprite.setScale(this.baseScale);
    this.sprite.setPosition(x, y);
    this.sprite.clearTint();
    this.sprite.setVisible(true);

    const shadowW = this.radius * 2.05;
    const shadowH = this.radius * 1.25;
    this.shadow.setSize(shadowW, shadowH);
    this.shadow.setPosition(x + 2, y + 6);
    this.shadow.setVisible(true);

    this._drawMiniBossAura();

    this.hpBarGraphics.clear();
    this.hpBarGraphics.setVisible(false);

    this.currentAnimKey = '';
    this._playAnim(`${this.typeId}_walk`);
    return this;
  }

  takeDamage(amt, knockX = 0, knockY = 0) {
    if (!this.active || amt <= 0) {
      return { killed: false, damage: 0 };
    }

    const dmg = Math.max(1, Math.round(amt));
    this.hp = Math.max(0, this.hp - dmg);
    this.flashTimerMs = 95;
    this.hurtTimerMs = 135;

    // Knockback resistance varies by archetype (mini-bosses resist heavily)
    const baseResist =
      this.typeId === 'tank' ? 0.25 :
      this.typeId === 'elite' ? 0.52 :
      this.typeId === 'runner' ? 1.12 : 1.0;
    const knockResist = this.isMiniBoss ? baseResist * 0.45 : baseResist;

    this.knockVx = clamp(this.knockVx + knockX * knockResist, -380, 380);
    this.knockVy = clamp(this.knockVy + knockY * knockResist, -380, 380);

    if (this.hp <= 0) {
      this.deactivate();
      return { killed: true, damage: dmg };
    }

    this._playAnim(`${this.typeId}_hurt`);
    this._drawHpBar();
    return { killed: false, damage: dmg };
  }

  triggerAttackAnim() {
    if (!this.active) return;
    this.attackAnimTimerMs = 260;
    this._playAnim(`${this.typeId}_attack`);
  }

  update(dtSec, _timeMs = 0) {
    if (!this.active) return;
    const dt = clamp(dtSec || 0, 0, 0.1);
    const dtMs = dt * 1000;

    if (this.attackTimerMs > 0) this.attackTimerMs = Math.max(0, this.attackTimerMs - dtMs);
    if (this.hurtTimerMs > 0) this.hurtTimerMs = Math.max(0, this.hurtTimerMs - dtMs);
    if (this.attackAnimTimerMs > 0) this.attackAnimTimerMs = Math.max(0, this.attackAnimTimerMs - dtMs);
    if (this.flashTimerMs > 0) this.flashTimerMs = Math.max(0, this.flashTimerMs - dtMs);
    if (this.jitterTimerMs > 0) this.jitterTimerMs = Math.max(0, this.jitterTimerMs - dtMs);

    // Apply & decay knockback impulse
    if (Math.abs(this.knockVx) > 1 || Math.abs(this.knockVy) > 1) {
      this.x += this.knockVx * dt;
      this.y += this.knockVy * dt;
      const decay = Math.exp(-10 * dt);
      this.knockVx *= decay;
      this.knockVy *= decay;
    } else {
      this.knockVx = 0;
      this.knockVy = 0;
    }

    this.sprite.setPosition(this.x, this.y);
    this.sprite.setRotation(this.angle);
    this.shadow.setPosition(this.x + 2, this.y + 6);

    if (this.isMiniBoss) {
      this.auraTime += dt;
      this._drawMiniBossAura();
    }

    // Animations
    if (this.hurtTimerMs > 0) {
      this._playAnim(`${this.typeId}_hurt`);
    } else if (this.attackAnimTimerMs > 0) {
      this._playAnim(`${this.typeId}_attack`);
    } else {
      this._playAnim(`${this.typeId}_walk`);
    }

    // Brief hit flash
    if (this.flashTimerMs > 0) {
      this.sprite.setTintFill(0xffffff);
    } else {
      this.sprite.clearTint();
    }

    // Update HP bar only if damaged
    if (this.hp < this.maxHp) {
      this._drawHpBar();
    } else if (this.hpBarGraphics.visible) {
      this.hpBarGraphics.setVisible(false);
    }
  }

  _drawHpBar() {
    if (!this.active || this.hp >= this.maxHp || this.hp <= 0) {
      this.hpBarGraphics.setVisible(false);
      return;
    }
    const ratio = clamp(this.hp / this.maxHp, 0, 1);
    const w = this.hpBarWidth;
    const h = this.hpBarHeight;
    const bx = this.x - w / 2;
    const by = this.y - this.radius - 14;

    this.hpBarGraphics.clear();
    this.hpBarGraphics.fillStyle(0x0a0c10, 0.85);
    this.hpBarGraphics.fillRect(bx - 1, by - 1, w + 2, h + 2);

    const fillColor =
      this.isMiniBoss ? (ratio > 0.45 ? COLORS.amber : COLORS.danger) :
      this.typeId === 'toxic' ? COLORS.toxic :
      ratio > 0.5 ? COLORS.danger :
      ratio > 0.25 ? COLORS.amber : 0xff2b2b;

    this.hpBarGraphics.fillStyle(fillColor, 0.95);
    this.hpBarGraphics.fillRect(bx, by, w * ratio, h);
    this.hpBarGraphics.setVisible(true);
  }

  deactivate() {
    this.active = false;
    this.isSummon = false;
    this.isMiniBoss = false;
    this.miniBossKind = null;
    this.knockVx = 0;
    this.knockVy = 0;
    this.sprite.setVisible(false);
    this.sprite.clearTint();
    this.shadow.setVisible(false);
    if (this.auraGraphics) {
      this.auraGraphics.clear();
      this.auraGraphics.setVisible(false);
    }
    this.hpBarGraphics.clear();
    this.hpBarGraphics.setVisible(false);
  }

  destroy() {
    this.sprite?.destroy();
    this.shadow?.destroy();
    this.auraGraphics?.destroy();
    this.hpBarGraphics?.destroy();
  }
}
