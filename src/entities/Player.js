import { WORLD, ZOMBIE_TYPES, BOSS_TYPES, PICKUPS } from '../config.js';
import { clamp } from '../utils/math.js';
import { resolveCircleObstacles, clampToWorld } from '../systems/CollisionSystem.js';
import { createCosmeticLayers, getAppearanceRenderSpec } from '../systems/SurvivorAppearanceSystem.js';
import { getCharacterAbility, ACTIVE_ABILITY_LABEL } from '../systems/CharacterAbilities.js';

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
    this.dodgeFlashTimerMs = 0;

    this.buffs = {
      damage: 0,
      speed: 0,
      shield: 0
    };

    // Character ability runtime state
    this.abilityCooldownMs = 0;
    this.abilityActiveMs = 0;
    this.abilityWaveUses = 0;
    this.slowTimerMs = 0;
    this.slowFactor = 1.0;
    this.dashVx = 0;
    this.dashVy = 0;
    this.dashRemainingMs = 0;
    this.dashAfterimageAccum = 0;
    // Bounded fixed-size afterimage pool (<= 5 entries, zero per-frame allocations)
    this.dashAfterimages = [
      { active: false, x: 0, y: 0, angle: 0, alpha: 0, color: 0xff4d4d },
      { active: false, x: 0, y: 0, angle: 0, alpha: 0, color: 0xff4d4d },
      { active: false, x: 0, y: 0, angle: 0, alpha: 0, color: 0xff4d4d },
      { active: false, x: 0, y: 0, angle: 0, alpha: 0, color: 0xff4d4d },
      { active: false, x: 0, y: 0, angle: 0, alpha: 0, color: 0xff4d4d }
    ];

    this.hasteTrail = [];
    this.hasteSpawnAccum = 0;
    this.animTime = 0;
    this.currentAnimKey = '';

    // Ground contact shadow
    this.shadow = scene.add.ellipse(x, y + 6, 40, 24, 0x000000, 0.38);
    this.shadow.setDepth(18);

    // Haste trail, ability FX & damage/shield FX layers
    this.hasteGraphics = scene.add.graphics();
    this.hasteGraphics.setDepth(19);

    this.abilityGraphics = scene.add.graphics();
    this.abilityGraphics.setDepth(19.5);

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
    this.characterId = this.appearanceSpec.characterId || 'default';
    this.abilityDef = getCharacterAbility(this.characterId);
    this.passive = this.abilityDef.passive;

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
    const prevCharId = this.characterId;
    this.appearanceSpec = getAppearanceRenderSpec(appearance);
    this.baseTint = this.appearanceSpec.baseTint ?? 0xffffff;
    this.characterId = this.appearanceSpec.characterId || 'default';
    this.abilityDef = getCharacterAbility(this.characterId);
    this.passive = this.abilityDef.passive;

    if (prevCharId !== this.characterId) {
      this.abilityCooldownMs = 0;
      this.abilityActiveMs = 0;
      this.abilityWaveUses = 0;
      this.dashVx = 0;
      this.dashVy = 0;
      this.dashRemainingMs = 0;
      this._clearAfterimages();
    }

    if (this.cosmeticLayers && typeof this.cosmeticLayers.redraw === 'function') {
      this.cosmeticLayers.redraw(this.appearanceSpec.equipped, this.spriteScale);
    }
    if (this.hitFlashTimerMs <= 0 && this.buffs.damage <= 0) {
      this._applyBaseTint();
    }
  }

  _clearAfterimages() {
    for (let i = 0; i < this.dashAfterimages.length; i++) {
      this.dashAfterimages[i].active = false;
      this.dashAfterimages[i].alpha = 0;
    }
  }

  _spawnAfterimage(color = 0xff4d4d, alpha = 0.55) {
    let slot = null;
    let lowestAlpha = Infinity;
    for (let i = 0; i < this.dashAfterimages.length; i++) {
      const entry = this.dashAfterimages[i];
      if (!entry.active) {
        slot = entry;
        break;
      }
      if (entry.alpha < lowestAlpha) {
        lowestAlpha = entry.alpha;
        slot = entry;
      }
    }
    if (!slot) return;
    slot.active = true;
    slot.x = this.x;
    slot.y = this.y;
    slot.angle = this.angle;
    slot.alpha = alpha;
    slot.color = color;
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
    if (this.dodgeFlashTimerMs > 0) this.dodgeFlashTimerMs = Math.max(0, this.dodgeFlashTimerMs - dtMs);
    if (this.abilityCooldownMs > 0) this.abilityCooldownMs = Math.max(0, this.abilityCooldownMs - dtMs);
    if (this.abilityActiveMs > 0) this.abilityActiveMs = Math.max(0, this.abilityActiveMs - dtMs);
    if (this.slowTimerMs > 0) {
      this.slowTimerMs = Math.max(0, this.slowTimerMs - dtMs);
      if (this.slowTimerMs <= 0) {
        this.slowFactor = 1.0;
      }
    }

    for (const buffKey of ['damage', 'speed', 'shield']) {
      if (this.buffs[buffKey] > 0) {
        this.buffs[buffKey] = Math.max(0, this.buffs[buffKey] - dtMs);
      }
    }

    if (!this.alive) {
      this.vx = 0;
      this.vy = 0;
      this.dashRemainingMs = 0;
      this.dashVx = 0;
      this.dashVy = 0;
      this._clearAfterimages();
      this._playAnim('player_death');
      this.hasteGraphics.clear();
      this.abilityGraphics?.clear();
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

    if (this.dashRemainingMs > 0) {
      // Wall-safe sub-stepped Phase Step dash (never tunnels through obstacles or bounds)
      const stepMs = Math.min(dtMs, this.dashRemainingMs);
      const stepSec = stepMs / 1000;
      const totalDx = this.dashVx * stepSec;
      const totalDy = this.dashVy * stepSec;
      const dist = Math.hypot(totalDx, totalDy);
      const subSteps = Math.max(1, Math.ceil(dist / 18));
      const subDx = totalDx / subSteps;
      const subDy = totalDy / subSteps;

      this.vx = this.dashVx;
      this.vy = this.dashVy;

      for (let i = 0; i < subSteps; i++) {
        this.x += subDx;
        this.y += subDy;
        clampToWorld(this, WORLD.padding);
        if (obstacles && obstacles.length > 0) {
          resolveCircleObstacles(this, obstacles);
          clampToWorld(this, WORLD.padding);
        }
      }

      this.dashRemainingMs = Math.max(0, this.dashRemainingMs - stepMs);
      if (this.dashRemainingMs <= 0) {
        this.dashVx = 0;
        this.dashVy = 0;
      }

      this.dashAfterimageAccum += dtMs;
      if (this.dashAfterimageAccum >= 45) {
        this.dashAfterimageAccum = 0;
        this._spawnAfterimage(this.abilityDef.accentColor, 0.56);
      }
    } else {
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

    // Hit / buff / ability tint feedback
    if (this.hitFlashTimerMs > 0) {
      this.sprite.setTint(0xff6b6b);
    } else if (this.dodgeFlashTimerMs > 0) {
      this.sprite.setTint(0xe9ecef);
    } else if (this.dashRemainingMs > 0) {
      this.sprite.setTint(0xffa8a8);
    } else if (this.buffs.damage > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 10);
      this.sprite.setTint(pulse > 0.5 ? 0xffd8d8 : this.baseTint);
    } else {
      this._applyBaseTint();
    }

    this._renderBuffEffects(dt, isMoving);
    this._renderAbilityEffects(dt, isMoving);
  }

  _renderAbilityEffects(dt, isMoving) {
    if (!this.abilityGraphics) return;
    this.abilityGraphics.clear();

    const activeId = this.abilityDef.active.id;

    // Spawn amber trail ghosts during Adrenaline Surge movement (reuses fixed pool)
    if (activeId === 'adrenaline_surge' && this.abilityActiveMs > 0 && isMoving) {
      this.dashAfterimageAccum += dt * 1000;
      if (this.dashAfterimageAccum >= 52) {
        this.dashAfterimageAccum = 0;
        this._spawnAfterimage(0xf08c00, 0.48);
      }
    }

    // Update & render fixed-size afterimage pool (Phase Step / Adrenaline Surge)
    for (let i = 0; i < this.dashAfterimages.length; i++) {
      const img = this.dashAfterimages[i];
      if (!img.active) continue;
      img.alpha -= dt * 2.2;
      if (img.alpha <= 0.02) {
        img.active = false;
        img.alpha = 0;
        continue;
      }
      this.abilityGraphics.fillStyle(img.color, img.alpha * 0.42);
      this.abilityGraphics.fillCircle(img.x, img.y, this.radius * 0.94);
      this.abilityGraphics.lineStyle(2, img.color, img.alpha * 0.82);
      this.abilityGraphics.strokeCircle(img.x, img.y, this.radius * 1.12);
    }

    // Steady Stance steel-blue tactical ring
    if (activeId === 'steady_stance' && this.abilityActiveMs > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 9);
      const r = this.radius + 11 + pulse * 2;
      this.abilityGraphics.lineStyle(2.4, 0x4dabf7, 0.65 + pulse * 0.25);
      this.abilityGraphics.strokeCircle(this.x, this.y, r);
      this.abilityGraphics.fillStyle(0x4dabf7, 0.07 + pulse * 0.04);
      this.abilityGraphics.fillCircle(this.x, this.y, r);

      // Four crisp crosshair ticks aligned to player facing
      for (let i = 0; i < 4; i++) {
        const a = this.angle + i * (Math.PI / 2);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        this.abilityGraphics.lineStyle(2.4, 0xd0ebff, 0.9);
        this.abilityGraphics.lineBetween(
          this.x + ca * (r - 3),
          this.y + sa * (r - 3),
          this.x + ca * (r + 5),
          this.y + sa * (r + 5)
        );
      }
    }

    // Adrenaline Surge amber glow aura
    if (activeId === 'adrenaline_surge' && this.abilityActiveMs > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 12);
      const r = this.radius + 9 + pulse * 3;
      this.abilityGraphics.lineStyle(2.2, 0xffb347, 0.55 + pulse * 0.3);
      this.abilityGraphics.strokeCircle(this.x, this.y, r);
      this.abilityGraphics.fillStyle(0xf08c00, 0.08 + pulse * 0.05);
      this.abilityGraphics.fillCircle(this.x, this.y, r);
    }

    // Subtle slow indicator ring when slowed
    if (this.slowTimerMs > 0) {
      this.abilityGraphics.lineStyle(2, 0x82c91e, 0.55);
      this.abilityGraphics.strokeCircle(this.x, this.y, this.radius + 6);
    }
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

  takeDamage(amt, ignoreInvuln = false, opts = {}) {
    if (!this.alive || amt <= 0) {
      return { applied: false, damage: 0, blocked: false, dodged: false, died: false };
    }

    if (this.hasShield()) {
      this.shieldFlashTimerMs = 180;
      this.invulnTimerMs = Math.max(this.invulnTimerMs, 160);
      return { applied: false, damage: 0, blocked: true, dodged: false, died: false };
    }

    if (!ignoreInvuln && this.invulnTimerMs > 0) {
      return { applied: false, damage: 0, blocked: false, dodged: false, died: false };
    }

    // Operative passive dodge (boss attacks bypass dodge)
    const isBoss = Boolean(opts && opts.isBoss);
    const dodgeChance = this.passive?.dodgeChance || 0;
    if (!isBoss && !ignoreInvuln && dodgeChance > 0) {
      const rng = opts && typeof opts.rng === 'function' ? opts.rng : Math.random;
      if (rng() < dodgeChance) {
        this.dodgeFlashTimerMs = 220;
        return { applied: false, damage: 0, blocked: false, dodged: true, died: false };
      }
    }

    const dmg = Math.max(1, Math.round(amt));
    this.hp = Math.max(0, this.hp - dmg);
    this.invulnTimerMs = this.passive?.invulnMs || 280;
    this.hurtAnimTimerMs = 220;
    this.hitFlashTimerMs = 140;

    if (this.hp <= 0) {
      this.alive = false;
      this.dashRemainingMs = 0;
      this._playAnim('player_death');
      return { applied: true, damage: dmg, blocked: false, dodged: false, died: true };
    }

    this._playAnim('player_hurt');
    return { applied: true, damage: dmg, blocked: false, dodged: false, died: false };
  }

  heal(amt) {
    if (!this.alive || amt <= 0) return 0;
    const before = this.hp;
    const scaled = amt * (this.passive?.healMult || 1.0);
    this.hp = clamp(this.hp + Math.round(scaled), 0, this.maxHp);
    return this.hp - before;
  }

  grantBuff(type, durationMs) {
    if (!(type in this.buffs)) return;
    const baseDur = durationMs ?? PICKUPS[type]?.durationMs ?? 8000;
    const dur = Math.round(baseDur * (this.passive?.buffDurationMult || 1.0));
    this.buffs[type] = Math.max(this.buffs[type], dur);
  }

  applySlow(factor = 0.75, durationMs = 1500) {
    if (!this.alive) return false;
    if (this.abilityActiveMs > 0 && this.abilityDef.active.clearsSlow) {
      return false;
    }
    const safeFactor = clamp(Number.isFinite(factor) ? factor : 0.75, 0.25, 1.0);
    const safeDur = Math.max(0, Number.isFinite(durationMs) ? durationMs : 0);
    if (safeDur <= 0 || safeFactor >= 1.0) return false;

    this.slowFactor = this.slowTimerMs > 0 ? Math.min(this.slowFactor, safeFactor) : safeFactor;
    this.slowTimerMs = Math.max(this.slowTimerMs, safeDur);
    return true;
  }

  onNewWave() {
    this.abilityWaveUses = 0;
  }

  tryActivateAbility(moveX = 0, moveY = 0, obstacles = [], callbacks = {}) {
    if (!this.alive) return { activated: false, reason: 'dead' };
    if (this.abilityCooldownMs > 0) return { activated: false, reason: 'cooldown' };
    if (this.abilityActiveMs > 0) return { activated: false, reason: 'active' };

    const active = this.abilityDef.active;
    const maxPerWave = active.maxPerWave || 0;
    if (maxPerWave > 0 && this.abilityWaveUses >= maxPerWave) {
      return { activated: false, reason: 'wave_limit' };
    }

    if (active.id === 'supply_flare') {
      const dropType = this.hp / Math.max(1, this.maxHp) < 0.6 ? 'health' : 'ammo';
      const ok =
        typeof callbacks?.onSupplyFlare === 'function'
          ? callbacks.onSupplyFlare(this.x, this.y, dropType)
          : false;
      if (ok === false) {
        return { activated: false, reason: 'failed' };
      }
      this.abilityWaveUses += 1;
      this.abilityCooldownMs = active.cooldownMs;
      this.abilityActiveMs = 0;
      callbacks?.onAbilityActivated?.('supply_flare', { dropType });
      return { activated: true, id: 'supply_flare', dropType };
    }

    if (active.id === 'steady_stance') {
      this.abilityActiveMs = active.durationMs;
      this.abilityCooldownMs = active.cooldownMs;
      callbacks?.onAbilityActivated?.('steady_stance');
      return { activated: true, id: 'steady_stance' };
    }

    if (active.id === 'adrenaline_surge') {
      this.slowTimerMs = 0;
      this.slowFactor = 1.0;
      this.abilityActiveMs = active.durationMs;
      this.abilityCooldownMs = active.cooldownMs;
      this.dashAfterimageAccum = 0;
      this._spawnAfterimage(0xf08c00, 0.5);
      callbacks?.onAbilityActivated?.('adrenaline_surge');
      return { activated: true, id: 'adrenaline_surge' };
    }

    if (active.id === 'phase_step') {
      let dx = Number.isFinite(moveX) ? moveX : 0;
      let dy = Number.isFinite(moveY) ? moveY : 0;
      const len = Math.hypot(dx, dy);
      if (len > 0.05) {
        dx /= len;
        dy /= len;
      } else {
        dx = Math.cos(this.angle);
        dy = Math.sin(this.angle);
      }

      const durMs = active.durationMs || 260;
      const dashDist = active.dashDistance || 120;
      const speedPxPerSec = dashDist / (durMs / 1000);

      this.dashVx = dx * speedPxPerSec;
      this.dashVy = dy * speedPxPerSec;
      this.dashRemainingMs = durMs;
      this.dashAfterimageAccum = 0;
      this.invulnTimerMs = Math.max(this.invulnTimerMs, durMs);
      this.abilityActiveMs = durMs;
      this.abilityCooldownMs = active.cooldownMs;
      this._spawnAfterimage(this.abilityDef.accentColor, 0.62);

      // Keep position guaranteed valid immediately if obstacles were supplied
      clampToWorld(this, WORLD.padding);
      if (obstacles && obstacles.length > 0) {
        resolveCircleObstacles(this, obstacles);
        clampToWorld(this, WORLD.padding);
      }

      callbacks?.onAbilityActivated?.('phase_step');
      return { activated: true, id: 'phase_step' };
    }

    return { activated: false, reason: 'unknown' };
  }

  getAbilityState() {
    const active = this.abilityDef.active;
    const maxPerWave = active.maxPerWave || 0;
    const waveExhausted = maxPerWave > 0 && this.abilityWaveUses >= maxPerWave;
    const ready =
      this.alive && this.abilityCooldownMs <= 0 && this.abilityActiveMs <= 0 && !waveExhausted;

    return {
      id: active.id,
      name: active.name,
      shortName: active.shortName,
      className: this.abilityDef.className,
      active: this.abilityActiveMs > 0,
      cooldownMs: this.abilityCooldownMs,
      maxCooldownMs: active.cooldownMs,
      activeMs: this.abilityActiveMs,
      maxActiveMs: active.durationMs || 0,
      ready,
      waveExhausted,
      waveUses: this.abilityWaveUses,
      maxPerWave,
      keyLabel: ACTIVE_ABILITY_LABEL,
      accentColor: this.abilityDef.accentColor,
      accentHex: this.abilityDef.accentHex
    };
  }

  getBuffRemaining(type) {
    return this.buffs[type] ?? 0;
  }

  getDamageMultiplier() {
    return this.buffs.damage > 0 ? 2.0 : 1.0;
  }

  getSpeedMultiplier() {
    const passiveBonus = this.passive?.moveSpeedBonus || 0;
    const hasteMult = this.buffs.speed > 0 ? 1.38 : 1.0;
    const activeMoveMult =
      this.abilityActiveMs > 0 ? this.abilityDef.active.activeMoveSpeedMult || 1.0 : 1.0;
    const capped = Math.min(1.85, (1 + this.moveSpeedBonus + passiveBonus) * hasteMult * activeMoveMult);
    const slowMult = this.slowTimerMs > 0 ? this.slowFactor : 1.0;
    return capped * slowMult;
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
    this.dodgeFlashTimerMs = 0;
    this.abilityCooldownMs = 0;
    this.abilityActiveMs = 0;
    this.abilityWaveUses = 0;
    this.slowTimerMs = 0;
    this.slowFactor = 1.0;
    this.dashVx = 0;
    this.dashVy = 0;
    this.dashRemainingMs = 0;
    this.dashAfterimageAccum = 0;
    this._clearAfterimages();
    this.abilityGraphics?.clear();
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
    this.abilityGraphics?.setVisible(visible);
    this.auraGraphics.setVisible(visible);
    this.shieldGraphics.setVisible(visible);
  }

  destroy() {
    this.sprite?.destroy();
    this.cosmeticBackGfx?.destroy();
    this.cosmeticTopGfx?.destroy();
    this.shadow?.destroy();
    this.hasteGraphics?.destroy();
    this.abilityGraphics?.destroy();
    this.auraGraphics?.destroy();
    this.shieldGraphics?.destroy();
  }
}
