import { COLORS, FONTS } from '../config.js';
import { shouldUseTouchControls } from '../utils/mobileLayout.js';

export function hasTexture(scene, key) {
  return Boolean(key && scene?.textures && scene.textures.exists(key));
}

export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  // Rely on coarse primary pointer so desktop/hybrid laptops keep mouse aiming & [1]-[5] slots!
  return Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

export function isCompactViewport(width, height) {
  return shouldUseTouchControls({
    width,
    height,
    hasCoarsePointer: isTouchDevice()
  });
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatNumber(n) {
  return Math.floor(Number(n) || 0).toLocaleString('en-US');
}

export function playSfx(scene, name = 'button_click') {
  const audio = scene?.registry?.get('audioManager');
  if (audio && typeof audio.playSfx === 'function') {
    try {
      audio.playSfx(name);
    } catch {
      // Ignore audio errors when locked
    }
  }
}

export function getSaveData(scene) {
  const save = scene?.registry?.get('saveManager');
  if (save && typeof save.getData === 'function') {
    return save.getData();
  }
  return null;
}

export function isReducedEffects(scene) {
  return Boolean(getSaveData(scene)?.settings?.reducedEffects);
}

/**
 * Draws a crisp dark tactical survival panel onto a Phaser Graphics object.
 * Coordinates (x, y) are the top-left corner.
 */
export function drawPanel(
  gfx,
  x,
  y,
  w,
  h,
  borderColor = COLORS.steel,
  radius = 8,
  fillColor = 0x111419,
  fillAlpha = 0.92,
  borderAlpha = 0.72,
  borderWidth = 1.5
) {
  gfx.clear();

  // Outer subtle drop shadow
  gfx.fillStyle(0x000000, 0.38);
  gfx.fillRoundedRect(x + 2, y + 3, w, h, radius);

  // Dark charcoal panel fill
  gfx.fillStyle(fillColor, fillAlpha);
  gfx.fillRoundedRect(x, y, w, h, radius);

  // Subtle top sheen
  const sheenH = Math.min(20, h * 0.28);
  if (sheenH > 4) {
    gfx.fillStyle(0xffffff, 0.035);
    gfx.fillRoundedRect(x + 1, y + 1, Math.max(2, w - 2), sheenH, {
      tl: Math.max(0, radius - 1),
      tr: Math.max(0, radius - 1),
      bl: 0,
      br: 0
    });
  }

  // Border
  if (borderWidth > 0 && borderAlpha > 0) {
    gfx.lineStyle(borderWidth, borderColor, borderAlpha);
    gfx.strokeRoundedRect(x, y, w, h, radius);
  }

  // Corner tactical ticks for wider cards
  if (w >= 96 && h >= 44) {
    const tick = Math.min(10, Math.floor(Math.min(w, h) * 0.16));
    gfx.lineStyle(2, borderColor, Math.min(1, borderAlpha + 0.2));
    // Top-left
    gfx.beginPath();
    gfx.moveTo(x + 1, y + tick);
    gfx.lineTo(x + 1, y + 1);
    gfx.lineTo(x + tick, y + 1);
    gfx.strokePath();
    // Bottom-right
    gfx.beginPath();
    gfx.moveTo(x + w - 1, y + h - tick);
    gfx.lineTo(x + w - 1, y + h - 1);
    gfx.lineTo(x + w - tick, y + h - 1);
    gfx.strokePath();
  }

  return gfx;
}

const VARIANT_STYLES = {
  primary: {
    fill: 0x8f1d1d,
    fillHover: 0xb02525,
    fillDown: 0x6b1414,
    border: 0xff5252,
    borderHover: 0xff8787,
    text: COLORS.boneHex,
    subtext: '#ffd8d8',
    iconTint: 0xffffff
  },
  secondary: {
    fill: 0x151921,
    fillHover: 0x1f2633,
    fillDown: 0x0e1117,
    border: 0x6c757d,
    borderHover: 0xffb347,
    text: COLORS.boneHex,
    subtext: '#ced4da',
    iconTint: 0xe8e6e1
  },
  amber: {
    fill: 0x5c3605,
    fillHover: 0x7a4807,
    fillDown: 0x3d2403,
    border: 0xf08c00,
    borderHover: 0xffd43b,
    text: '#fff4e0',
    subtext: '#ffd8a8',
    iconTint: 0xffd43b
  },
  success: {
    fill: 0x1b4728,
    fillHover: 0x245e35,
    fillDown: 0x12301b,
    border: 0x40c057,
    borderHover: 0x69db7c,
    text: '#e6fcef',
    subtext: '#b2f2bb',
    iconTint: 0x69db7c
  },
  danger: {
    fill: 0x3a1010,
    fillHover: 0x591818,
    fillDown: 0x240909,
    border: 0xe03131,
    borderHover: 0xff6b6b,
    text: '#ffe3e3',
    subtext: '#ffa8a8',
    iconTint: 0xff6b6b
  },
  ghost: {
    fill: 0x111419,
    fillHover: 0x1b2029,
    fillDown: 0x0a0c10,
    border: 0x495057,
    borderHover: 0xced4da,
    text: '#ced4da',
    subtext: '#adb5bd',
    iconTint: 0xced4da
  }
};

/**
 * Creates a high-contrast tactical button where graphics are added BEFORE text,
 * and icon + label widths are measured together so they never overlap.
 */
export function createButton(scene, opts = {}) {
  const {
    x = 0,
    y = 0,
    width = 220,
    height = 48,
    label = 'BUTTON',
    sublabel = '',
    icon = null,
    iconSize = null,
    iconTint = null,
    variant = 'secondary',
    fontSize = 18,
    subFontSize = 11,
    radius = 8,
    onClick = null,
    disabled = false,
    selected = false,
    align = 'center',
    sound = 'button_click',
    paddingX = 14
  } = opts;

  const baseStyle = VARIANT_STYLES[variant] || VARIANT_STYLES.secondary;
  const container = scene.add.container(x, y);

  let isDisabled = Boolean(disabled);
  let isSelected = Boolean(selected);
  let isHovered = false;
  let isPressed = false;
  let currentLabel = label;

  const bg = scene.add.graphics();
  container.add(bg);

  // Measure and lay out icon + text stack AFTER bg is added to container.
  const hasIcon = Boolean(icon && hasTexture(scene, icon));
  const computedIconSize = iconSize || Math.min(Math.round(height * 0.52), 26);
  const gap = hasIcon ? 9 : 0;

  let iconObj = null;
  if (hasIcon) {
    iconObj = scene.add.image(0, 0, icon);
    const maxDim = Math.max(iconObj.width, iconObj.height, 1);
    const scale = computedIconSize / maxDim;
    iconObj.setScale(scale);
    iconObj.setTint(iconTint !== null ? iconTint : baseStyle.iconTint);
  }

  const labelText = scene.add.text(0, 0, currentLabel, {
    fontFamily: FONTS.display,
    fontSize: `${fontSize}px`,
    fontStyle: 'bold',
    color: baseStyle.text,
    letterSpacing: 1
  }).setOrigin(0, 0.5);

  let subText = null;
  if (sublabel) {
    subText = scene.add.text(0, 0, sublabel, {
      fontFamily: FONTS.body,
      fontSize: `${subFontSize}px`,
      fontStyle: 'bold',
      color: baseStyle.subtext
    }).setOrigin(0, 0.5);
  }

  // Add foreground elements AFTER bg graphics so text is never dimmed or occluded!
  if (iconObj) container.add(iconObj);
  container.add(labelText);
  if (subText) container.add(subText);

  const layoutContent = () => {
    const availW = Math.max(40, width - paddingX * 2);
    const iconW = iconObj ? iconObj.displayWidth : 0;
    const textAvailW = Math.max(20, availW - iconW - (iconObj ? gap : 0));

    // Scale font down cleanly if label exceeds available width
    labelText.setScale(1);
    if (labelText.width > textAvailW) {
      const s = Math.max(0.62, textAvailW / labelText.width);
      labelText.setScale(s);
    }
    if (subText) {
      subText.setScale(1);
      if (subText.width > textAvailW) {
        subText.setScale(Math.max(0.65, textAvailW / subText.width));
      }
    }

    const textW = Math.max(labelText.displayWidth, subText ? subText.displayWidth : 0);
    const totalW = iconW + (iconObj ? gap : 0) + textW;

    let startX = -totalW / 2;
    if (align === 'left') {
      startX = -width / 2 + paddingX;
    }

    if (iconObj) {
      iconObj.setPosition(startX + iconW / 2, 0);
      startX += iconW + gap;
    }

    if (subText) {
      labelText.setPosition(startX, -Math.round(height * 0.16));
      subText.setPosition(startX, Math.round(height * 0.21));
    } else {
      labelText.setPosition(startX, 0);
    }
  };

  const renderBg = () => {
    const fill = isDisabled
      ? 0x121418
      : isPressed
        ? baseStyle.fillDown
        : isHovered
          ? baseStyle.fillHover
          : isSelected
            ? (variant === 'secondary' ? 0x262119 : baseStyle.fillHover)
            : baseStyle.fill;

    const border = isDisabled
      ? 0x3b4048
      : isSelected
        ? COLORS.amber
        : isHovered || isPressed
          ? baseStyle.borderHover
          : baseStyle.border;

    const borderW = isSelected ? 2.5 : isHovered ? 2 : 1.5;
    const alpha = isDisabled ? 0.65 : isHovered || isSelected ? 0.98 : 0.94;

    drawPanel(bg, -width / 2, -height / 2, width, height, border, radius, fill, alpha, isDisabled ? 0.5 : 0.92, borderW);

    labelText.setColor(isDisabled ? '#7d8590' : isSelected && variant === 'secondary' ? COLORS.amberHex : baseStyle.text);
    if (subText) {
      subText.setColor(isDisabled ? '#5c6370' : baseStyle.subtext);
    }
    if (iconObj) {
      iconObj.setAlpha(isDisabled ? 0.45 : 1);
      if (isSelected && variant === 'secondary') {
        iconObj.setTint(COLORS.amber);
      } else {
        iconObj.setTint(iconTint !== null ? iconTint : baseStyle.iconTint);
      }
    }
  };

  layoutContent();
  renderBg();

  const hitZone = scene.add.zone(0, 0, width, height).setInteractive({ useHandCursor: !isDisabled });
  container.add(hitZone);

  hitZone.on('pointerover', () => {
    if (isDisabled) return;
    isHovered = true;
    renderBg();
  });

  hitZone.on('pointerout', () => {
    isHovered = false;
    isPressed = false;
    container.setScale(1);
    renderBg();
  });

  hitZone.on('pointerdown', () => {
    if (isDisabled) return;
    isPressed = true;
    container.setScale(0.975);
    renderBg();
  });

  hitZone.on('pointerup', () => {
    if (isDisabled) return;
    const wasPressed = isPressed;
    isPressed = false;
    container.setScale(1);
    renderBg();
    if (wasPressed) {
      if (sound) playSfx(scene, sound);
      if (typeof onClick === 'function') onClick();
    }
  });

  container.setDisabled = (val) => {
    isDisabled = Boolean(val);
    if (hitZone.input) hitZone.input.cursor = isDisabled ? 'default' : 'pointer';
    renderBg();
    return container;
  };

  container.setSelected = (val) => {
    isSelected = Boolean(val);
    renderBg();
    return container;
  };

  container.setLabel = (newLabel, newSublabel) => {
    currentLabel = String(newLabel);
    labelText.setText(currentLabel);
    if (subText && newSublabel !== undefined) {
      subText.setText(String(newSublabel));
    }
    layoutContent();
    return container;
  };

  container.setButtonEnabled = container.setDisabled;
  container.width = width;
  container.height = height;
  return container;
}

/**
 * Compact square icon button for HUD / headers (mute, pause, back, etc.).
 */
export function createIconButton(scene, opts = {}) {
  const {
    x = 0,
    y = 0,
    size = 42,
    icon = null,
    glyph = '?',
    iconSize = null,
    iconTint = COLORS.bone,
    bgColor = 0x111419,
    borderColor = COLORS.steel,
    active = false,
    radius = 8,
    onClick = null,
    sound = 'button_click'
  } = opts;

  const container = scene.add.container(x, y);
  let isHovered = false;
  let isActive = Boolean(active);
  let currentIcon = icon;
  let currentTint = iconTint;

  const bg = scene.add.graphics();
  container.add(bg);

  let iconObj = null;
  let glyphText = null;

  const buildForeground = () => {
    if (currentIcon && hasTexture(scene, currentIcon)) {
      if (glyphText) {
        glyphText.destroy();
        glyphText = null;
      }
      const target = iconSize || Math.round(size * 0.56);
      if (!iconObj || !iconObj.scene) {
        iconObj = scene.add.image(0, 0, currentIcon);
        container.add(iconObj);
      } else if (iconObj.texture?.key !== currentIcon) {
        iconObj.setTexture(currentIcon);
      }
      const maxDim = Math.max(iconObj.width, iconObj.height, 1);
      iconObj.setScale(target / maxDim);
      iconObj.setTint(currentTint);
    } else {
      if (iconObj) {
        iconObj.destroy();
        iconObj = null;
      }
      if (!glyphText || !glyphText.scene) {
        glyphText = scene.add.text(0, 0, glyph, {
          fontFamily: FONTS.display,
          fontSize: `${Math.round(size * 0.45)}px`,
          fontStyle: 'bold',
          color: COLORS.boneHex
        }).setOrigin(0.5);
        container.add(glyphText);
      } else {
        glyphText.setText(glyph);
      }
    }
    // Keep hitZone on top
    if (hitZone && hitZone.scene) container.bringToTop(hitZone);
  };

  const renderBg = () => {
    const border = isActive ? COLORS.amber : isHovered ? COLORS.bone : borderColor;
    const fill = isHovered ? 0x202632 : isActive ? 0x2a2112 : bgColor;
    drawPanel(bg, -size / 2, -size / 2, size, size, border, radius, fill, 0.92, isActive || isHovered ? 0.95 : 0.72, isActive ? 2 : 1.5);
  };

  const hitZone = scene.add.zone(0, 0, size, size).setScrollFactor(0).setInteractive({ useHandCursor: true });
  buildForeground();
  renderBg();
  container.add(hitZone);

  hitZone.on('pointerover', () => {
    isHovered = true;
    renderBg();
  });
  hitZone.on('pointerout', () => {
    isHovered = false;
    container.setScale(1);
    renderBg();
  });
  hitZone.on('pointerdown', () => {
    container.setScale(0.92);
  });
  hitZone.on('pointerup', () => {
    container.setScale(1);
    if (sound) playSfx(scene, sound);
    if (typeof onClick === 'function') onClick();
  });

  container.setIcon = (newKey, newTint = currentTint) => {
    if (currentIcon === newKey && currentTint === newTint && (iconObj || glyphText)) {
      return container;
    }
    currentIcon = newKey;
    currentTint = newTint;
    buildForeground();
    return container;
  };

  container.setActiveState = (val) => {
    isActive = Boolean(val);
    renderBg();
    return container;
  };

  return container;
}

/**
 * Draws a dark atmospheric horror backdrop with subtle crimson/amber radial glow,
 * vignette, tactical scan grid, and optional drifting ash/ember particles.
 */
export function drawHorrorBackdrop(scene, width, height, opts = {}) {
  const {
    accentColor = COLORS.blood,
    secondaryColor = COLORS.amber,
    showEmbers = true,
    emberCount = null,
    gridAlpha = 0.035,
    dimAlpha = 1
  } = opts;

  const container = scene.add.container(0, 0);
  container.setDepth(-50);

  const g = scene.add.graphics();
  container.add(g);

  // Base void fill
  g.fillStyle(COLORS.bgVoid, dimAlpha);
  g.fillRect(0, 0, width, height);

  // Subtle dark tactical grid
  if (gridAlpha > 0) {
    g.lineStyle(1, 0x3b4454, gridAlpha);
    const step = 48;
    for (let gx = 0; gx < width; gx += step) {
      g.beginPath();
      g.moveTo(gx, 0);
      g.lineTo(gx, height);
      g.strokePath();
    }
    for (let gy = 0; gy < height; gy += step) {
      g.beginPath();
      g.moveTo(0, gy);
      g.lineTo(width, gy);
      g.strokePath();
    }
  }

  // Atmospheric radial glows (layered soft circles)
  const maxDim = Math.max(width, height);
  const drawGlow = (cx, cy, maxR, color, peakAlpha) => {
    const layers = 7;
    for (let i = layers; i >= 1; i--) {
      const t = i / layers;
      g.fillStyle(color, peakAlpha * (1 - t * 0.75) * 0.45);
      g.fillCircle(cx, cy, maxR * t);
    }
  };

  drawGlow(width * 0.16, height * 0.22, maxDim * 0.38, accentColor, 0.24);
  drawGlow(width * 0.86, height * 0.78, maxDim * 0.34, secondaryColor, 0.16);
  drawGlow(width * 0.5, height * 0.48, maxDim * 0.46, 0x1e2430, 0.22);

  // Subtle horizontal scanlines / dark mood bands
  g.fillStyle(0x000000, 0.18);
  g.fillRect(0, 0, width, Math.round(height * 0.11));
  g.fillRect(0, Math.round(height * 0.88), width, Math.round(height * 0.12));

  // Edge vignette strokes
  const vSteps = 5;
  for (let i = 0; i < vSteps; i++) {
    const pad = i * 16;
    g.lineStyle(22, 0x020305, 0.28 - i * 0.045);
    g.strokeRect(pad, pad, Math.max(0, width - pad * 2), Math.max(0, height - pad * 2));
  }

  // Thin blood/amber accent rule at top
  g.fillStyle(accentColor, 0.65);
  g.fillRect(0, 0, width, 3);

  // Drifting fog wisps & ember specks
  const reduced = isReducedEffects(scene);
  const tweens = [];
  if (showEmbers && !reduced) {
    // Soft fog bands
    for (let i = 0; i < 3; i++) {
      const wisp = scene.add.ellipse(
        width * (0.15 + i * 0.35),
        height * (0.28 + i * 0.24),
        Math.max(260, width * 0.48),
        Math.max(90, height * 0.18),
        i % 2 === 0 ? 0x261215 : 0x1a202c,
        0.13
      );
      container.add(wisp);
      tweens.push(
        scene.tweens.add({
          targets: wisp,
          x: wisp.x + (i % 2 === 0 ? 48 : -48),
          alpha: 0.06,
          duration: 5500 + i * 1400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut'
        })
      );
    }

    // Floating embers / ash motes
    const count = emberCount !== null ? emberCount : Math.min(28, Math.max(12, Math.floor(width / 46)));
    for (let i = 0; i < count; i++) {
      const isEmber = i % 3 !== 0;
      const r = isEmber ? Phaser.Math.FloatBetween(1.4, 2.8) : Phaser.Math.FloatBetween(1.5, 3.2);
      const col = isEmber ? (i % 2 === 0 ? 0xff6b35 : 0xffb347) : 0x868e96;
      const startX = Phaser.Math.Between(0, width);
      const startY = Phaser.Math.Between(0, height);
      const dot = scene.add.circle(startX, startY, r, col, isEmber ? 0.52 : 0.24);
      container.add(dot);

      const dur = Phaser.Math.Between(4200, 9000);
      const driftX = Phaser.Math.Between(-60, 60);
      const driftY = Phaser.Math.Between(-140, -60);

      tweens.push(
        scene.tweens.add({
          targets: dot,
          x: startX + driftX,
          y: startY + driftY,
          alpha: { from: dot.alpha, to: 0.04 },
          duration: dur,
          repeat: -1,
          delay: Phaser.Math.Between(0, 2200),
          onRepeat: () => {
            dot.x = Phaser.Math.Between(0, width);
            dot.y = height + Phaser.Math.Between(8, 40);
            dot.alpha = isEmber ? 0.52 : 0.24;
          }
        })
      );
    }
  }

  return {
    container,
    destroy: () => {
      for (const tw of tweens) {
        if (tw && typeof tw.stop === 'function') tw.stop();
      }
      container.destroy(true);
    }
  };
}

/**
 * Displays a crisp floating toast notification near top-center.
 */
export function showToast(scene, message, colorHex = COLORS.amberHex, yOffset = 68) {
  const width = scene.scale.width;
  const container = scene.add.container(width / 2, yOffset);
  container.setDepth(500);
  container.setScrollFactor(0);

  const bg = scene.add.graphics();
  container.add(bg);

  const text = scene.add.text(0, 0, String(message), {
    fontFamily: FONTS.display,
    fontSize: '15px',
    fontStyle: 'bold',
    color: colorHex,
    letterSpacing: 1
  }).setOrigin(0.5);

  const padX = 20;
  const w = Math.min(width - 28, Math.max(170, text.width + padX * 2));
  const h = 36;
  const borderCol = Phaser.Display.Color.HexStringToColor(colorHex).color || COLORS.amber;
  drawPanel(bg, -w / 2, -h / 2, w, h, borderCol, 8, 0x111419, 0.96, 0.9, 1.5);
  container.add(text);

  container.setAlpha(0);
  container.y = yOffset - 12;

  scene.tweens.add({
    targets: container,
    alpha: 1,
    y: yOffset,
    duration: 180,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      scene.time.delayedCall(1550, () => {
        if (!container.scene) return;
        scene.tweens.add({
          targets: container,
          alpha: 0,
          y: yOffset - 10,
          duration: 240,
          ease: 'Cubic.easeIn',
          onComplete: () => container.destroy(true)
        });
      });
    }
  });

  return container;
}
