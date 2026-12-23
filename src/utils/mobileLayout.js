// Pure shared mobile layout, safe-area, and input-mode classification helpers.
// Zero Phaser dependency so automated Node.js tests verify exact production math directly.

export const BUTTON_HIT_SLOP = 12;

/**
 * Parses a single CSS pixel value into a non-negative integer inset,
 * rejecting empty, uncomputed env()/var(), NaN, or negative strings.
 */
export function parseSafeInsetValue(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('env(') || trimmed.includes('var(')) return null;
  const val = Number.parseFloat(trimmed);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val);
}

/**
 * Reads all four safe-area insets (--sat, --sar, --sab, --sal) once on resize/init.
 * Falls back to a single temporary hidden DOM probe when Chromium/WebKit returns
 * literal uncomputed `env(safe-area-inset-*)` strings, always cleaning up the probe.
 */
export function readSafeAreaInsets(win = null, doc = null) {
  const zero = { top: 0, right: 0, bottom: 0, left: 0 };
  const w = win ?? (typeof window !== 'undefined' ? window : null);
  const d = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!w || !d || typeof w.getComputedStyle !== 'function' || !d.documentElement) {
    return zero;
  }

  let probe = null;
  try {
    const cs = w.getComputedStyle(d.documentElement);
    const top = parseSafeInsetValue(cs.getPropertyValue('--sat'));
    const right = parseSafeInsetValue(cs.getPropertyValue('--sar'));
    const bottom = parseSafeInsetValue(cs.getPropertyValue('--sab'));
    const left = parseSafeInsetValue(cs.getPropertyValue('--sal'));

    if (top !== null && right !== null && bottom !== null && left !== null) {
      return { top, right, bottom, left };
    }

    if (!d.body || typeof d.createElement !== 'function') {
      return {
        top: top ?? 0,
        right: right ?? 0,
        bottom: bottom ?? 0,
        left: left ?? 0
      };
    }

    probe = d.createElement('div');
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;' +
      'padding:var(--sat,0px) var(--sar,0px) var(--sab,0px) var(--sal,0px);';
    d.body.appendChild(probe);
    const ps = w.getComputedStyle(probe);

    return {
      top: top ?? (parseSafeInsetValue(ps.paddingTop) ?? 0),
      right: right ?? (parseSafeInsetValue(ps.paddingRight) ?? 0),
      bottom: bottom ?? (parseSafeInsetValue(ps.paddingBottom) ?? 0),
      left: left ?? (parseSafeInsetValue(ps.paddingLeft) ?? 0)
    };
  } catch {
    return zero;
  } finally {
    if (probe && typeof probe.remove === 'function') {
      probe.remove();
    }
  }
}

/**
 * Classifies whether twin-stick mobile touch controls should be shown.
 * Does NOT treat narrow mouse-only desktop windows (e.g. 640×720, 720×480) as touch devices,
 * while preserving real coarse-pointer phones/tablets and phone-sized emulations.
 */
export function shouldUseTouchControls({
  width = 1280,
  height = 720,
  hasCoarsePointer = false
} = {}) {
  if (hasCoarsePointer) return true;
  // Genuine phone-narrow portrait (e.g. 360×800, 390×844, 412×915)
  if (height > width && width < 520) return true;
  // Phone-short landscape emulation (e.g. 800×360, 844×390, 915×412)
  if (width >= height && height <= 430 && width <= 960) return true;
  return false;
}

/**
 * Computes non-overlapping geometry for twin virtual joysticks, RLD/SWAP action buttons,
 * right-stick status badge, and mobile weapon card across portrait and landscape viewports.
 */
export function computeTwinStickLayout(width, height, safeArea = null) {
  const safeLeft = Number.isFinite(safeArea?.left) ? Math.max(0, Math.round(safeArea.left)) : 0;
  const safeRight = Number.isFinite(safeArea?.right) ? Math.max(0, Math.round(safeArea.right)) : 0;
  const safeBottom = Number.isFinite(safeArea?.bottom) ? Math.max(0, Math.round(safeArea.bottom)) : 0;
  const safeTop = Number.isFinite(safeArea?.top) ? Math.max(0, Math.round(safeArea.top)) : 0;

  const isPortrait = height > width;
  const compact = width < 520;
  const short = height < 460;

  const leftMaxRadius = compact ? 42 : 48;
  const rightMaxRadius = compact ? 46 : 54;
  const leftBaseRadius = leftMaxRadius + (compact ? 10 : 12);
  const rightBaseRadius = rightMaxRadius + (compact ? 10 : 12);
  const thumbRadius = compact ? 18 : 21;
  const btnRadius = compact ? 26 : 28;

  const padX = compact ? 18 : 28;
  const padY = short ? 18 : compact ? 22 : 28;

  const leftOrigin = {
    x: safeLeft + padX + leftBaseRadius,
    y: height - safeBottom - padY - leftBaseRadius
  };
  const rightOrigin = {
    x: width - safeRight - padX - rightBaseRadius,
    y: height - safeBottom - padY - rightBaseRadius
  };

  // Status badge positioned cleanly above right stick base
  const badgeW = 74;
  const badgeH = 18;
  const badgeCenterY = rightOrigin.y - (rightBaseRadius + 16);
  const badgeBounds = {
    left: rightOrigin.x - badgeW / 2,
    right: rightOrigin.x + badgeW / 2,
    top: badgeCenterY - badgeH / 2,
    bottom: badgeCenterY + badgeH / 2
  };

  // Action buttons positioned in ergonomic arc around right stick,
  // with full interactive hit slop guaranteed clear of the badge and weapon card.
  const rldX = Math.max(
    leftOrigin.x + leftBaseRadius + btnRadius + 16,
    rightOrigin.x - rightBaseRadius - btnRadius - (compact ? 16 : 22)
  );
  const rldY = Math.max(
    safeTop + btnRadius + 68,
    rightOrigin.y - rightBaseRadius * (short ? 0.42 : 0.62)
  );

  // SWAP placed above the right-stick badge with >= 16px clear gap above hit slop
  const swapX = Math.min(
    width - safeRight - btnRadius - 10,
    rightOrigin.x - (compact ? 6 : 10)
  );
  const swapY = Math.max(
    safeTop + btnRadius + 68,
    badgeBounds.top - btnRadius - BUTTON_HIT_SLOP - (short ? 8 : 14)
  );

  const reloadBtn = { x: rldX, y: rldY, radius: btnRadius };
  const swapBtn = { x: swapX, y: swapY, radius: btnRadius };

  const swapHitBounds = {
    left: swapX - btnRadius - BUTTON_HIT_SLOP,
    right: swapX + btnRadius + BUTTON_HIT_SLOP,
    top: swapY - btnRadius - BUTTON_HIT_SLOP,
    bottom: swapY + btnRadius + BUTTON_HIT_SLOP
  };

  const reloadHitBounds = {
    left: rldX - btnRadius - BUTTON_HIT_SLOP,
    right: rldX + btnRadius + BUTTON_HIT_SLOP,
    top: rldY - btnRadius - BUTTON_HIT_SLOP,
    bottom: rldY + btnRadius + BUTTON_HIT_SLOP
  };

  // Portrait weapon card anchored cleanly ABOVE SWAP's full hit bounds (+10px margin)
  const availW = Math.max(240, width - safeLeft - safeRight);
  let weaponCard;
  if (isPortrait) {
    const cardW = Math.min(220, availW - 24);
    const cardH = 54;
    const blX = Math.round(width / 2 - cardW / 2);
    const maxBottom = swapHitBounds.top - 10;
    const blY = Math.max(120, Math.min(Math.round(height - safeBottom - 196 - cardH), Math.round(maxBottom - cardH)));
    weaponCard = { x: blX, y: blY, w: cardW, h: cardH };
  } else {
    const cardW = Math.min(204, Math.max(152, availW - 360));
    const cardH = 50;
    weaponCard = {
      x: Math.round(width / 2 - cardW / 2),
      y: Math.round(height - safeBottom - cardH - 8),
      w: cardW,
      h: cardH
    };
  }

  return {
    isPortrait,
    compact,
    short,
    leftMaxRadius,
    rightMaxRadius,
    leftBaseRadius,
    rightBaseRadius,
    thumbRadius,
    btnRadius,
    leftOrigin,
    rightOrigin,
    badgeCenterY,
    badgeBounds,
    reloadBtn,
    swapBtn,
    reloadHitBounds,
    swapHitBounds,
    weaponCard,
    weaponCardBlockedBounds: {
      left: weaponCard.x - 4,
      right: weaponCard.x + weaponCard.w + 4,
      top: weaponCard.y - 4,
      bottom: weaponCard.y + weaponCard.h + 4
    }
  };
}

/**
 * Pure layout calculator for SettingsScene supporting desktop, portrait, and
 * compact 2-column landscape (844×390, 915×412) with zero clipping or overlap.
 */
export function computeSettingsLayout(width, height) {
  const isLandscapeShort = width > height && height < 520;
  const compact = width < 600 || height < 520;
  const headerH = compact ? 54 : 74;

  if (isLandscapeShort) {
    const panelW = Math.min(width - 24, 780);
    const panelH = Math.min(height - headerH - 16, 356);
    const panelX = Math.round(width / 2 - panelW / 2);
    const panelY = Math.round(headerH + Math.max(8, (height - headerH - panelH) / 2));

    const padX = 18;
    const colGap = 20;
    const colW = Math.floor((panelW - padX * 2 - colGap) / 2);
    const leftX = padX;
    const rightX = padX + colW + colGap;

    const btnH = 38;
    const halfGap = 8;
    const halfW = Math.floor((colW - halfGap) / 2);
    const row1Top = 14;
    const row2Top = 64;
    const row3Top = 124;
    const dividerY = 192;
    const footerBtnH = 38;
    const actionRowTop = Math.max(dividerY + 12, panelH - footerBtnH * 2 - 22);
    const resetTop = Math.max(actionRowTop + footerBtnH + 10, panelH - footerBtnH - 12);
    const innerW = panelW - padX * 2;
    const triGap = 10;
    const triW = Math.floor((innerW - triGap * 2) / 3);

    return {
      mode: 'landscape-2col',
      headerH,
      panelX,
      panelY,
      panelW,
      panelH,
      padX,
      colW,
      leftX,
      rightX,
      halfW,
      halfGap,
      btnH,
      // Left column controls (local to panel)
      musicToggle: { x: leftX, y: row1Top, w: halfW, h: btnH },
      sfxToggle: { x: leftX + halfW + halfGap, y: row1Top, w: halfW, h: btnH },
      musicSlider: { x: leftX, y: row2Top, w: colW, h: 52 },
      sfxSlider: { x: leftX, y: row3Top, w: colW, h: 52 },
      // Right column controls (local to panel)
      modeLabel: { x: rightX, y: row1Top - 2, w: colW, h: 16 },
      manualBtn: { x: rightX, y: row1Top + 14, w: halfW, h: btnH },
      autoBtn: { x: rightX + halfW + halfGap, y: row1Top + 14, w: halfW, h: btnH },
      sensSlider: { x: rightX, y: row2Top + 10, w: colW, h: 52 },
      fxBtn: { x: rightX, y: row3Top + 12, w: colW, h: 46 },
      // Separated footer bar
      dividerY,
      customizeBtn: { x: padX, y: actionRowTop, w: triW, h: footerBtnH },
      fullscreenBtn: { x: padX + triW + triGap, y: actionRowTop, w: triW, h: footerBtnH },
      installBtn: { x: padX + (triW + triGap) * 2, y: actionRowTop, w: triW, h: footerBtnH },
      resetBtn: { x: Math.round(panelW / 2 - 140), y: resetTop, w: 280, h: footerBtnH }
    };
  }

  // Standard single-column layout (Desktop & Portrait)
  const panelW = Math.min(width - 28, 560);
  const panelH = Math.min(height - headerH - 28, 636);
  const panelX = Math.round(width / 2 - panelW / 2);
  const panelY = Math.round(headerH + Math.max(14, (height - headerH - panelH) / 2));
  const padX = 20;
  const innerW = panelW - padX * 2;
  const halfGap = 12;
  const halfW = Math.floor((innerW - halfGap) / 2);

  let y = 18;
  const musicToggle = { x: padX, y, w: halfW, h: 42 };
  const sfxToggle = { x: padX + halfW + halfGap, y, w: halfW, h: 42 };
  y += 54;
  const musicSlider = { x: padX, y, w: innerW, h: 52 };
  y += 62;
  const sfxSlider = { x: padX, y, w: innerW, h: 52 };
  y += 64;
  const modeLabel = { x: padX, y, w: innerW, h: 16 };
  y += 20;
  const manualBtn = { x: padX, y, w: halfW, h: 42 };
  const autoBtn = { x: padX + halfW + halfGap, y, w: halfW, h: 42 };
  y += 54;
  const sensSlider = { x: padX, y, w: innerW, h: 52 };
  y += 64;
  const fxBtn = { x: padX, y, w: innerW, h: 42 };
  y += 54;
  const triGap = 8;
  const triW = Math.floor((innerW - triGap * 2) / 3);
  const customizeBtn = { x: padX, y, w: triW, h: 40 };
  const fullscreenBtn = { x: padX + triW + triGap, y, w: triW, h: 40 };
  const installBtn = { x: padX + (triW + triGap) * 2, y, w: triW, h: 40 };
  y += 54;
  const resetY = Math.max(y + 4, panelH - 54);
  const resetBtn = { x: padX, y: resetY, w: innerW, h: 40 };

  return {
    mode: 'single-col',
    headerH,
    panelX,
    panelY,
    panelW,
    panelH,
    padX,
    colW: innerW,
    leftX: padX,
    rightX: padX,
    halfW,
    halfGap,
    btnH: 42,
    musicToggle,
    sfxToggle,
    musicSlider,
    sfxSlider,
    modeLabel,
    manualBtn,
    autoBtn,
    sensSlider,
    fxBtn,
    dividerY: null,
    customizeBtn,
    fullscreenBtn,
    installBtn,
    resetBtn
  };
}

export function rectsIntersect(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
