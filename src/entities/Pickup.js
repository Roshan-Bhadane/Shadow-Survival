import { PICKUPS } from '../config.js';
import { clamp } from '../utils/math.js';

export class Pickup {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.typeId = 'coin';
    this.x = -999;
    this.y = -999;
    this.baseY = -999;
    this.radius = 20;

    this.ageMs = 0;
    this.maxLifeMs = 22000;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.color = 0xffd43b;
    this.label = '';
    this.value = 0;
    this.healAmount = 0;
    this.durationMs = 0;

    this.glowGraphics = scene.add.graphics();
    this.glowGraphics.setDepth(12);
    this.glowGraphics.setVisible(false);

    this.sprite = scene.add.sprite(this.x, this.y, '__DEFAULT');
    this.sprite.setOrigin(0.5, 0.5);
    this.sprite.setDepth(13);
    this.sprite.setVisible(false);
  }

  spawn(typeId, x, y) {
    const cfg = PICKUPS[typeId] || PICKUPS.coin;

    this.active = true;
    this.typeId = cfg.id;
    this.x = x;
    this.y = y;
    this.baseY = y;
    this.radius = 20;
    this.ageMs = 0;
    this.maxLifeMs = 22000;
    this.bobPhase = Math.random() * Math.PI * 2;

    this.color = cfg.color;
    this.label = cfg.label;
    this.value = cfg.value ?? 0;
    this.healAmount = cfg.healAmount ?? 0;
    this.durationMs = cfg.durationMs ?? 0;

    if (this.scene.textures.exists(cfg.texture)) {
      this.sprite.setTexture(cfg.texture);
      this.sprite.setScale(0.9);
      this.sprite.setVisible(true);
      this.hasTexture = true;
    } else {
      this.sprite.setVisible(false);
      this.hasTexture = false;
    }

    this.sprite.setPosition(x, y);
    this.sprite.setAlpha(1);
    this.glowGraphics.setVisible(true);
    this._renderGlow(0, 1);
    return this;
  }

  update(dtSec, timeMs = 0) {
    if (!this.active) return;
    const dt = clamp(dtSec || 0, 0, 0.1);
    this.ageMs += dt * 1000;

    if (this.ageMs >= this.maxLifeMs) {
      this.deactivate();
      return;
    }

    const t = timeMs > 0 ? timeMs * 0.004 : this.ageMs * 0.004;
    const bob = Math.sin(t + this.bobPhase) * 3.5;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.4 + this.bobPhase);

    // Blink in the last 4 seconds before expiring
    const remainingMs = this.maxLifeMs - this.ageMs;
    let alpha = 1;
    if (remainingMs < 4000) {
      const blinkRate = remainingMs < 1500 ? 0.022 : 0.011;
      alpha = Math.sin(remainingMs * blinkRate) > 0 ? 1 : 0.25;
    }

    this.sprite.setPosition(this.x, this.baseY + bob);
    this.sprite.setScale(0.88 + pulse * 0.09);
    this.sprite.setAlpha(alpha);
    this._renderGlow(pulse, alpha);
  }

  _renderGlow(pulse, alpha) {
    this.glowGraphics.clear();
    const r = 17 + pulse * 5;
    this.glowGraphics.fillStyle(this.color, (0.12 + pulse * 0.1) * alpha);
    this.glowGraphics.fillCircle(this.x, this.baseY, r);
    this.glowGraphics.lineStyle(2, this.color, (0.45 + pulse * 0.35) * alpha);
    this.glowGraphics.strokeCircle(this.x, this.baseY, r + 2);

    if (!this.hasTexture) {
      this.glowGraphics.fillStyle(this.color, 0.95 * alpha);
      this.glowGraphics.fillCircle(this.x, this.baseY, 9);
    }
  }

  deactivate() {
    this.active = false;
    this.glowGraphics.clear();
    this.glowGraphics.setVisible(false);
    this.sprite.setVisible(false);
    this.sprite.setAlpha(1);
  }

  destroy() {
    this.sprite?.destroy();
    this.glowGraphics?.destroy();
  }
}
