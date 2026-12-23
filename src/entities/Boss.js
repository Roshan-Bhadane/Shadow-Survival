import { BOSS_TYPES, WORLD } from '../config.js';
import { clamp, dist } from '../utils/math.js';
import { resolveCircleObstacles, clampToWorld } from '../systems/CollisionSystem.js';

export class Boss {
  constructor(scene) {
    this.scene = scene;
    this.uid = 'boss_active';

    this.active = false;
    this.bossId = 'butcher';
    this.name = '';
    this.subtitle = '';
    this.pattern = 'charge';
    this.colorHex = '#ff5252';
    this.accentColor = 0xff5252;

    this.x = -999;
    this.y = -999;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.radius = 42;
    this.hp = 1000;
    this.maxHp = 1000;
    this.speed = 96;
    this.damage = 26;
    this.attackCooldownMs = 2500;
    this.attackTimerMs = 1500;
    this.rewardCoins = 180;
    this.scoreValue = 550;

    // Pattern state machine
    this.state = 'chase'; // chase | telegraph | charge | cast
    this.stateTimerMs = 0;
    this.chargeDirX = 1;
    this.chargeDirY = 0;
    this.chargeHitDone = false;
    this.ringOffsetAngle = 0;
    this.hybridPhase = 0; // 0: burst, 1: charge, 2: summon
    this.stuckTimer = 0;
    this.steerDir = 1;
    this.lastX = 0;
    this.lastY = 0;

    this.hurtTimerMs = 0;
    this.flashTimerMs = 0;
    this.animTime = 0;
    this.currentAnimKey = '';
    this.baseScale = 0.96;

    this.shadow = scene.add.ellipse(this.x, this.y + 10, 96, 56, 0x000000, 0.45);
    this.shadow.setDepth(15);
    this.shadow.setVisible(false);

    this.telegraphGraphics = scene.add.graphics();
    this.telegraphGraphics.setDepth(15);
    this.telegraphGraphics.setVisible(false);

    const fallbackTex = scene.textures.exists('boss_butcher_sheet') ? 'boss_butcher_sheet' : '__DEFAULT';
    this.sprite = scene.add.sprite(this.x, this.y, fallbackTex, 0);
    this.sprite.setOrigin(0.5, 0.5);
    this.sprite.setDepth(18);
    this.sprite.setVisible(false);

    this.auraGraphics = scene.add.graphics();
    this.auraGraphics.setDepth(17);
    this.auraGraphics.setVisible(false);
  }

  _playAnim(key) {
    if (this.currentAnimKey === key) return;
    if (!this.sprite || !this.scene.anims.exists(key)) return;
    this.currentAnimKey = key;
    this.sprite.play(key, true);
  }

  spawn(bossId, x, y, hpMult = 1) {
    const cfg = BOSS_TYPES[bossId] || BOSS_TYPES.butcher;

    this.active = true;
    this.bossId = cfg.id;
    this.name = cfg.name;
    this.subtitle = cfg.subtitle;
    this.pattern = cfg.pattern;
    this.colorHex = cfg.colorHex;
    this.accentColor =
      cfg.id === 'plague' ? 0x94d82d :
      cfg.id === 'juggernaut' ? 0xffb347 : 0xff5252;

    this.x = x;
    this.y = y;
    this.lastX = x;
    this.lastY = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = cfg.radius;
    this.maxHp = Math.max(1, Math.round(cfg.hp * hpMult));
    this.hp = this.maxHp;
    this.speed = cfg.speed;
    this.damage = cfg.damage;
    this.attackCooldownMs = cfg.attackCooldownMs;
    this.attackTimerMs = 1350;
    this.rewardCoins = cfg.rewardCoins;
    this.scoreValue = cfg.scoreValue;

    this.state = 'chase';
    this.stateTimerMs = 0;
    this.chargeHitDone = false;
    this.ringOffsetAngle = 0;
    this.hybridPhase = 0;
    this.stuckTimer = 0;
    this.steerDir = Math.random() < 0.5 ? 1 : -1;

    this.hurtTimerMs = 0;
    this.flashTimerMs = 0;
    this.animTime = 0;
    this.baseScale = cfg.id === 'juggernaut' ? 1.04 : 0.96;

    const sheetKey = `${cfg.texture}_sheet`;
    if (this.scene.textures.exists(sheetKey)) {
      this.sprite.setTexture(sheetKey, 0);
    }
    this.sprite.setScale(this.baseScale);
    this.sprite.setPosition(x, y);
    this.sprite.clearTint();
    this.sprite.setVisible(true);

    this.shadow.setSize(this.radius * 2.25, this.radius * 1.32);
    this.shadow.setPosition(x + 3, y + 10);
    this.shadow.setVisible(true);

    this.auraGraphics.setVisible(true);
    this.telegraphGraphics.setVisible(true);

    this.currentAnimKey = '';
    this._playAnim(`boss_${this.bossId}_walk`);
    return this;
  }

  takeDamage(amt) {
    if (!this.active || amt <= 0) {
      return { killed: false, damage: 0 };
    }

    const dmg = Math.max(1, Math.round(amt));
    this.hp = Math.max(0, this.hp - dmg);
    this.flashTimerMs = 90;
    this.hurtTimerMs = 120;

    if (this.hp <= 0) {
      this.deactivate();
      return { killed: true, damage: dmg };
    }

    return { killed: false, damage: dmg };
  }

  update(dtSec, playerPos, obstacles = [], callbacks = {}) {
    if (!this.active) return;
    const dt = clamp(dtSec || 0, 0, 0.1);
    const dtMs = dt * 1000;
    this.animTime += dt;

    if (this.hurtTimerMs > 0) this.hurtTimerMs = Math.max(0, this.hurtTimerMs - dtMs);
    if (this.flashTimerMs > 0) this.flashTimerMs = Math.max(0, this.flashTimerMs - dtMs);
    if (this.attackTimerMs > 0) this.attackTimerMs = Math.max(0, this.attackTimerMs - dtMs);

    const dx = playerPos.x - this.x;
    const dy = playerPos.y - this.y;
    const dToPlayer = Math.hypot(dx, dy) || 1;
    const toPlayerAngle = Math.atan2(dy, dx);

    this.telegraphGraphics.clear();

    if (this.state === 'chase') {
      this.angle = toPlayerAngle;
      // Plague lord keeps slight standoff range for toxic volleys
      let desiredMove = 1;
      if (this.pattern === 'spit_ring' && dToPlayer < 240) {
        desiredMove = 0.2;
      }

      let moveAngle = toPlayerAngle;
      if (this.stuckTimer > 0.3) {
        moveAngle += this.steerDir * 1.15;
      }

      this.vx = Math.cos(moveAngle) * this.speed * desiredMove;
      this.vy = Math.sin(moveAngle) * this.speed * desiredMove;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (this.attackTimerMs <= 0) {
        this._startPatternAttack(playerPos, toPlayerAngle);
      }

      this._playAnim(this.hurtTimerMs > 0 ? `boss_${this.bossId}_hurt` : `boss_${this.bossId}_walk`);
    } else if (this.state === 'telegraph') {
      this.stateTimerMs -= dtMs;
      this.vx = 0;
      this.vy = 0;

      // Subtle lock-on glow line for charge attacks
      if (this.pattern === 'charge' || (this.pattern === 'hybrid' && this.hybridPhase === 1)) {
        const lineLen = this.pattern === 'charge' ? 360 : 270;
        const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 28);
        const endX = this.x + this.chargeDirX * lineLen;
        const endY = this.y + this.chargeDirY * lineLen;

        this.telegraphGraphics.lineStyle(this.radius * 1.25, 0xff2b2b, 0.14 + pulse * 0.12);
        this.telegraphGraphics.beginPath();
        this.telegraphGraphics.moveTo(this.x, this.y);
        this.telegraphGraphics.lineTo(endX, endY);
        this.telegraphGraphics.strokePath();

        this.telegraphGraphics.lineStyle(3, 0xff5252, 0.55 + pulse * 0.4);
        this.telegraphGraphics.beginPath();
        this.telegraphGraphics.moveTo(this.x, this.y);
        this.telegraphGraphics.lineTo(endX, endY);
        this.telegraphGraphics.strokePath();

        if (this.stateTimerMs <= 0) {
          this.state = 'charge';
          this.stateTimerMs = this.pattern === 'charge' ? 490 : 390;
          this.chargeHitDone = false;
          this._playAnim(`boss_${this.bossId}_attack`);
        }
      } else if (this.pattern === 'spit_ring') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 24);
        this.telegraphGraphics.lineStyle(4, 0x94d82d, 0.45 + pulse * 0.45);
        this.telegraphGraphics.strokeCircle(this.x, this.y, this.radius + 18 + pulse * 14);
        if (this.stateTimerMs <= 0) {
          this._fireSpitRing(callbacks);
          this.state = 'chase';
          this.attackTimerMs = this.attackCooldownMs;
        }
      } else if (this.pattern === 'hybrid') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 26);
        const col = this.hybridPhase === 2 ? 0xffd43b : 0xff922b;
        this.telegraphGraphics.lineStyle(3.5, col, 0.5 + pulse * 0.4);
        this.telegraphGraphics.strokeCircle(this.x, this.y, this.radius + 16 + pulse * 12);

        if (this.stateTimerMs <= 0) {
          if (this.hybridPhase === 0) {
            this._fireJuggernautBurst(toPlayerAngle, callbacks);
          } else if (this.hybridPhase === 2) {
            callbacks.onSummonWalkers?.(this.x, this.y, 2);
          }
          this.hybridPhase = (this.hybridPhase + 1) % 3;
          this.state = 'chase';
          this.attackTimerMs = this.attackCooldownMs;
        }
      }
    } else if (this.state === 'charge') {
      this.stateTimerMs -= dtMs;
      const chargeSpeed = this.pattern === 'charge' ? 520 : 470;
      this.vx = this.chargeDirX * chargeSpeed;
      this.vy = this.chargeDirY * chargeSpeed;
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Trailing crimson motion line
      this.telegraphGraphics.lineStyle(this.radius * 0.9, this.accentColor, 0.2);
      this.telegraphGraphics.beginPath();
      this.telegraphGraphics.moveTo(this.x - this.chargeDirX * 55, this.y - this.chargeDirY * 55);
      this.telegraphGraphics.lineTo(this.x, this.y);
      this.telegraphGraphics.strokePath();

      // Charge impact hit against player
      const playerRadius = 18;
      if (!this.chargeHitDone && dist(this.x, this.y, playerPos.x, playerPos.y) <= this.radius + playerRadius + 6) {
        this.chargeHitDone = true;
        callbacks.onMeleeHit?.(this, Math.round(this.damage * 1.25));
      }

      if (this.stateTimerMs <= 0) {
        callbacks.onShockwave?.(this.x, this.y, this.radius + 78, Math.round(this.damage * 0.65));
        if (this.pattern === 'hybrid') {
          this.hybridPhase = (this.hybridPhase + 1) % 3;
        }
        this.state = 'chase';
        this.attackTimerMs = this.attackCooldownMs;
      }
    }

    // Clamp & resolve obstacles
    clampToWorld(this, WORLD.padding);
    let wallHit = false;
    if (obstacles && obstacles.length > 0) {
      const colRes = resolveCircleObstacles(this, obstacles);
      if (colRes.collided) {
        wallHit = true;
        if (this.state === 'charge') {
          callbacks.onShockwave?.(this.x, this.y, this.radius + 88, Math.round(this.damage * 0.7));
          if (this.pattern === 'hybrid') {
            this.hybridPhase = (this.hybridPhase + 1) % 3;
          }
          this.state = 'chase';
          this.attackTimerMs = this.attackCooldownMs * 0.85;
        }
      }
      clampToWorld(this, WORLD.padding);
    }

    // Simple stuck detection for chasing
    if (this.state === 'chase') {
      const moved = Math.hypot(this.x - this.lastX, this.y - this.lastY);
      if (wallHit || moved < this.speed * dt * 0.25) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 1.2) {
          this.steerDir *= -1;
          this.stuckTimer = 0.35;
        }
      } else {
        this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
      }
    }
    this.lastX = this.x;
    this.lastY = this.y;

    // Regular contact melee check when not charging
    if (this.state !== 'charge' && this.attackTimerMs <= this.attackCooldownMs * 0.65) {
      const contactRange = this.radius + 18 + 8;
      if (dist(this.x, this.y, playerPos.x, playerPos.y) <= contactRange && !this._contactCooldown) {
        this._contactCooldown = 650;
        callbacks.onMeleeHit?.(this, this.damage);
      }
    }
    if (this._contactCooldown > 0) {
      this._contactCooldown = Math.max(0, this._contactCooldown - dtMs);
    }

    // Update display objects
    const breathe = this.state === 'telegraph' ? 1.0 + 0.08 * Math.sin(this.animTime * 28) : 1.0;
    this.sprite.setPosition(this.x, this.y);
    this.sprite.setRotation(this.angle);
    this.sprite.setScale(this.baseScale * breathe);
    this.shadow.setPosition(this.x + 3, this.y + 10);

    if (this.flashTimerMs > 0) {
      this.sprite.setTintFill(0xffffff);
    } else if (this.state === 'telegraph') {
      this.sprite.setTint(this.accentColor);
    } else {
      this.sprite.clearTint();
    }

    // Subtle pulsing ground aura ring
    this.auraGraphics.clear();
    const auraPulse = 0.5 + 0.5 * Math.sin(this.animTime * 5);
    this.auraGraphics.lineStyle(2.5, this.accentColor, 0.28 + auraPulse * 0.24);
    this.auraGraphics.strokeCircle(this.x, this.y, this.radius + 10 + auraPulse * 4);
  }

  _startPatternAttack(_playerPos, toPlayerAngle) {
    this.state = 'telegraph';
    this.angle = toPlayerAngle;
    this.chargeDirX = Math.cos(toPlayerAngle);
    this.chargeDirY = Math.sin(toPlayerAngle);

    if (this.pattern === 'charge') {
      this.stateTimerMs = 600;
    } else if (this.pattern === 'spit_ring') {
      this.stateTimerMs = 380;
    } else {
      // hybrid
      this.stateTimerMs = this.hybridPhase === 1 ? 500 : 360;
    }
    this._playAnim(`boss_${this.bossId}_attack`);
  }

  _fireSpitRing(callbacks) {
    const count = 8;
    const speed = 305;
    this.ringOffsetAngle += Math.PI / 8;

    for (let i = 0; i < count; i++) {
      const a = this.ringOffsetAngle + (i * Math.PI * 2) / count;
      callbacks.onSpawnEnemyProjectile?.({
        x: this.x + Math.cos(a) * (this.radius * 0.7),
        y: this.y + Math.sin(a) * (this.radius * 0.7),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        damage: this.damage,
        radius: 9,
        color: 0x94d82d,
        lifeMs: 2400,
        maxDist: 720,
        isEnemy: true
      });
    }
  }

  _fireJuggernautBurst(toPlayerAngle, callbacks) {
    const spreadRad = (14 * Math.PI) / 180;
    const speed = 390;
    for (const offset of [-spreadRad, 0, spreadRad]) {
      const a = toPlayerAngle + offset;
      callbacks.onSpawnEnemyProjectile?.({
        x: this.x + Math.cos(a) * (this.radius * 0.8),
        y: this.y + Math.sin(a) * (this.radius * 0.8),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        damage: Math.round(this.damage * 0.8),
        radius: 10,
        color: 0xffb347,
        lifeMs: 2200,
        maxDist: 820,
        isEnemy: true
      });
    }
  }

  getHpRatio() {
    return this.maxHp > 0 ? clamp(this.hp / this.maxHp, 0, 1) : 0;
  }

  getPosition() {
    return { x: this.x, y: this.y };
  }

  getRadius() {
    return this.radius;
  }

  deactivate() {
    this.active = false;
    this.state = 'chase';
    this.sprite.setVisible(false);
    this.sprite.clearTint();
    this.shadow.setVisible(false);
    this.auraGraphics.clear();
    this.auraGraphics.setVisible(false);
    this.telegraphGraphics.clear();
    this.telegraphGraphics.setVisible(false);
  }

  destroy() {
    this.sprite?.destroy();
    this.shadow?.destroy();
    this.auraGraphics?.destroy();
    this.telegraphGraphics?.destroy();
  }
}
