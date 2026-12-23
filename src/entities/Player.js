import { WORLD, ZOMBIE_TYPES, BOSS_TYPES, PICKUPS } from '../config.js';
import { clamp } from '../utils/math.js';
import { resolveCircleObstacles, clampToWorld } from '../systems/CollisionSystem.js';
import { createCosmeticLayers, getAppearanceRenderSpec } from '../systems/SurvivorAppearanceSystem.js';

/**
 * Safely registers all player, zombie, and boss sprite sheet animations once per scene.
 * Sheet layouts:
 * - player_sheet: 8 frames of 96x96 (0 idle, 1-2 walk, 3 shoot, 4-5 reload, 6 hurt, 7 death)
 * - zombie_*_sheet: 6 frames of 96x96 (0-1 walk, 2-3 attack, 4 hurt, 5 death)
 * - boss_*_sheet: 6 frames of 144x144 (0-1 walk, 2-3 attack, 4 hurt, 5 death)
 */
export function registerEntityAnimations(scene) {
  if (!scene || !scene.anims || !scene.textures) return;

  const addAnim = (key, textureKey, frames, frameRate, repeat = 0) => {
    if (scene.anims.exists(key)) return;
    if (!scene.textures.exists(textureKey)) return;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(textureKey, frames),
      frameRate,
      repeat
    });
  };

  // Player animations
  addAnim('player_idle', 'player_sheet', { start: 0, end: 0 }, 1, -1);
  addAnim('player_walk', 'player_sheet', { start: 1, end: 2 }, 8, -1);
  addAnim('player_shoot', 'player_sheet', { start: 3, end: 3 }, 16, 0);
  addAnim('player_reload', 'player_sheet', { start: 4, end: 5 }, 6, -1);
  addAnim('player_hurt', 'player_sheet', { start: 6, end: 6 }, 12, 0);
  addAnim('player_death', 'player_sheet', { start: 7, end: 7 }, 6, 0);

  // Zombie animations (all 5 types)
  const zombieWalkFps = {
    walker: 6,
    runner: 11,
    tank: 4.5,
    toxic: 5.5,
    elite: 8
  };
  for (const [id, cfg] of Object.entries(ZOMBIE_TYPES)) {
    const sheetKey = `${cfg.texture}_sheet`;
    addAnim(`${id}_walk`, sheetKey, { start: 0, end: 1 }, zombieWalkFps[id] || 6, -1);
    addAnim(`${id}_attack`, sheetKey, { start: 2, end: 3 }, 10, 0);
    addAnim(`${id}_hurt`, sheetKey, { start: 4, end: 4 }, 12, 0);
    addAnim(`${id}_death`, sheetKey, { start: 5, end: 5 }, 8, 0);
  }

  // Boss animations (all 3 types)
  for (const [id, cfg] of Object.entries(BOSS_TYPES)) {
    const sheetKey = `${cfg.texture}_sheet`;
    addAnim(`boss_${id}_walk`, sheetKey, { start: 0, end: 1 }, 5.5, -1);
    addAnim(`boss_${id}_attack`, sheetKey, { start: 2, end: 3 }, 8, 0);
    addAnim(`boss_${id}_hurt`, sheetKey, { start: 4, end: 4 }, 10, 0);
    addAnim(`boss_${id}_death`, sheetKey, { start: 5, end: 5 }, 6, 0);
  }
}

export class Player {
  constructor(scene, x = WORLD.width / 2, y = WORLD.height / 2, options = {}) {
    this.scene = scene;
    registerEntityAnimations(scene);

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = options.radius ?? 18;
    this.angle = options.angle ?? 0;

    this.maxHp = options.maxHealth ?? 100;
    this.hp = this.maxHp;
    this.baseSpeed = options.baseSpeed ?? 250;
    this.moveSpeedBonus = options.moveSpeedBonus ?? 0;
    this.alive = true;

    this.isReloading = false;
    this.invulnTimerMs = 0;
    this.shootAnimTimerMs = 0;
    this.hurtAnimTimerMs = 0;
    this.hitFlashTimerMs = 0;
    this.shieldFlashTimerMs = 0;

    this.buffs = {
      damage: 0,
      speed: 0,
      shield: 0
    };

    this.hasteTrail = [];
    this.hasteSpawnAccum = 0;
    this.animTime = 0;
    this.currentAnimKey = '';

    // Ground contact shadow
    this.shadow = scene.add.ellipse(x, y + 6, 40, 24, 0x000000, 0.38);
    this.shadow.setDepth(18);

    // Haste trail & damage/shield FX layers
    this.hasteGraphics = scene.add.graphics();
    this.hasteGraphics.setDepth(19);

    this.auraGraphics = scene.add.graphics();
    this.auraGraphics.setDepth(20);

    // Player sprite
    const texKey = scene.textures.exists('player_sheet') ? 'player_sheet' : '__DEFAULT';
    this.spriteScale = options.scale ?? 0.78;
    const registryCosmetics = scene.registry?.get?.('cosmeticSaveManager');
    const initialAppearance =
      options.appearance ??
      (registryCosmetics && typeof registryCosmetics.getEquippedAppearance === 'function'
        ? registryCosmetics.getEquippedAppearance()
        : null);
    this.appearanceSpec = getAppearanceRenderSpec(initialAppearance);
    this.baseTint = this.appearanceSpec.baseTint ?? 0xffffff;

    this.cosmeticLayers = createCosmeticLayers(scene, initialAppearance, 22, this.spriteScale);
    this.cosmeticBackGfx = this.cosmeticLayers.backGfx;
    this.cosmeticTopGfx = this.cosmeticLayers.topGfx;
    this.cosmeticBackGfx?.setPosition(x, y);
    this.cosmeticBackGfx?.setRotation(this.angle);
    this.cosmeticTopGfx?.setPosition(x, y);
    this.cosmeticTopGfx?.setRotation(this.angle);

    this.sprite = scene.add.sprite(x, y, texKey, 0);
    this.sprite.setOrigin(0.5, 0.5);
    this.sprite.setScale(this.spriteScale);
    this.sprite.setDepth(22);
    this._applyBaseTint();

    this.shieldGraphics = scene.add.graphics();
    this.shieldGraphics.setDepth(23);

    this._playAnim('player_idle');
  }

  _applyBaseTint() {
    if (!this.sprite) return;
    if (this.baseTint !== 0xffffff) {
      this.sprite.setTint(this.baseTint);
    } else {
      this.sprite.clearTint();
    }
  }

  setAppearance(appearance) {
    this.appearanceSpec = getAppearanceRenderSpec(appearance);
    this.baseTint = this.appearanceSpec.baseTint ?? 0xffffff;
    if (this.cosmeticLayers && typeof this.cosmeticLayers.redraw === 'function') {
      this.cosmeticLayers.redraw(this.appearanceSpec.equipped, this.spriteScale);
    }
    if (this.hitFlashTimerMs <= 0 && this.buffs.damage <= 0) {
      this._applyBaseTint();
    }
  }

  _playAnim(key) {
    if (this.currentAnimKey === key) return;
    if (!this.sprite || !this.scene.anims.exists(key)) return;
    this.currentAnimKey = key;
    this.sprite.play(key, true);
  }

  update(dtSec, moveX = 0, moveY = 0, aimAngle = this.angle, obstacles = [], opts = {}) {
    const dt = clamp(dtSec || 0, 0, 0.1);
    const dtMs = dt * 1000;
    this.animTime += dt;

    if (typeof opts.reloading === 'boolean') {
      this.isReloading = opts.reloading;
    }

    // Tick timers
    if (this.invulnTimerMs > 0) this.invulnTimerMs = Math.max(0, this.invulnTimerMs - dtMs);
    if (this.shootAnimTimerMs > 0) this.shootAnimTimerMs = Math.max(0, this.shootAnimTimerMs - dtMs);
    if (this.hurtAnimTimerMs > 0) this.hurtAnimTimerMs = Math.max(0, this.hurtAnimTimerMs - dtMs);
    if (this.hitFlashTimerMs > 0) this.hitFlashTimerMs = Math.max(0, this.hitFlashTimerMs - dtMs);
    if (this.shieldFlashTimerMs > 0) this.shieldFlashTimerMs = Math.max(0, this.shieldFlashTimerMs - dtMs);

    for (const buffKey of ['damage', 'speed', 'shield']) {
      if (this.buffs[buffKey] > 0) {
        this.buffs[buffKey] = Math.max(0, this.buffs[buffKey] - dtMs);
      }
    }

    if (!this.alive) {
      this.vx = 0;
      this.vy = 0;
      this._playAnim('player_death');
      this.hasteGraphics.clear();
      this.auraGraphics.clear();
      this.shieldGraphics.clear();
      return;
    }

    // Movement vector normalization
    let mx = moveX;
    let my = moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const speed = this.baseSpeed * this.getSpeedMultiplier();
    this.vx = mx * speed;
    this.vy = my * speed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // World bounds + obstacle resolution
    clampToWorld(this, WORLD.padding);
    if (obstacles && obstacles.length > 0) {
      resolveCircleObstacles(this, obstacles);
      clampToWorld(this, WORLD.padding);
    }

    if (typeof aimAngle === 'number' && !Number.isNaN(aimAngle)) {
      this.angle = aimAngle;
    }

    const isMoving = len > 0.08;

    // Update sprite transform
    this.sprite.setPosition(this.x, this.y);
    this.sprite.setRotation(this.angle);
    this.cosmeticBackGfx?.setPosition(this.x, this.y);
    this.cosmeticBackGfx?.setRotation(this.angle);
    this.cosmeticTopGfx?.setPosition(this.x, this.y);
    this.cosmeticTopGfx?.setRotation(this.angle);
    this.shadow.setPosition(this.x + 2, this.y + 6);

    // Priority animation state machine
    if (this.hurtAnimTimerMs > 0) {
      this._playAnim('player_hurt');
    } else if (this.shootAnimTimerMs > 0) {
      this._playAnim('player_shoot');
    } else if (this.isReloading) {
      this._playAnim('player_reload');
    } else if (isMoving) {
      this._playAnim('player_walk');
    } else {
      this._playAnim('player_idle');
    }

    // Hit / buff tint feedback
    if (this.hitFlashTimerMs > 0) {
      this.sprite.setTint(0xff6b6b);
    } else if (this.buffs.damage > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 10);
      this.sprite.setTint(pulse > 0.5 ? 0xffd8d8 : this.baseTint);
    } else {
      this._applyBaseTint();
    }

    this._renderBuffEffects(dt, isMoving);
  }

  _renderBuffEffects(dt, isMoving) {
    // Haste trail
    this.hasteGraphics.clear();
    if (this.buffs.speed > 0 && isMoving) {
      this.hasteSpawnAccum += dt;
      if (this.hasteSpawnAccum >= 0.035) {
        this.hasteSpawnAccum = 0;
        this.hasteTrail.push({ x: this.x, y: this.y, alpha: 0.42 });
        if (this.hasteTrail.length > 7) this.hasteTrail.shift();
      }
    }
    for (let i = this.hasteTrail.length - 1; i >= 0; i--) {
      const t = this.hasteTrail[i];
      t.alpha -= dt * 1.9;
      if (t.alpha <= 0.02) {
        this.hasteTrail.splice(i, 1);
        continue;
      }
      this.hasteGraphics.fillStyle(0x4dabf7, t.alpha * 0.45);
      this.hasteGraphics.fillCircle(t.x, t.y, this.radius * 0.92);
      this.hasteGraphics.lineStyle(2, 0x74c0fc, t.alpha * 0.8);
      this.hasteGraphics.strokeCircle(t.x, t.y, this.radius * 1.05);
    }

    // 2X Damage aura
    this.auraGraphics.clear();
    if (this.buffs.damage > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 9);
      const lowWarn = this.buffs.damage < 2000 ? (Math.sin(this.animTime * 22) > 0 ? 1 : 0.35) : 1;
      this.auraGraphics.lineStyle(2.5, 0xff5252, (0.42 + pulse * 0.35) * lowWarn);
      this.auraGraphics.strokeCircle(this.x, this.y, this.radius + 9 + pulse * 3);
      this.auraGraphics.fillStyle(0xff5252, (0.07 + pulse * 0.06) * lowWarn);
      this.auraGraphics.fillCircle(this.x, this.y, this.radius + 8);
    }

    // Shield ring
    this.shieldGraphics.clear();
    if (this.buffs.shield > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 6.5);
      const lowWarn = this.buffs.shield < 2200 ? (Math.sin(this.animTime * 24) > 0 ? 1 : 0.25) : 1;
      const flash = this.shieldFlashTimerMs > 0;
      const ringR = this.radius + 14 + pulse * 2.5 + (flash ? 4 : 0);
      const color = flash ? 0xffffff : 0x74c0fc;

      this.shieldGraphics.fillStyle(0x4dabf7, (flash ? 0.24 : 0.08 + pulse * 0.04) * lowWarn);
      this.shieldGraphics.fillCircle(this.x, this.y, ringR);
      this.shieldGraphics.lineStyle(flash ? 4 : 2.8, color, (flash ? 0.98 : 0.68 + pulse * 0.22) * lowWarn);
      this.shieldGraphics.strokeCircle(this.x, this.y, ringR);

      // Rotating shield arc highlights
      const startA = this.animTime * 2.6;
      this.shieldGraphics.lineStyle(3.2, 0xd0ebff, 0.85 * lowWarn);
      this.shieldGraphics.beginPath();
      this.shieldGraphics.arc(this.x, this.y, ringR + 2, startA, startA + 1.1);
      this.shieldGraphics.strokePath();
      this.shieldGraphics.beginPath();
      this.shieldGraphics.arc(this.x, this.y, ringR + 2, startA + Math.PI, startA + Math.PI + 1.1);
      this.shieldGraphics.strokePath();
    }
  }

  setReloading(flag) {
    this.isReloading = Boolean(flag);
  }

  triggerShootAnim() {
    this.shootAnimTimerMs = 110;
    if (this.alive && this.hurtAnimTimerMs <= 0) {
      this._playAnim('player_shoot');
    }
  }

  takeDamage(amt, ignoreInvuln = false) {
    if (!this.alive || amt <= 0) {
      return { applied: false, damage: 0, blocked: false, died: false };
    }

    if (this.hasShield()) {
      this.shieldFlashTimerMs = 180;
      this.invulnTimerMs = Math.max(this.invulnTimerMs, 160);
      return { applied: false, damage: 0, blocked: true, died: false };
    }

    if (!ignoreInvuln && this.invulnTimerMs > 0) {
      return { applied: false, damage: 0, blocked: false, died: false };
    }

    const dmg = Math.max(1, Math.round(amt));
    this.hp = Math.max(0, this.hp - dmg);
    this.invulnTimerMs = 280;
    this.hurtAnimTimerMs = 220;
    this.hitFlashTimerMs = 140;

    if (this.hp <= 0) {
      this.alive = false;
      this._playAnim('player_death');
      return { applied: true, damage: dmg, blocked: false, died: true };
    }

    this._playAnim('player_hurt');
    return { applied: true, damage: dmg, blocked: false, died: false };
  }

  heal(amt) {
    if (!this.alive || amt <= 0) return 0;
    const before = this.hp;
    this.hp = clamp(this.hp + Math.round(amt), 0, this.maxHp);
    return this.hp - before;
  }

  grantBuff(type, durationMs) {
    if (!(type in this.buffs)) return;
    const dur = durationMs ?? PICKUPS[type]?.durationMs ?? 8000;
    this.buffs[type] = Math.max(this.buffs[type], dur);
  }

  getBuffRemaining(type) {
    return this.buffs[type] ?? 0;
  }

  getDamageMultiplier() {
    return this.buffs.damage > 0 ? 2.0 : 1.0;
  }

  getSpeedMultiplier() {
    const hasteMult = this.buffs.speed > 0 ? 1.38 : 1.0;
    return (1 + this.moveSpeedBonus) * hasteMult;
  }

  hasShield() {
    return this.buffs.shield > 0;
  }

  getPosition() {
    return { x: this.x, y: this.y };
  }

  getRadius() {
    return this.radius;
  }

  muzzleWorldPos(forwardOffset = 30, sideOffset = 6) {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    // Perpendicular right vector in top-down Phaser coords
    const rx = -sin;
    const ry = cos;
    return {
      x: this.x + cos * forwardOffset + rx * sideOffset,
      y: this.y + sin * forwardOffset + ry * sideOffset
    };
  }

  reset(x, y, maxHealth = this.maxHp) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.maxHp = maxHealth;
    this.hp = maxHealth;
    this.alive = true;
    this.isReloading = false;
    this.invulnTimerMs = 0;
    this.shootAnimTimerMs = 0;
    this.hurtAnimTimerMs = 0;
    this.hitFlashTimerMs = 0;
    this.shieldFlashTimerMs = 0;
    this.buffs.damage = 0;
    this.buffs.speed = 0;
    this.buffs.shield = 0;
    this.hasteTrail.length = 0;
    this._applyBaseTint();
    this.sprite.setPosition(x, y);
    this.cosmeticBackGfx?.setPosition(x, y);
    this.cosmeticBackGfx?.setRotation(this.angle);
    this.cosmeticTopGfx?.setPosition(x, y);
    this.cosmeticTopGfx?.setRotation(this.angle);
    this.shadow.setPosition(x + 2, y + 6);
    this._playAnim('player_idle');
    this.setVisible(true);
  }

  setVisible(visible) {
    this.sprite.setVisible(visible);
    this.cosmeticBackGfx?.setVisible(visible);
    this.cosmeticTopGfx?.setVisible(visible);
    this.shadow.setVisible(visible);
    this.hasteGraphics.setVisible(visible);
    this.auraGraphics.setVisible(visible);
    this.shieldGraphics.setVisible(visible);
  }

  destroy() {
    this.sprite?.destroy();
    this.cosmeticBackGfx?.destroy();
    this.cosmeticTopGfx?.destroy();
    this.shadow?.destroy();
    this.hasteGraphics?.destroy();
    this.auraGraphics?.destroy();
    this.shieldGraphics?.destroy();
  }
}
