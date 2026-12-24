// Pure mobile control customization schema, persistence, safe-bounds clamping, and layout resolver.
// Zero Phaser dependency so automated Node.js tests verify exact production math directly.

import { BUTTON_HIT_SLOP, computeTwinStickLayout } from '../utils/mobileLayout.js';

export const MOBILE_CONTROLS_STORAGE_KEY = 'shadow_survival_mobile_controls_v1';
export const MOBILE_CONTROLS_VERSION = 1;

export const CONTROL_IDS = ['moveStick', 'aimStick', 'fireIndicator', 'reloadBtn', 'swapBtn', 'scopeBtn', 'abilityBtn'];

export const CONTROL_LIMITS = {
  size: { min: 0.65, max: 1.45, step: 0.05 },
  opacity: { min: 0.2, max: 1.0, step: 0.05 },
  sensitivity: { min: 0.5, max: 1.8, step: 0.05 },
  deadZone: { min: 0.05, max: 0.35, step: 0.01 },
  maxResponse: { min: 0.65, max: 1.0, step: 0.05 },
  fireThreshold: { min: 0.42, max: 0.88, step: 0.02 }
};

export const CONTROL_META = {
  moveStick: {
    label: 'MOVE STICK',
    shortLabel: 'MOVE',
    kind: 'stick',
    configurableFields: ['size', 'opacity', 'sensitivity', 'deadZone', 'maxResponse']
  },
  aimStick: {
    label: 'AIM / FIRE STICK',
    shortLabel: 'AIM',
    kind: 'stick',
    configurableFields: ['size', 'opacity', 'sensitivity', 'deadZone', 'fireThreshold']
  },
  fireIndicator: {
    label: 'AIM / FIRE BADGE',
    shortLabel: 'BADGE',
    kind: 'indicator',
    configurableFields: ['size', 'opacity']
  },
  reloadBtn: {
    label: 'RELOAD BUTTON',
    shortLabel: 'RLD',
    kind: 'button',
    configurableFields: ['size', 'opacity']
  },
  swapBtn: {
    label: 'SWAP BUTTON',
    shortLabel: 'SWAP',
    kind: 'button',
    configurableFields: ['size', 'opacity']
  },
  scopeBtn: {
    label: 'SCOPE / ZOOM BUTTON',
    shortLabel: 'SCOPE',
    kind: 'button',
    configurableFields: ['size', 'opacity']
  },
  abilityBtn: {
    label: 'ABILITY BUTTON',
    shortLabel: 'SKILL',
    kind: 'button',
    configurableFields: ['size', 'opacity']
  }
};

const MIN_NORM_COORD = 0.04;
const MAX_NORM_COORD = 0.96;
const MIN_FIRE_THRESHOLD_GAP = 0.12;
const VIEWPORT_EDGE_PAD = 6;

const DEFAULT_CONFIG = Object.freeze({
  version: MOBILE_CONTROLS_VERSION,
  controls: Object.freeze({
    moveStick: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.9,
      sensitivity: 1.0,
      deadZone: 0.14,
      maxResponse: 1.0
    }),
    aimStick: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.9,
      sensitivity: 1.0,
      deadZone: 0.14,
      fireThreshold: 0.62
    }),
    fireIndicator: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.92
    }),
    reloadBtn: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.9
    }),
    swapBtn: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.9
    }),
    scopeBtn: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.9
    }),
    abilityBtn: Object.freeze({
      x: null,
      y: null,
      size: 1.0,
      opacity: 0.9
    })
  })
});

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function roundToDecimals(val, decimals = 4) {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function sanitizeNumber(raw, fallback, limit) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  const clamped = clamp(raw, limit.min, limit.max);
  return roundToDecimals(clamped, 4);
}

function sanitizeCoord(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return roundToDecimals(clamp(raw, MIN_NORM_COORD, MAX_NORM_COORD), 4);
}

function sanitizeSafeArea(safeArea) {
  return {
    top: typeof safeArea?.top === 'number' && Number.isFinite(safeArea.top) ? Math.max(0, Math.round(safeArea.top)) : 0,
    right: typeof safeArea?.right === 'number' && Number.isFinite(safeArea.right) ? Math.max(0, Math.round(safeArea.right)) : 0,
    bottom: typeof safeArea?.bottom === 'number' && Number.isFinite(safeArea.bottom) ? Math.max(0, Math.round(safeArea.bottom)) : 0,
    left: typeof safeArea?.left === 'number' && Number.isFinite(safeArea.left) ? Math.max(0, Math.round(safeArea.left)) : 0
  };
}

function clampPixelCenter(px, py, width, height, halfW, halfH, safeArea, pad = VIEWPORT_EDGE_PAD) {
  const safe = sanitizeSafeArea(safeArea);
  const minX = safe.left + pad + halfW;
  const maxX = width - safe.right - pad - halfW;
  const minY = safe.top + pad + halfH;
  const maxY = height - safe.bottom - pad - halfH;

  const x = minX <= maxX ? clamp(px, minX, maxX) : (safe.left + (width - safe.right)) / 2;
  const y = minY <= maxY ? clamp(py, minY, maxY) : (safe.top + (height - safe.bottom)) / 2;

  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10
  };
}

function resolveStorage(storage) {
  if (storage === null) return null;
  if (storage !== undefined) return storage;
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function normalizeExtents(radiusOrExtents) {
  if (radiusOrExtents && typeof radiusOrExtents === 'object') {
    const halfW = typeof radiusOrExtents.halfW === 'number' && Number.isFinite(radiusOrExtents.halfW)
      ? Math.max(0, radiusOrExtents.halfW)
      : 0;
    const halfH = typeof radiusOrExtents.halfH === 'number' && Number.isFinite(radiusOrExtents.halfH)
      ? Math.max(0, radiusOrExtents.halfH)
      : halfW;
    return { halfW, halfH };
  }
  const r = typeof radiusOrExtents === 'number' && Number.isFinite(radiusOrExtents)
    ? Math.max(0, radiusOrExtents)
    : 0;
  return { halfW: r, halfH: r };
}

/**
 * Returns a fresh deep clone of the default mobile controls configuration.
 */
export function getDefaultMobileControls() {
  const controls = {};
  for (const id of CONTROL_IDS) {
    controls[id] = { ...DEFAULT_CONFIG.controls[id] };
  }
  return {
    version: MOBILE_CONTROLS_VERSION,
    controls
  };
}

/**
 * Defensively sanitizes any raw/persisted mobile controls object.
 * Handles null, arrays, version mismatch, missing fields, NaN, Infinity,
 * and out-of-range values. Enforces opacity >= 20% and fireThreshold >= deadZone + 0.12.
 */
export function sanitizeMobileControls(raw) {
  const defaults = getDefaultMobileControls();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  // Reject incompatible schema versions cleanly by resetting to defaults
  if (raw.version !== undefined && raw.version !== MOBILE_CONTROLS_VERSION) {
    return defaults;
  }

  const rawControls = raw.controls && typeof raw.controls === 'object' && !Array.isArray(raw.controls)
    ? raw.controls
    : {};

  const out = {};
  for (const id of CONTROL_IDS) {
    const def = defaults.controls[id];
    const src = rawControls[id] && typeof rawControls[id] === 'object' && !Array.isArray(rawControls[id])
      ? rawControls[id]
      : {};

    const entry = {
      x: sanitizeCoord(src.x),
      y: sanitizeCoord(src.y),
      size: sanitizeNumber(src.size, def.size, CONTROL_LIMITS.size),
      opacity: sanitizeNumber(src.opacity, def.opacity, CONTROL_LIMITS.opacity)
    };

    if (id === 'moveStick') {
      entry.sensitivity = sanitizeNumber(src.sensitivity, def.sensitivity, CONTROL_LIMITS.sensitivity);
      entry.deadZone = sanitizeNumber(src.deadZone, def.deadZone, CONTROL_LIMITS.deadZone);
      entry.maxResponse = sanitizeNumber(src.maxResponse, def.maxResponse, CONTROL_LIMITS.maxResponse);
    } else if (id === 'aimStick') {
      entry.sensitivity = sanitizeNumber(src.sensitivity, def.sensitivity, CONTROL_LIMITS.sensitivity);
      entry.deadZone = sanitizeNumber(src.deadZone, def.deadZone, CONTROL_LIMITS.deadZone);
      const rawFire = sanitizeNumber(src.fireThreshold, def.fireThreshold, CONTROL_LIMITS.fireThreshold);
      const minFire = Math.max(CONTROL_LIMITS.fireThreshold.min, entry.deadZone + MIN_FIRE_THRESHOLD_GAP);
      entry.fireThreshold = roundToDecimals(clamp(rawFire, minFire, CONTROL_LIMITS.fireThreshold.max), 4);
    }

    out[id] = entry;
  }

  return {
    version: MOBILE_CONTROLS_VERSION,
    controls: out
  };
}

/**
 * Safely loads mobile controls config from LocalStorage (or provided storage mock).
 */
export function loadMobileControls(storage = undefined) {
  const store = resolveStorage(storage);
  if (!store || typeof store.getItem !== 'function') {
    return getDefaultMobileControls();
  }
  try {
    const raw = store.getItem(MOBILE_CONTROLS_STORAGE_KEY);
    if (!raw || typeof raw !== 'string') {
      return getDefaultMobileControls();
    }
    const parsed = JSON.parse(raw);
    return sanitizeMobileControls(parsed);
  } catch {
    return getDefaultMobileControls();
  }
}

/**
 * Sanitizes and persists mobile controls config to LocalStorage (or provided storage mock).
 * Returns true on success, false if storage is unavailable or write fails.
 */
export function saveMobileControls(cfg, storage = undefined) {
  const store = resolveStorage(storage);
  if (!store || typeof store.setItem !== 'function') {
    return false;
  }
  try {
    const sanitized = sanitizeMobileControls(cfg);
    store.setItem(MOBILE_CONTROLS_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns a new sanitized configuration with only the specified control reset to default.
 */
export function resetControlToDefault(cfg, controlId) {
  const next = sanitizeMobileControls(cfg);
  if (CONTROL_IDS.includes(controlId)) {
    next.controls[controlId] = { ...DEFAULT_CONFIG.controls[controlId] };
  }
  return sanitizeMobileControls(next);
}

/**
 * Returns a fresh default mobile controls configuration for resetting all controls.
 */
export function resetAllMobileControls() {
  return getDefaultMobileControls();
}

/**
 * Converts pixel drag coordinates back to safe-bounds clamped normalized [0..1] fractions.
 * `radius` may be a numeric radius or `{ halfW, halfH }` for rectangular badges.
 */
export function toNormalizedPosition(px, py, width, height, radius = 0, safeArea = null) {
  const w = typeof width === 'number' && Number.isFinite(width) && width > 0 ? width : 1280;
  const h = typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : 720;
  const inX = typeof px === 'number' && Number.isFinite(px) ? px : w / 2;
  const inY = typeof py === 'number' && Number.isFinite(py) ? py : h / 2;
  const { halfW, halfH } = normalizeExtents(radius);

  const clamped = clampPixelCenter(inX, inY, w, h, halfW, halfH, safeArea);
  return {
    x: roundToDecimals(clamp(clamped.x / w, MIN_NORM_COORD, MAX_NORM_COORD), 4),
    y: roundToDecimals(clamp(clamped.y / h, MIN_NORM_COORD, MAX_NORM_COORD), 4)
  };
}

/**
 * Optional gentle alignment snapping to viewport center X/Y and other control centers.
 * Returns `{ x, y, snapX, snapY }` so the editor can draw crisp alignment guide lines.
 */
export function snapControlPosition(px, py, width, height, otherCenters = [], threshold = 10) {
  const inX = typeof px === 'number' && Number.isFinite(px) ? px : 0;
  const inY = typeof py === 'number' && Number.isFinite(py) ? py : 0;
  const thresh = typeof threshold === 'number' && Number.isFinite(threshold) ? Math.max(0, threshold) : 10;

  if (thresh === 0) {
    return { x: inX, y: inY, snapX: null, snapY: null };
  }

  const xTargets = [width / 2];
  const yTargets = [height / 2];

  if (Array.isArray(otherCenters)) {
    for (const c of otherCenters) {
      if (c && typeof c.x === 'number' && Number.isFinite(c.x)) xTargets.push(c.x);
      if (c && typeof c.y === 'number' && Number.isFinite(c.y)) yTargets.push(c.y);
    }
  }

  let bestX = inX;
  let bestDistX = thresh + 0.0001;
  let snapX = null;
  for (const tx of xTargets) {
    const d = Math.abs(inX - tx);
    if (d <= thresh && d < bestDistX) {
      bestDistX = d;
      bestX = tx;
      snapX = tx;
    }
  }

  let bestY = inY;
  let bestDistY = thresh + 0.0001;
  let snapY = null;
  for (const ty of yTargets) {
    const d = Math.abs(inY - ty);
    if (d <= thresh && d < bestDistY) {
      bestDistY = d;
      bestY = ty;
      snapY = ty;
    }
  }

  return {
    x: bestX,
    y: bestY,
    snapX,
    snapY
  };
}

/**
 * Resolves customized mobile control geometry against responsive twin-stick defaults
 * and safe-area bounds so no control can ever be placed offscreen or behind system bars.
 */
export function resolveControlLayout(width, height, safeArea = null, cfg = null) {
  const w = typeof width === 'number' && Number.isFinite(width) && width > 0 ? width : 1280;
  const h = typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : 720;
  const safe = sanitizeSafeArea(safeArea);
  const sanitized = sanitizeMobileControls(cfg);
  const c = sanitized.controls;

  const base = computeTwinStickLayout(w, h, safe);
  const baseBadgeW = Math.max(1, base.badgeBounds.right - base.badgeBounds.left);
  const baseBadgeH = Math.max(1, base.badgeBounds.bottom - base.badgeBounds.top);

  // Move stick
  const moveSize = c.moveStick.size;
  const moveMaxRadius = Math.round(base.leftMaxRadius * moveSize);
  const moveBaseRadius = Math.round(base.leftBaseRadius * moveSize);
  const moveThumbRadius = Math.round(base.thumbRadius * moveSize);
  const moveRawX = c.moveStick.x !== null ? c.moveStick.x * w : base.leftOrigin.x;
  const moveRawY = c.moveStick.y !== null ? c.moveStick.y * h : base.leftOrigin.y;
  const movePos = clampPixelCenter(moveRawX, moveRawY, w, h, moveBaseRadius, moveBaseRadius, safe);
  const moveStick = {
    id: 'moveStick',
    x: movePos.x,
    y: movePos.y,
    radius: moveBaseRadius,
    visualRadius: moveBaseRadius,
    baseRadius: moveBaseRadius,
    maxRadius: moveMaxRadius,
    thumbRadius: moveThumbRadius,
    hitRadius: moveBaseRadius + BUTTON_HIT_SLOP,
    size: moveSize,
    opacity: c.moveStick.opacity,
    isCustom: c.moveStick.x !== null || c.moveStick.y !== null || moveSize !== 1.0
  };

  // Aim / Fire stick
  const aimSize = c.aimStick.size;
  const aimMaxRadius = Math.round(base.rightMaxRadius * aimSize);
  const aimBaseRadius = Math.round(base.rightBaseRadius * aimSize);
  const aimThumbRadius = Math.round(base.thumbRadius * aimSize);
  const aimRawX = c.aimStick.x !== null ? c.aimStick.x * w : base.rightOrigin.x;
  const aimRawY = c.aimStick.y !== null ? c.aimStick.y * h : base.rightOrigin.y;
  const aimPos = clampPixelCenter(aimRawX, aimRawY, w, h, aimBaseRadius, aimBaseRadius, safe);
  const aimStick = {
    id: 'aimStick',
    x: aimPos.x,
    y: aimPos.y,
    radius: aimBaseRadius,
    visualRadius: aimBaseRadius,
    baseRadius: aimBaseRadius,
    maxRadius: aimMaxRadius,
    thumbRadius: aimThumbRadius,
    hitRadius: aimBaseRadius + BUTTON_HIT_SLOP,
    size: aimSize,
    opacity: c.aimStick.opacity,
    isCustom: c.aimStick.x !== null || c.aimStick.y !== null || aimSize !== 1.0
  };

  // Fire mode indicator badge (anchors directly above aim stick when x/y are null)
  const badgeSize = c.fireIndicator.size;
  const badgeW = Math.round(baseBadgeW * badgeSize);
  const badgeH = Math.round(baseBadgeH * badgeSize);
  const badgeDefaultY = aimStick.y - (aimStick.baseRadius + Math.round(badgeH / 2) + 7);
  const badgeRawX = c.fireIndicator.x !== null ? c.fireIndicator.x * w : aimStick.x;
  const badgeRawY = c.fireIndicator.y !== null ? c.fireIndicator.y * h : badgeDefaultY;
  const badgePos = clampPixelCenter(badgeRawX, badgeRawY, w, h, badgeW / 2, badgeH / 2, safe);
  const fireIndicator = {
    id: 'fireIndicator',
    x: badgePos.x,
    y: badgePos.y,
    width: badgeW,
    height: badgeH,
    radius: Math.round(Math.max(badgeW, badgeH) / 2),
    visualRadius: Math.round(Math.max(badgeW, badgeH) / 2),
    baseRadius: Math.round(badgeW / 2),
    maxRadius: Math.round(badgeW / 2),
    hitRadius: Math.max(Math.round(badgeW / 2) + 6, 26),
    size: badgeSize,
    opacity: c.fireIndicator.opacity,
    isCustom: c.fireIndicator.x !== null || c.fireIndicator.y !== null || badgeSize !== 1.0
  };

  // Reload button
  const rldSize = c.reloadBtn.size;
  const rldRadius = Math.round(base.reloadBtn.radius * rldSize);
  const rldRawX = c.reloadBtn.x !== null ? c.reloadBtn.x * w : base.reloadBtn.x;
  const rldRawY = c.reloadBtn.y !== null ? c.reloadBtn.y * h : base.reloadBtn.y;
  const rldPos = clampPixelCenter(rldRawX, rldRawY, w, h, rldRadius, rldRadius, safe);
  const reloadBtn = {
    id: 'reloadBtn',
    x: rldPos.x,
    y: rldPos.y,
    radius: rldRadius,
    visualRadius: rldRadius,
    baseRadius: rldRadius,
    maxRadius: rldRadius,
    hitRadius: rldRadius + BUTTON_HIT_SLOP,
    size: rldSize,
    opacity: c.reloadBtn.opacity,
    isCustom: c.reloadBtn.x !== null || c.reloadBtn.y !== null || rldSize !== 1.0
  };

  // Swap button
  const swapSize = c.swapBtn.size;
  const swapRadius = Math.round(base.swapBtn.radius * swapSize);
  const swapRawX = c.swapBtn.x !== null ? c.swapBtn.x * w : base.swapBtn.x;
  const swapRawY = c.swapBtn.y !== null ? c.swapBtn.y * h : base.swapBtn.y;
  const swapPos = clampPixelCenter(swapRawX, swapRawY, w, h, swapRadius, swapRadius, safe);
  const swapBtn = {
    id: 'swapBtn',
    x: swapPos.x,
    y: swapPos.y,
    radius: swapRadius,
    visualRadius: swapRadius,
    baseRadius: swapRadius,
    maxRadius: swapRadius,
    hitRadius: swapRadius + BUTTON_HIT_SLOP,
    size: swapSize,
    opacity: c.swapBtn.opacity,
    isCustom: c.swapBtn.x !== null || c.swapBtn.y !== null || swapSize !== 1.0
  };

  // Scope / Zoom button (ergonomically clear of sticks, badge, RLD, SWAP, and weapon card)
  const scopeSize = c.scopeBtn.size;
  const scopeRadius = Math.round(base.btnRadius * scopeSize);
  const scopeDefaultX = base.isPortrait
    ? Math.max(
        safe.left + base.btnRadius + 10,
        base.swapBtn.x - base.btnRadius * 2 - BUTTON_HIT_SLOP * 2 - 8
      )
    : Math.max(
        base.leftOrigin.x + base.leftBaseRadius + base.btnRadius + 16,
        base.reloadBtn.x
      );
  const scopeDefaultY = base.isPortrait
    ? base.swapBtn.y
    : Math.max(
        safe.top + base.btnRadius + 68,
        Math.min(
          base.swapBtn.y + 8,
          base.reloadBtn.y - base.btnRadius * 2 - BUTTON_HIT_SLOP * 2 - 12
        )
      );
  const scopeRawX = c.scopeBtn.x !== null ? c.scopeBtn.x * w : scopeDefaultX;
  const scopeRawY = c.scopeBtn.y !== null ? c.scopeBtn.y * h : scopeDefaultY;
  const scopePos = clampPixelCenter(scopeRawX, scopeRawY, w, h, scopeRadius, scopeRadius, safe);
  const scopeBtn = {
    id: 'scopeBtn',
    x: scopePos.x,
    y: scopePos.y,
    radius: scopeRadius,
    visualRadius: scopeRadius,
    baseRadius: scopeRadius,
    maxRadius: scopeRadius,
    hitRadius: scopeRadius + BUTTON_HIT_SLOP,
    size: scopeSize,
    opacity: c.scopeBtn.opacity,
    isCustom: c.scopeBtn.x !== null || c.scopeBtn.y !== null || scopeSize !== 1.0
  };

  // Ability button (ergonomic left-thumb tap cleanly above moveStick, clear of right-side cluster & weapon card)
  const abilitySize = c.abilityBtn.size;
  const abilityRadius = Math.round(base.btnRadius * abilitySize);
  const abilityDefaultX = base.leftOrigin.x;
  const abilityDefaultY = base.isPortrait
    ? Math.max(
        safe.top + base.btnRadius + 96,
        base.leftOrigin.y - base.leftBaseRadius - base.btnRadius - 18
      )
    : Math.max(
        safe.top + base.btnRadius + 68,
        base.leftOrigin.y - base.leftBaseRadius - base.btnRadius - 18
      );
  const abilityRawX = c.abilityBtn.x !== null ? c.abilityBtn.x * w : abilityDefaultX;
  const abilityRawY = c.abilityBtn.y !== null ? c.abilityBtn.y * h : abilityDefaultY;
  const abilityPos = clampPixelCenter(abilityRawX, abilityRawY, w, h, abilityRadius, abilityRadius, safe);
  const abilityBtn = {
    id: 'abilityBtn',
    x: abilityPos.x,
    y: abilityPos.y,
    radius: abilityRadius,
    visualRadius: abilityRadius,
    baseRadius: abilityRadius,
    maxRadius: abilityRadius,
    hitRadius: abilityRadius + BUTTON_HIT_SLOP,
    size: abilitySize,
    opacity: c.abilityBtn.opacity,
    isCustom: c.abilityBtn.x !== null || c.abilityBtn.y !== null || abilitySize !== 1.0
  };

  const badgeBounds = {
    left: fireIndicator.x - badgeW / 2,
    right: fireIndicator.x + badgeW / 2,
    top: fireIndicator.y - badgeH / 2,
    bottom: fireIndicator.y + badgeH / 2
  };

  return {
    ...base,
    width: w,
    height: h,
    safeArea: safe,
    leftMaxRadius: moveStick.maxRadius,
    rightMaxRadius: aimStick.maxRadius,
    leftBaseRadius: moveStick.baseRadius,
    rightBaseRadius: aimStick.baseRadius,
    thumbRadius: moveStick.thumbRadius,
    aimThumbRadius: aimStick.thumbRadius,
    leftOrigin: { x: moveStick.x, y: moveStick.y },
    rightOrigin: { x: aimStick.x, y: aimStick.y },
    badgeCenterY: fireIndicator.y,
    badgeBounds,
    reloadBtn,
    swapBtn,
    scopeBtn,
    abilityBtn,
    reloadHitBounds: {
      left: reloadBtn.x - reloadBtn.hitRadius,
      right: reloadBtn.x + reloadBtn.hitRadius,
      top: reloadBtn.y - reloadBtn.hitRadius,
      bottom: reloadBtn.y + reloadBtn.hitRadius
    },
    swapHitBounds: {
      left: swapBtn.x - swapBtn.hitRadius,
      right: swapBtn.x + swapBtn.hitRadius,
      top: swapBtn.y - swapBtn.hitRadius,
      bottom: swapBtn.y + swapBtn.hitRadius
    },
    scopeHitBounds: {
      left: scopeBtn.x - scopeBtn.hitRadius,
      right: scopeBtn.x + scopeBtn.hitRadius,
      top: scopeBtn.y - scopeBtn.hitRadius,
      bottom: scopeBtn.y + scopeBtn.hitRadius
    },
    abilityHitBounds: {
      left: abilityBtn.x - abilityBtn.hitRadius,
      right: abilityBtn.x + abilityBtn.hitRadius,
      top: abilityBtn.y - abilityBtn.hitRadius,
      bottom: abilityBtn.y + abilityBtn.hitRadius
    },
    controls: {
      moveStick,
      aimStick,
      fireIndicator,
      reloadBtn,
      swapBtn,
      scopeBtn,
      abilityBtn
    },
    moveParams: {
      sensitivity: c.moveStick.sensitivity,
      deadZone: c.moveStick.deadZone,
      maxResponse: c.moveStick.maxResponse
    },
    aimParams: {
      sensitivity: c.aimStick.sensitivity,
      deadZone: c.aimStick.deadZone,
      fireThreshold: c.aimStick.fireThreshold
    }
  };
}
