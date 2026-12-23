// Pure ES module (zero Phaser imports) implementing Mini Militia-style camera zoom-out.
// Zoom levels represent tactical visibility tiers: 1x = normal, 2x = wider, 3x = tactical, 4x = max.

export const ZOOM_LEVELS = [1, 2, 3, 4];
export const DEFAULT_ZOOM_LEVEL = 1;
export const MIN_ABSOLUTE_CAMERA_ZOOM = 0.44;
export const ZOOM_TRANSITION_MS = 240;

export const TARGET_ZOOM_BY_LEVEL = {
  1: 1.0,
  2: 0.78,
  3: 0.62,
  4: 0.50
};

function normalizeZoomLevel(level) {
  const n = Number(level);
  return ZOOM_LEVELS.includes(n) ? n : DEFAULT_ZOOM_LEVEL;
}

function round4(value) {
  return Math.round(value * 10000) / 10000;
}

function ceil4(value) {
  return Math.ceil(value * 10000) / 10000;
}

function isPositiveFinite(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Returns display label ('1x'..'4x') for a zoom level, normalizing invalid inputs to '1x'.
 */
export function getZoomLabel(level) {
  return `${normalizeZoomLevel(level)}x`;
}

/**
 * Cycles zoom level: 1 -> 2 -> 3 -> 4 -> 1.
 */
export function getNextZoomLevel(level) {
  const current = normalizeZoomLevel(level);
  const idx = ZOOM_LEVELS.indexOf(current);
  return ZOOM_LEVELS[(idx + 1) % ZOOM_LEVELS.length];
}

/**
 * Computes minimum safe Phaser camera zoom so viewport never exposes void outside world bounds.
 */
export function computeWorldMinZoom(vpW, vpH, worldW, worldH) {
  if (
    !isPositiveFinite(vpW) ||
    !isPositiveFinite(vpH) ||
    !isPositiveFinite(worldW) ||
    !isPositiveFinite(worldH)
  ) {
    return 1.0;
  }
  return Math.min(1.0, Math.max(MIN_ABSOLUTE_CAMERA_ZOOM, vpW / worldW, vpH / worldH));
}

/**
 * Computes Phaser camera zoom targets for all four levels ({ 1, 2, 3, 4 }).
 * Uses TARGET_ZOOM_BY_LEVEL directly when worldMinZoom <= 0.50, and otherwise
 * spreads levels monotonically between 1.0 and worldMinZoom (preserving relative step spacing).
 */
export function computeAllZoomTargets(vpW, vpH, worldW, worldH) {
  const worldMinZoom = computeWorldMinZoom(vpW, vpH, worldW, worldH);
  const baseMin = TARGET_ZOOM_BY_LEVEL[4];

  if (worldMinZoom <= baseMin) {
    return {
      1: TARGET_ZOOM_BY_LEVEL[1],
      2: TARGET_ZOOM_BY_LEVEL[2],
      3: TARGET_ZOOM_BY_LEVEL[3],
      4: TARGET_ZOOM_BY_LEVEL[4]
    };
  }

  const safeFloor = Math.min(1.0, ceil4(worldMinZoom));
  const span = 1.0 - safeFloor;
  const baseSpan = 1.0 - baseMin;

  const targets = {};
  let prev = 1.0;
  for (const level of ZOOM_LEVELS) {
    if (level === 1) {
      targets[1] = 1.0;
      prev = 1.0;
    } else if (level === 4) {
      targets[4] = Math.min(prev, safeFloor);
      prev = targets[4];
    } else {
      const progress = (1.0 - TARGET_ZOOM_BY_LEVEL[level]) / baseSpan;
      const raw = 1.0 - progress * span;
      const clamped = Math.min(prev, Math.max(safeFloor, round4(raw)));
      targets[level] = clamped;
      prev = clamped;
    }
  }
  return targets;
}

/**
 * Returns the exact target Phaser camera zoom for a given level and viewport/world size.
 */
export function computeEffectiveZoomForLevel(level, vpW, vpH, worldW, worldH) {
  const normalized = normalizeZoomLevel(level);
  const targets = computeAllZoomTargets(vpW, vpH, worldW, worldH);
  return targets[normalized];
}

/**
 * Clamps any numeric camera zoom value into [worldMinZoom, 1.0].
 */
export function clampZoom(zoom, vpW, vpH, worldW, worldH) {
  const worldMinZoom = computeWorldMinZoom(vpW, vpH, worldW, worldH);
  if (typeof zoom !== 'number' || !Number.isFinite(zoom)) {
    return 1.0;
  }
  return Math.min(1.0, Math.max(worldMinZoom, zoom));
}

/**
 * Stateful controller managing tactical zoom levels and smooth cubic ease-out transitions.
 */
export class CameraZoomController {
  constructor(opts = {}) {
    this.vpW = isPositiveFinite(opts.vpW) ? opts.vpW : 1280;
    this.vpH = isPositiveFinite(opts.vpH) ? opts.vpH : 720;
    this.worldW = isPositiveFinite(opts.worldW) ? opts.worldW : 1920;
    this.worldH = isPositiveFinite(opts.worldH) ? opts.worldH : 1280;
    this.durationMs =
      typeof opts.durationMs === 'number' && Number.isFinite(opts.durationMs) && opts.durationMs >= 0
        ? opts.durationMs
        : ZOOM_TRANSITION_MS;

    this.level = DEFAULT_ZOOM_LEVEL;
    this.currentZoom = 1.0;
    this.targetZoom = 1.0;
    this.startZoom = 1.0;
    this.elapsedMs = 0;
    this.animating = false;
  }

  setViewport(vpW, vpH, worldW, worldH) {
    if (isPositiveFinite(vpW)) this.vpW = vpW;
    if (isPositiveFinite(vpH)) this.vpH = vpH;
    if (isPositiveFinite(worldW)) this.worldW = worldW;
    if (isPositiveFinite(worldH)) this.worldH = worldH;

    this.targetZoom = computeEffectiveZoomForLevel(
      this.level,
      this.vpW,
      this.vpH,
      this.worldW,
      this.worldH
    );
    this.currentZoom = clampZoom(this.currentZoom, this.vpW, this.vpH, this.worldW, this.worldH);
    this.startZoom = clampZoom(this.startZoom, this.vpW, this.vpH, this.worldW, this.worldH);

    if (!this.animating || Math.abs(this.targetZoom - this.currentZoom) < 0.0001) {
      this.currentZoom = this.targetZoom;
      this.startZoom = this.targetZoom;
      this.elapsedMs = 0;
      this.animating = false;
    }

    return this.currentZoom;
  }

  setLevel(level, instant = false) {
    this.level = normalizeZoomLevel(level);
    this.targetZoom = computeEffectiveZoomForLevel(
      this.level,
      this.vpW,
      this.vpH,
      this.worldW,
      this.worldH
    );

    if (instant || this.durationMs <= 0 || Math.abs(this.targetZoom - this.currentZoom) < 0.0001) {
      this.currentZoom = this.targetZoom;
      this.startZoom = this.targetZoom;
      this.elapsedMs = 0;
      this.animating = false;
    } else {
      this.startZoom = this.currentZoom;
      this.elapsedMs = 0;
      this.animating = true;
    }

    return this.level;
  }

  cycleLevel(instant = false) {
    const next = getNextZoomLevel(this.level);
    return this.setLevel(next, instant);
  }

  update(dtMs) {
    if (!this.animating) return this.currentZoom;

    const dt = typeof dtMs === 'number' && Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    this.elapsedMs += dt;

    if (this.elapsedMs >= this.durationMs) {
      this.currentZoom = this.targetZoom;
      this.startZoom = this.targetZoom;
      this.elapsedMs = this.durationMs;
      this.animating = false;
      return this.currentZoom;
    }

    const t = this.elapsedMs / this.durationMs;
    const eased = 1 - Math.pow(1 - t, 3);
    this.currentZoom = this.startZoom + (this.targetZoom - this.startZoom) * eased;
    return this.currentZoom;
  }

  reset() {
    this.level = DEFAULT_ZOOM_LEVEL;
    this.targetZoom = computeEffectiveZoomForLevel(
      this.level,
      this.vpW,
      this.vpH,
      this.worldW,
      this.worldH
    );
    this.currentZoom = this.targetZoom;
    this.startZoom = this.targetZoom;
    this.elapsedMs = 0;
    this.animating = false;
    return this.currentZoom;
  }

  getState() {
    return {
      level: this.level,
      label: getZoomLabel(this.level),
      currentZoom: this.currentZoom,
      targetZoom: this.targetZoom,
      animating: this.animating,
      targets: computeAllZoomTargets(this.vpW, this.vpH, this.worldW, this.worldH)
    };
  }
}
