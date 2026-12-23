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

function clampSafeInsets(safeArea) {
  return {
    top: Number.isFinite(safeArea?.top) ? Math.max(0, Math.round(safeArea.top)) : 0,
    right: Number.isFinite(safeArea?.right) ? Math.max(0, Math.round(safeArea.right)) : 0,
    bottom: Number.isFinite(safeArea?.bottom) ? Math.max(0, Math.round(safeArea.bottom)) : 0,
    left: Number.isFinite(safeArea?.left) ? Math.max(0, Math.round(safeArea.left)) : 0
  };
}

function withEdges(rect) {
  return {
    ...rect,
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.w,
    bottom: rect.y + rect.h
  };
}

/**
 * Pure layout calculator for MainMenuScene across short-landscape phones,
 * portrait phones, and desktop viewports with zero overlap guarantees.
 * All returned rects use top-left origin { x, y, w, h }.
 */
export function computeMainMenuLayout(width, height, safeArea = null) {
  const safe = clampSafeInsets(safeArea);
  const availW = Math.max(240, width - safe.left - safe.right);

  const isShortLandscape = width > height && height < 520;
  const isPortrait = height > width;
  const mode = isShortLandscape ? 'short-landscape' : isPortrait ? 'portrait' : 'desktop';

  if (mode === 'short-landscape') {
    const stripH = height < 370 ? 44 : 48;
    const stripBottomPad = 8;
    const stripW = Math.min(availW - 24, 680);
    const stripX = Math.round(safe.left + (availW - stripW) / 2);
    const stripY = height - safe.bottom - stripBottomPad - stripH;
    const statsStrip = { x: stripX, y: stripY, w: stripW, h: stripH };

    const contentTop = safe.top + 8;
    const contentBottom = stripY - 10;
    const contentH = Math.max(120, contentBottom - contentTop);

    const sidePad = 14;
    const colGap = 20;
    const totalW = Math.min(availW - sidePad * 2, 880);
    const totalX = Math.round(safe.left + (availW - totalW) / 2);
    const heroW = Math.floor((totalW - colGap) * 0.46);
    const actionsW = totalW - colGap - heroW;
    const heroX = totalX;
    const actionsX = heroX + heroW + colGap;

    const heroArea = { x: heroX, y: contentTop, w: heroW, h: contentH };

    // Top-right fullscreen toggle strictly inside safeTop+6..safeTop+42, clear of both columns
    const fsW = 138;
    const fsH = 34;
    const fsX = width - safe.right - sidePad - fsW;
    const fsY = safe.top + 8;
    const fullscreenBtn = { x: fsX, y: fsY, w: fsW, h: fsH };

    // Left-column map pills reference geometry (MainMenuScene centers the measured hero block inside heroArea)
    const pillGap = 6;
    const pillH = contentH < 260 ? 34 : 36;
    const pillStripW = Math.min(heroW - 8, 336);
    const pillW = Math.floor((pillStripW - pillGap * 2) / 3);
    const actualPillStripW = pillW * 3 + pillGap * 2;
    const pillStartX = Math.round(heroX + (heroW - actualPillStripW) / 2);
    const pillY = Math.round(contentTop + contentH * 0.72 - pillH / 2);
    const mapPills = [0, 1, 2].map((i) => ({
      x: pillStartX + i * (pillW + pillGap),
      y: pillY,
      w: pillW,
      h: pillH
    }));

    // Right-column actions: guaranteed below fullscreenBtn.bottom+10 AND above statsStrip.y-10
    const primaryH = contentH < 260 ? 50 : 54;
    const actionRowGap = contentH < 260 ? 10 : 12;
    const secH = contentH < 260 ? 42 : 44;
    const totalActionsH = primaryH + actionRowGap + secH;

    const actionsMinTop = fullscreenBtn.y + fullscreenBtn.h + 10;
    const actionsMaxTop = contentBottom - totalActionsH;
    const idealActionsY = Math.round(contentTop + (contentH - totalActionsH) / 2 + 12);
    const actionsStartY = actionsMaxTop >= actionsMinTop
      ? Math.max(actionsMinTop, Math.min(actionsMaxTop, idealActionsY))
      : Math.max(contentTop, actionsMaxTop);

    const pairGap = 10;
    const pairW = Math.floor((actionsW - pairGap) / 2);
    const pairRowW = pairW * 2 + pairGap;
    const pairStartX = Math.round(actionsX + (actionsW - pairRowW) / 2);

    const survivalBtn = { x: pairStartX, y: actionsStartY, w: pairW, h: primaryH };
    const campaignBtn = { x: pairStartX + pairW + pairGap, y: actionsStartY, w: pairW, h: primaryH };

    const row2Y = actionsStartY + primaryH + actionRowGap;
    const quadGap = 6;
    const quadW = Math.floor((actionsW - quadGap * 3) / 4);
    const quadRowW = quadW * 4 + quadGap * 3;
    const quadStartX = Math.round(actionsX + (actionsW - quadRowW) / 2);

    const shopBtn = { x: quadStartX, y: row2Y, w: quadW, h: secH };
    const survivorBtn = { x: quadStartX + quadW + quadGap, y: row2Y, w: quadW, h: secH };
    const achBtn = { x: quadStartX + (quadW + quadGap) * 2, y: row2Y, w: quadW, h: secH };
    const settingsBtn = { x: quadStartX + (quadW + quadGap) * 3, y: row2Y, w: quadW, h: secH };

    const navBounds = withEdges({
      x: shopBtn.x,
      y: shopBtn.y,
      w: (settingsBtn.x + settingsBtn.w) - shopBtn.x,
      h: secH
    });

    return {
      mode,
      safeArea: safe,
      statsStrip,
      heroArea,
      mapPills,
      survivalBtn,
      campaignBtn,
      shopBtn,
      survivorBtn,
      achBtn,
      settingsBtn,
      fullscreenBtn,
      navBounds
    };
  }

  // Portrait & Desktop vertical layout
  const compact = mode === 'portrait' || width < 600 || height < 520;
  const tightDesktop = !compact && height < 650;

  const stripH = compact ? 58 : 66;
  const bottomHintSpace = compact ? 0 : 22;
  const stripBottomPad = compact ? 14 : 8 + bottomHintSpace;
  const stripW = Math.min(availW - 24, compact ? 364 : 580);
  const stripX = Math.round(safe.left + (availW - stripW) / 2);
  const stripY = height - safe.bottom - stripBottomPad - stripH;
  const statsStrip = { x: stripX, y: stripY, w: stripW, h: stripH };

  const fullscreenBtn = mode === 'portrait'
    ? { x: width - safe.right - 136, y: safe.top + 10, w: 124, h: 38 }
    : null;

  const btnW = Math.min(availW - 36, compact ? 316 : 340);
  const btnX = Math.round(safe.left + (availW - btnW) / 2);
  const mainBtnH = compact ? 50 : tightDesktop ? 48 : 54;
  const secBtnH = compact ? 42 : tightDesktop ? 40 : 46;
  const btnGap = compact ? 10 : tightDesktop ? 8 : 12;
  const totalBtnsH = mainBtnH + btnGap + secBtnH + btnGap + secBtnH + btnGap + secBtnH;

  const minTop = mode === 'portrait'
    ? safe.top + 54
    : safe.top + (tightDesktop ? 16 : 28);
  const navBottomMax = stripY - 12;
  const heroEstH = compact ? 232 : tightDesktop ? 236 : 264;
  const availStack = Math.max(heroEstH + totalBtnsH, navBottomMax - minTop);
  const slack = Math.max(0, availStack - (heroEstH + totalBtnsH));

  const topOffset = mode === 'portrait'
    ? Math.min(48, Math.round(slack * 0.28))
    : Math.min(20, Math.round(slack * 0.25));
  const heroToBtnsGap = mode === 'portrait'
    ? Math.min(34, 18 + Math.round(slack * 0.1))
    : Math.min(24, 10 + Math.round(slack * 0.2));

  const contentTop = minTop + topOffset;
  const preferredActionsY = contentTop + heroEstH + heroToBtnsGap;
  const maxActionsY = navBottomMax - totalBtnsH;
  const actionsStartY = Math.max(minTop + 120, Math.min(maxActionsY, preferredActionsY));

  const heroPadX = 14;
  const heroW = availW - heroPadX * 2;
  const heroX = safe.left + heroPadX;
  const heroArea = {
    x: heroX,
    y: contentTop,
    w: heroW,
    h: Math.max(120, actionsStartY - contentTop - (compact ? 12 : 14))
  };

  // Reference map pills inside heroArea
  const pillGap = 8;
  const pillH = compact ? 38 : 42;
  const pillStripW = Math.min(availW - 28, compact ? 356 : 492);
  const pillW = Math.floor((pillStripW - pillGap * 2) / 3);
  const actualPillStripW = pillW * 3 + pillGap * 2;
  const pillStartX = Math.round(safe.left + (availW - actualPillStripW) / 2);
  const pillY = Math.round(heroArea.y + heroArea.h - pillH - 22);
  const mapPills = [0, 1, 2].map((i) => ({
    x: pillStartX + i * (pillW + pillGap),
    y: pillY,
    w: pillW,
    h: pillH
  }));

  let by = actionsStartY;
  const survivalBtn = { x: btnX, y: by, w: btnW, h: mainBtnH };
  by += mainBtnH + btnGap;
  const campaignBtn = { x: btnX, y: by, w: btnW, h: secBtnH };
  const halfGap = 10;
  const halfW = Math.floor((btnW - halfGap) / 2);

  by += secBtnH + btnGap;
  const shopBtn = { x: btnX, y: by, w: halfW, h: secBtnH };
  const survivorBtn = { x: btnX + halfW + halfGap, y: by, w: halfW, h: secBtnH };
  by += secBtnH + btnGap;

  const achBtn = { x: btnX, y: by, w: halfW, h: secBtnH };
  const settingsBtn = { x: btnX + halfW + halfGap, y: by, w: halfW, h: secBtnH };

  const navBounds = withEdges({
    x: shopBtn.x,
    y: shopBtn.y,
    w: (settingsBtn.x + settingsBtn.w) - shopBtn.x,
    h: (achBtn.y + achBtn.h) - shopBtn.y
  });

  return {
    mode,
    safeArea: safe,
    statsStrip,
    heroArea,
    mapPills,
    survivalBtn,
    campaignBtn,
    shopBtn,
    survivorBtn,
    achBtn,
    settingsBtn,
    fullscreenBtn,
    navBounds
  };
}

/**
 * Pure layout calculator for GameOverScene supporting short-landscape (3x2 grid),
 * portrait (2x3 grid), and desktop (3x2 grid) with strict zero-overlap guarantees.
 * Card bounds are viewport-space; inner element rects are card-local centered at (0, 0).
 */
export function computeGameOverLayout(width, height, safeArea = null, opts = {}) {
  const safe = clampSafeInsets(safeArea);
  const availW = Math.max(240, width - safe.left - safe.right);
  const availH = Math.max(220, height - safe.top - safe.bottom);

  const hasNewBest = Boolean(opts?.hasNewBest);
  const hasAwards = Boolean(opts?.hasAwards);
  const hasNextMission = Boolean(opts?.hasNextMission);

  const isShortLandscape = width > height && height < 520;
  const isPortrait = height > width;
  const mode = isShortLandscape ? 'short-landscape' : isPortrait ? 'portrait' : 'desktop';

  if (mode === 'short-landscape') {
    const cardW = Math.min(availW - 28, 660);
    const cardH = Math.min(availH - 20, hasNextMission ? 344 : 332);
    const cardX = Math.round(safe.left + (availW - cardW) / 2);
    const cardY = Math.round(safe.top + (availH - cardH) / 2);
    const cardCenterX = Math.round(cardX + cardW / 2);
    const cardCenterY = Math.round(cardY + cardH / 2);
    const halfH = cardH / 2;

    const ultraTight = cardH < 312;
    const gridPad = 20;
    const innerW = cardW - gridPad * 2;
    const topPad = ultraTight ? 10 : 12;
    const bottomPad = ultraTight ? 10 : 12;

    const titleFontSize = ultraTight ? 24 : 26;
    const subtitleFontSize = 11;
    const titleY = -halfH + topPad;
    const subtitleY = titleY + (ultraTight ? 26 : 28);
    const headerBottom = subtitleY + 14;
    const headerRect = { x: -innerW / 2, y: titleY, w: innerW, h: headerBottom - titleY };

    const cols = 3;
    const rows = 2;
    const cellGap = 8;
    const rowGap = ultraTight ? 6 : 8;
    const cellW = Math.floor((innerW - cellGap * (cols - 1)) / cols);
    const gridRowW = cellW * cols + cellGap * (cols - 1);
    const gridStartX = -gridRowW / 2;

    const badgeInline = hasNewBest;
    const badgeW = 146;
    const badgeH = 24;
    const badgeRect = hasNewBest
      ? { x: gridRowW / 2 - badgeW, y: titleY + 4, w: badgeW, h: badgeH }
      : null;
    const subtitleMaxW = badgeInline ? gridRowW - badgeW - 14 : gridRowW - 16;

    const cellH = ultraTight
      ? 42
      : (!hasAwards && !hasNextMission && cardH >= 330)
        ? 52
        : (hasAwards && hasNextMission && cardH < 336)
          ? 46
          : 48;

    const headerToGridGap = ultraTight ? 6 : (!hasAwards && !hasNextMission ? 10 : 8);
    const gridTop = headerBottom + headerToGridGap;
    const statCells = [];
    for (let i = 0; i < 6; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      statCells.push({
        x: gridStartX + col * (cellW + cellGap),
        y: gridTop + row * (cellH + rowGap),
        w: cellW,
        h: cellH
      });
    }
    const gridH = rows * cellH + (rows - 1) * rowGap;
    const statGridBounds = withEdges({
      x: gridStartX,
      y: gridTop,
      w: gridRowW,
      h: gridH
    });

    const awardsGap = ultraTight ? 6 : 8;
    const awH = ultraTight ? 34 : cardH < 336 ? 38 : 40;
    const awardsRect = hasAwards
      ? { x: gridStartX, y: statGridBounds.bottom + awardsGap, w: gridRowW, h: awH }
      : null;

    const contentBottomLocal = awardsRect ? awardsRect.y + awardsRect.h : statGridBounds.bottom;

    const btnGap = ultraTight ? 6 : 8;
    const btnH = hasNextMission
      ? (ultraTight ? 36 : cardH < 336 ? 38 : 40)
      : 42;
    const btnPairGap = 10;
    const halfBtnW = Math.floor((gridRowW - btnPairGap) / 2);

    const retryY = halfH - bottomPad - btnH;
    const retryBtn = { x: gridStartX, y: retryY, w: halfBtnW, h: btnH };
    const mainMenuBtn = { x: gridStartX + halfBtnW + btnPairGap, y: retryY, w: gridRowW - halfBtnW - btnPairGap, h: btnH };

    const nextBtn = hasNextMission
      ? { x: gridStartX, y: retryY - btnGap - btnH, w: gridRowW, h: btnH }
      : null;

    const topActionLocalY = nextBtn ? nextBtn.y : retryBtn.y;
    const armoryH = 34;
    const armoryMinGap = 8;
    const availForArmory = topActionLocalY - contentBottomLocal;
    const armoryBtn = availForArmory >= armoryH + armoryMinGap * 2
      ? { x: gridStartX, y: topActionLocalY - 10 - armoryH, w: gridRowW, h: armoryH }
      : null;

    const buttonRow = withEdges({
      x: retryBtn.x,
      y: retryBtn.y,
      w: (mainMenuBtn.x + mainMenuBtn.w) - retryBtn.x,
      h: btnH
    });

    return {
      mode,
      safeArea: safe,
      cardX,
      cardY,
      cardW,
      cardH,
      cardLeft: cardX,
      cardTop: cardY,
      cardRight: cardX + cardW,
      cardBottom: cardY + cardH,
      cardCenterX,
      cardCenterY,
      cols,
      rows,
      innerW: gridRowW,
      gridPad,
      cellGap,
      rowGap,
      headerRect,
      titleY,
      titleFontSize,
      subtitleY,
      subtitleFontSize,
      subtitleMaxW,
      badgeRect,
      badgeInline,
      statCells,
      statGridBounds,
      statValueFontSize: ultraTight ? 17 : 19,
      statLabelFontSize: 9,
      awardsRect,
      armoryBtn,
      nextBtn,
      retryBtn,
      mainMenuBtn,
      buttonRow,
      btnFontSize: ultraTight ? 13 : 14
    };
  }

  // Portrait (2x3) and Desktop (3x2)
  const compact = mode === 'portrait';
  const cardW = Math.min(availW - 28, compact ? 360 : 540);
  const targetH = compact
    ? (hasAwards ? (hasNextMission ? 640 : 580) : (hasNextMission ? 570 : 510))
    : (hasAwards ? (hasNextMission ? 610 : 560) : (hasNextMission ? 540 : 490));
  const cardH = Math.min(availH - 28, targetH);
  const cardX = Math.round(safe.left + (availW - cardW) / 2);
  const cardY = Math.round(safe.top + (availH - cardH) / 2);
  const cardCenterX = Math.round(cardX + cardW / 2);
  const cardCenterY = Math.round(cardY + cardH / 2);
  const halfH = cardH / 2;

  const gridPad = compact ? 18 : 26;
  const innerW = cardW - gridPad * 2;
  const topPad = compact ? 20 : 26;
  const bottomPad = compact ? 20 : 24;

  const titleFontSize = compact ? 30 : 42;
  const subtitleFontSize = compact ? 11 : 12;
  const titleY = -halfH + topPad;
  const subtitleY = titleY + (compact ? 36 : 48);
  const subtitleBottom = subtitleY + (compact ? 16 : 18);

  const badgeW = 176;
  const badgeH = 26;
  const badgeRect = hasNewBest
    ? { x: -badgeW / 2, y: subtitleBottom + 8, w: badgeW, h: badgeH }
    : null;
  const headerBottom = badgeRect ? badgeRect.y + badgeRect.h : subtitleBottom;
  const headerRect = { x: -innerW / 2, y: titleY, w: innerW, h: headerBottom - titleY };

  const btnH = compact ? 44 : 46;
  const btnGap = 10;
  const btnPairGap = 10;
  const halfBtnW = Math.floor((innerW - btnPairGap) / 2);

  const retryY = halfH - bottomPad - btnH;
  const retryBtn = { x: -innerW / 2, y: retryY, w: halfBtnW, h: btnH };
  const mainMenuBtn = { x: -innerW / 2 + halfBtnW + btnPairGap, y: retryY, w: innerW - halfBtnW - btnPairGap, h: btnH };
  const nextBtn = hasNextMission
    ? { x: -innerW / 2, y: retryY - btnGap - btnH, w: innerW, h: btnH }
    : null;
  const topActionLocalY = nextBtn ? nextBtn.y : retryBtn.y;

  const cols = compact ? 2 : 3;
  const rows = Math.ceil(6 / cols);
  const cellGap = 10;
  const rowGap = 10;
  const cellW = Math.floor((innerW - cellGap * (cols - 1)) / cols);
  const gridRowW = cellW * cols + cellGap * (cols - 1);
  const gridStartX = -gridRowW / 2;

  const awH = hasAwards ? (compact ? 54 : 56) : 0;
  const awGap = hasAwards ? 10 : 0;
  const gridTop = headerBottom + (hasNewBest ? 12 : 16);
  const maxGridH = Math.max(rows * 38 + (rows - 1) * rowGap, topActionLocalY - gridTop - awH - awGap - 12);
  const desiredCellH = compact ? 58 : 66;
  const cellH = Math.max(38, Math.min(desiredCellH, Math.floor((maxGridH - (rows - 1) * rowGap) / rows)));

  const statCells = [];
  for (let i = 0; i < 6; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    statCells.push({
      x: gridStartX + col * (cellW + cellGap),
      y: gridTop + row * (cellH + rowGap),
      w: cellW,
      h: cellH
    });
  }
  const gridH = rows * cellH + (rows - 1) * rowGap;
  const statGridBounds = withEdges({
    x: gridStartX,
    y: gridTop,
    w: gridRowW,
    h: gridH
  });

  const awardsRect = hasAwards
    ? { x: gridStartX, y: statGridBounds.bottom + awGap, w: gridRowW, h: awH }
    : null;
  const contentBottomLocal = awardsRect ? awardsRect.y + awardsRect.h : statGridBounds.bottom;

  const armoryH = 36;
  const armoryBtn = (topActionLocalY - contentBottomLocal) >= armoryH + 20
    ? { x: gridStartX, y: topActionLocalY - btnGap - armoryH - 2, w: gridRowW, h: armoryH }
    : null;

  const buttonRow = withEdges({
    x: retryBtn.x,
    y: retryBtn.y,
    w: (mainMenuBtn.x + mainMenuBtn.w) - retryBtn.x,
    h: btnH
  });

  return {
    mode,
    safeArea: safe,
    cardX,
    cardY,
    cardW,
    cardH,
    cardLeft: cardX,
    cardTop: cardY,
    cardRight: cardX + cardW,
    cardBottom: cardY + cardH,
    cardCenterX,
    cardCenterY,
    cols,
    rows,
    innerW: gridRowW,
    gridPad,
    cellGap,
    rowGap,
    headerRect,
    titleY,
    titleFontSize,
    subtitleY,
    subtitleFontSize,
    subtitleMaxW: innerW - 12,
    badgeRect,
    badgeInline: false,
    statCells,
    statGridBounds,
    statValueFontSize: compact ? 20 : 24,
    statLabelFontSize: compact ? 9 : 10,
    awardsRect,
    armoryBtn,
    nextBtn,
    retryBtn,
    mainMenuBtn,
    buttonRow,
    btnFontSize: compact ? 14 : 16
  };
}

function clampNum(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure layout calculator for ShopScene (Armory & Upgrades).
 * Supports:
 * - 'landscape-split' (width > height && height < 540): zero-scroll 2-column layout
 *   keeping all 5 full weapon names + 3 survivor upgrades on the left and a compact
 *   horizontal showcase + 2-column (3x2) upgrade grid on the right.
 * - 'desktop' (width >= 920 && height >= 540): classic wide 2-column layout.
 * - 'portrait' (otherwise): classic single-column stacked scrollable layout.
 * All returned panel/control rects use viewport-space top-left origin { x, y, w, h }.
 */
export function computeArmoryLayout(width, height, safeArea = null) {
  const safe = clampSafeInsets(safeArea);
  const availW = Math.max(240, width - safe.left - safe.right);

  const isLandscapeSplit = width > height && height < 540;
  const mode = isLandscapeSplit
    ? 'landscape-split'
    : (width >= 920 && height >= 540 ? 'desktop' : 'portrait');

  const weaponCount = 5;
  const survivorCount = 3;
  const upgradeCount = 5;

  if (mode === 'landscape-split') {
    const headerH = height < 370 ? 44 : 48;
    const headerSidePad = 8;
    const headerY = safe.top;
    const backSize = headerH - 10;
    const backBtn = {
      x: safe.left + headerSidePad,
      y: headerY + Math.round((headerH - backSize) / 2),
      w: backSize,
      h: backSize
    };
    const coinW = availW < 700 ? 96 : 112;
    const coinH = Math.min(32, headerH - 12);
    const coinPill = {
      x: width - safe.right - headerSidePad - coinW,
      y: headerY + Math.round((headerH - coinH) / 2),
      w: coinW,
      h: coinH
    };
    const survNavW = availW < 700 ? 92 : 108;
    const survNavH = coinH;
    const survivorNavBtn = {
      x: coinPill.x - 8 - survNavW,
      y: headerY + Math.round((headerH - survNavH) / 2),
      w: survNavW,
      h: survNavH
    };
    const header = withEdges({
      x: safe.left,
      y: headerY,
      w: availW,
      h: headerH,
      backBtn,
      survivorNavBtn,
      coinPill,
      titleX: backBtn.x + backBtn.w + 10,
      titleY: headerY + Math.round(headerH / 2)
    });

    const bodyTop = header.y + header.h + 6;
    const bodyH = Math.max(200, height - safe.bottom - bodyTop - 6);
    const bodyLeft = safe.left + 8;
    const bodyW = Math.max(220, width - safe.left - safe.right - 16);
    const bodyArea = withEdges({ x: bodyLeft, y: bodyTop, w: bodyW, h: bodyH });

    const colGap = 8;
    const sectionGap = 6;
    const leftW = Math.round(clampNum(bodyW * 0.29, 210, 260));
    const rightW = bodyW - leftW - colGap;

    const leftCol = withEdges({ x: bodyLeft, y: bodyTop, w: leftW, h: bodyH });
    const rightCol = withEdges({ x: bodyLeft + leftW + colGap, y: bodyTop, w: rightW, h: bodyH });

    // Left column vertical split: 5 weapon rows + 3 survivor upgrade rows
    const availLeft = bodyH - sectionGap;
    const airy = bodyH >= 310;
    const wHeaderH = airy ? 22 : 18;
    const wRowGap = airy ? 4 : (bodyH >= 270 ? 3 : 2);
    const wPadBot = airy ? 6 : 4;
    const wPadX = 6;
    const sHeaderH = airy ? 22 : 17;
    const sRowGap = airy ? 4 : (bodyH >= 270 ? 3 : 2);
    const sPadBot = airy ? 6 : 3;
    const sPadX = 6;

    const leftOverhead = (wHeaderH + (weaponCount - 1) * wRowGap + wPadBot)
      + (sHeaderH + (survivorCount - 1) * sRowGap + sPadBot);
    const remainingRowsH = Math.max((weaponCount + survivorCount) * 18, availLeft - leftOverhead);
    const perRow = Math.floor(remainingRowsH / (weaponCount + survivorCount));
    const wRowH = Math.min(36, Math.max(18, perRow));
    const sRowH = Math.min(38, Math.max(18, Math.floor((remainingRowsH - wRowH * weaponCount) / survivorCount)));

    const weaponListH = wHeaderH + weaponCount * wRowH + (weaponCount - 1) * wRowGap + wPadBot;
    const weaponRows = [];
    for (let i = 0; i < weaponCount; i++) {
      weaponRows.push({
        x: leftCol.x + wPadX,
        y: leftCol.y + wHeaderH + i * (wRowH + wRowGap),
        w: leftW - wPadX * 2,
        h: wRowH
      });
    }
    const weaponList = withEdges({
      x: leftCol.x,
      y: leftCol.y,
      w: leftW,
      h: weaponListH,
      headerH: wHeaderH,
      rowGap: wRowGap,
      rowH: wRowH,
      rows: weaponRows
    });

    const survivorY = weaponList.y + weaponList.h + sectionGap;
    const survivorH = Math.max(0, bodyTop + bodyH - survivorY);
    const sInnerH = survivorH - sHeaderH - sPadBot;
    const sActualRowH = Math.max(18, Math.min(sRowH, Math.floor((sInnerH - (survivorCount - 1) * sRowGap) / survivorCount)));
    const survivorRows = [];
    for (let i = 0; i < survivorCount; i++) {
      survivorRows.push({
        x: leftCol.x + sPadX,
        y: survivorY + sHeaderH + i * (sActualRowH + sRowGap),
        w: leftW - sPadX * 2,
        h: sActualRowH
      });
    }
    const survivorPanel = withEdges({
      x: leftCol.x,
      y: survivorY,
      w: leftW,
      h: survivorH,
      headerH: sHeaderH,
      rowGap: sRowGap,
      rowH: sActualRowH,
      rows: survivorRows
    });

    // Right column top: compact horizontal showcase
    const showcaseH = Math.round(clampNum(bodyH * 0.38, 102, 128));
    const previewPad = 10;
    const previewW = rightW < 470 ? 96 : 116;
    const previewH = showcaseH - previewPad * 2;
    const actionW = rightW < 470 ? 116 : 136;
    const actionH = Math.min(44, showcaseH - 36);
    const showcasePanel = withEdges({
      x: rightCol.x,
      y: rightCol.y,
      w: rightW,
      h: showcaseH,
      previewBox: {
        x: rightCol.x + previewPad,
        y: rightCol.y + previewPad,
        w: previewW,
        h: previewH
      },
      actionBtn: {
        x: rightCol.x + rightW - previewPad - actionW,
        y: rightCol.y + Math.round((showcaseH - actionH) / 2),
        w: actionW,
        h: actionH
      },
      infoRect: {
        x: rightCol.x + previewPad + previewW + 10,
        y: rightCol.y + previewPad,
        w: Math.max(80, rightW - previewPad * 2 - previewW - actionW - 20),
        h: showcaseH - previewPad * 2
      }
    });

    // Right column bottom: 2-column x 3-row compact upgrade grid (5 stats + optional summary cell)
    const upgradesY = showcasePanel.y + showcasePanel.h + sectionGap;
    const upgradesH = Math.max(80, bodyTop + bodyH - upgradesY);
    const uHeaderH = upgradesH < 160 ? 22 : 26;
    const uPadX = 8;
    const uPadBot = 6;
    const uColGap = 6;
    const uRowGap = upgradesH < 160 ? 4 : 6;
    const uCols = 2;
    const uRows = 3;
    const cardW = Math.floor((rightW - uPadX * 2 - uColGap) / uCols);
    const availGridH = upgradesH - uHeaderH - uPadBot;
    const cardH = Math.max(24, Math.floor((availGridH - uRowGap * (uRows - 1)) / uRows));

    const upgradeCards = [];
    for (let i = 0; i < upgradeCount; i++) {
      const col = i % uCols;
      const row = Math.floor(i / uCols);
      upgradeCards.push(withEdges({
        x: rightCol.x + uPadX + col * (cardW + uColGap),
        y: upgradesY + uHeaderH + row * (cardH + uRowGap),
        w: cardW,
        h: cardH
      }));
    }
    const summaryCard = withEdges({
      x: rightCol.x + uPadX + 1 * (cardW + uColGap),
      y: upgradesY + uHeaderH + 2 * (cardH + uRowGap),
      w: cardW,
      h: cardH
    });

    const upgradesPanel = withEdges({
      x: rightCol.x,
      y: upgradesY,
      w: rightW,
      h: upgradesH,
      headerH: uHeaderH,
      cols: uCols,
      rows: uRows,
      colGap: uColGap,
      rowGap: uRowGap,
      cardW,
      cardH,
      summaryCard
    });

    return {
      mode,
      safeArea: safe,
      header,
      bodyArea,
      leftCol,
      rightCol,
      weaponList,
      survivorPanel,
      showcasePanel,
      upgradesPanel,
      upgradeCards,
      tabs: null,
      totalContentH: bodyH
    };
  }

  // Classic Desktop (width >= 920 && height >= 540) and Portrait layouts
  const compact = mode === 'portrait' && width < 600;
  const headerH = mode === 'desktop' ? 74 : (compact ? 60 : 68);
  const headerSidePad = compact ? 12 : 24;
  const headerY = safe.top;
  const backSize = compact ? 38 : 42;
  const backBtn = {
    x: safe.left + (compact ? 11 : 17),
    y: headerY + Math.round((headerH - backSize) / 2),
    w: backSize,
    h: backSize
  };
  const coinW = compact ? 96 : 134;
  const coinH = 34;
  const coinPill = {
    x: width - safe.right - headerSidePad - coinW,
    y: headerY + Math.round((headerH - coinH) / 2),
    w: coinW,
    h: coinH
  };
  const survNavW = compact ? 86 : 118;
  const survNavH = 34;
  const survivorNavBtn = {
    x: coinPill.x - (compact ? 8 : 12) - survNavW,
    y: headerY + Math.round((headerH - survNavH) / 2),
    w: survNavW,
    h: survNavH
  };
  const header = withEdges({
    x: safe.left,
    y: headerY,
    w: availW,
    h: headerH,
    backBtn,
    survivorNavBtn,
    coinPill,
    titleX: compact ? backBtn.x + backBtn.w + 8 : safe.left + Math.round(availW / 2),
    titleY: headerY + Math.round(headerH / 2)
  });

  const tabTop = header.y + header.h + (compact ? 10 : 12);
  const tabH = compact ? 36 : 42;
  const tabAreaW = Math.min(availW - (compact ? 20 : 48), 1080);
  const tabGap = compact ? 4 : 6;
  const tabW = Math.floor((tabAreaW - tabGap * (weaponCount - 1)) / weaponCount);
  const actualTabStripW = tabW * weaponCount + tabGap * (weaponCount - 1);
  const tabStartX = Math.round(safe.left + (availW - actualTabStripW) / 2);
  const tabRows = [];
  for (let i = 0; i < weaponCount; i++) {
    tabRows.push({
      x: tabStartX + i * (tabW + tabGap),
      y: tabTop,
      w: tabW,
      h: tabH
    });
  }
  const weaponList = withEdges({
    x: tabStartX,
    y: tabTop,
    w: actualTabStripW,
    h: tabH,
    headerH: 0,
    rowGap: tabGap,
    rowH: tabH,
    rows: tabRows
  });

  const bodyTop = tabTop + tabH + (compact ? 12 : 14);
  const bodyH = Math.max(220, height - safe.bottom - bodyTop - 12);
  const containerW = Math.min(availW - (compact ? 20 : 48), 1080);
  const originX = Math.round(safe.left + (availW - containerW) / 2);
  const bodyArea = withEdges({ x: originX, y: bodyTop, w: containerW, h: bodyH });

  const showcaseH = 248;
  const upgRowH = 58;
  const upgRowGap = 8;
  const upgHeaderH = 40;
  const upgTotalH = upgHeaderH + upgradeCount * (upgRowH + upgRowGap) + 10;
  const survRowH = 52;
  const survRowGap = 8;
  const survHeaderH = 42;
  const survTotalH = survHeaderH + survivorCount * (survRowH + survRowGap) + 10;

  if (mode === 'desktop') {
    const colGap = 18;
    const leftW = Math.floor(containerW * 0.42);
    const rightW = containerW - leftW - colGap;
    const leftCol = withEdges({ x: originX, y: bodyTop, w: leftW, h: Math.max(showcaseH + 14 + survTotalH, upgTotalH) });
    const rightCol = withEdges({ x: originX + leftW + colGap, y: bodyTop, w: rightW, h: Math.max(showcaseH + 14 + survTotalH, upgTotalH) });

    const showcasePanel = withEdges({ x: originX, y: bodyTop, w: leftW, h: showcaseH });
    const survivorY = bodyTop + showcaseH + 14;
    const survivorRows = [];
    for (let i = 0; i < survivorCount; i++) {
      survivorRows.push({
        x: originX + 14,
        y: survivorY + survHeaderH + i * (survRowH + survRowGap),
        w: leftW - 28,
        h: survRowH
      });
    }
    const survivorPanel = withEdges({
      x: originX,
      y: survivorY,
      w: leftW,
      h: survTotalH,
      headerH: survHeaderH,
      rowGap: survRowGap,
      rowH: survRowH,
      rows: survivorRows
    });

    const upgradeCards = [];
    for (let i = 0; i < upgradeCount; i++) {
      upgradeCards.push(withEdges({
        x: rightCol.x + 14,
        y: bodyTop + upgHeaderH + i * (upgRowH + upgRowGap),
        w: rightW - 28,
        h: upgRowH
      }));
    }
    const upgradesPanel = withEdges({
      x: rightCol.x,
      y: bodyTop,
      w: rightW,
      h: upgTotalH,
      headerH: upgHeaderH,
      cols: 1,
      rows: upgradeCount,
      colGap: 0,
      rowGap: upgRowGap,
      cardW: rightW - 28,
      cardH: upgRowH,
      summaryCard: null
    });

    return {
      mode,
      safeArea: safe,
      header,
      bodyArea,
      leftCol,
      rightCol,
      weaponList,
      survivorPanel,
      showcasePanel,
      upgradesPanel,
      upgradeCards,
      tabs: weaponList,
      totalContentH: Math.max(showcaseH + 14 + survTotalH, upgTotalH)
    };
  }

  // Portrait stacked classic layout
  const showcasePanel = withEdges({ x: originX, y: bodyTop, w: containerW, h: showcaseH });
  const upgradesY = bodyTop + showcaseH + 12;
  const upgradeCards = [];
  for (let i = 0; i < upgradeCount; i++) {
    upgradeCards.push(withEdges({
      x: originX + 14,
      y: upgradesY + upgHeaderH + i * (upgRowH + upgRowGap),
      w: containerW - 28,
      h: upgRowH
    }));
  }
  const upgradesPanel = withEdges({
    x: originX,
    y: upgradesY,
    w: containerW,
    h: upgTotalH,
    headerH: upgHeaderH,
    cols: 1,
    rows: upgradeCount,
    colGap: 0,
    rowGap: upgRowGap,
    cardW: containerW - 28,
    cardH: upgRowH,
    summaryCard: null
  });
  const survivorY = upgradesY + upgTotalH + 12;
  const survivorRows = [];
  for (let i = 0; i < survivorCount; i++) {
    survivorRows.push({
      x: originX + 14,
      y: survivorY + survHeaderH + i * (survRowH + survRowGap),
      w: containerW - 28,
      h: survRowH
    });
  }
  const survivorPanel = withEdges({
    x: originX,
    y: survivorY,
    w: containerW,
    h: survTotalH,
    headerH: survHeaderH,
    rowGap: survRowGap,
    rowH: survRowH,
    rows: survivorRows
  });
  const totalContentH = showcaseH + 12 + upgTotalH + 12 + survTotalH;

  return {
    mode,
    safeArea: safe,
    header,
    bodyArea,
    leftCol: withEdges({ x: originX, y: bodyTop, w: containerW, h: totalContentH }),
    rightCol: withEdges({ x: originX, y: bodyTop, w: containerW, h: totalContentH }),
    weaponList,
    survivorPanel,
    showcasePanel,
    upgradesPanel,
    upgradeCards,
    tabs: weaponList,
    totalContentH
  };
}
