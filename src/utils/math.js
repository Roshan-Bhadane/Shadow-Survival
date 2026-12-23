// Pure math, collision resolution, line-of-sight, and responsive layout helpers.

export function clamp(val, min, max) {
  if (!Number.isFinite(val)) return min;
  if (val < min) return min;
  if (val > max) return max;
  return val;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distSq(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
}

export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angleBetween(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

/**
 * Resolves overlap between a circle `{ x, y, r }` and a center-anchored rectangle
 * `{ x, y, w, h, angle? }`.
 * Returns a push vector `{ x, y, hit }` to add to the circle's position so entities
 * slide smoothly around solid map obstacles.
 */
export function circleRectResolve(circle, rect) {
  const cx = circle.x;
  const cy = circle.y;
  const r = circle.r ?? circle.radius ?? 0;
  const hw = rect.w * 0.5;
  const hh = rect.h * 0.5;
  const angle = rect.angle || 0;

  let localX = cx - rect.x;
  let localY = cy - rect.y;
  let cos = 1;
  let sin = 0;

  if (angle !== 0) {
    cos = Math.cos(-angle);
    sin = Math.sin(-angle);
    const rx = localX * cos - localY * sin;
    const ry = localX * sin + localY * cos;
    localX = rx;
    localY = ry;
  }

  const closestX = clamp(localX, -hw, hw);
  const closestY = clamp(localY, -hh, hh);

  const dx = localX - closestX;
  const dy = localY - closestY;
  const dSq = dx * dx + dy * dy;

  if (dSq >= r * r) {
    return { x: 0, y: 0, hit: false };
  }

  let pushLocalX = 0;
  let pushLocalY = 0;

  if (dSq > 1e-8) {
    const d = Math.sqrt(dSq);
    const overlap = r - d;
    pushLocalX = (dx / d) * overlap;
    pushLocalY = (dy / d) * overlap;
  } else {
    // Circle center is inside the rectangle — push out along the shallowest axis.
    const penLeft = hw + localX;
    const penRight = hw - localX;
    const penTop = hh + localY;
    const penBottom = hh - localY;
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);

    if (minPen === penLeft) {
      pushLocalX = -(penLeft + r);
    } else if (minPen === penRight) {
      pushLocalX = penRight + r;
    } else if (minPen === penTop) {
      pushLocalY = -(penTop + r);
    } else {
      pushLocalY = penBottom + r;
    }
  }

  if (angle !== 0) {
    // Rotate push vector back to world space (+angle).
    const wCos = cos;
    const wSin = -sin;
    return {
      x: pushLocalX * wCos - pushLocalY * wSin,
      y: pushLocalX * wSin + pushLocalY * wCos,
      hit: true
    };
  }

  return { x: pushLocalX, y: pushLocalY, hit: true };
}

/**
 * Tests whether line segment `(x1, y1) -> (x2, y2)` intersects center-anchored rectangle
 * `{ x, y, w, h, angle? }` using the slab / Liang-Barsky method.
 */
export function lineIntersectsRect(x1, y1, x2, y2, rect) {
  const hw = rect.w * 0.5;
  const hh = rect.h * 0.5;
  const angle = rect.angle || 0;

  let ax = x1 - rect.x;
  let ay = y1 - rect.y;
  let bx = x2 - rect.x;
  let by = y2 - rect.y;

  if (angle !== 0) {
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const axr = ax * cos - ay * sin;
    const ayr = ax * sin + ay * cos;
    const bxr = bx * cos - by * sin;
    const byr = bx * sin + by * cos;
    ax = axr;
    ay = ayr;
    bx = bxr;
    by = byr;
  }

  const dx = bx - ax;
  const dy = by - ay;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < -hw || ax > hw) return false;
  } else {
    const invD = 1 / dx;
    let t1 = (-hw - ax) * invD;
    let t2 = (hw - ax) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-8) {
    if (ay < -hh || ay > hh) return false;
  } else {
    const invD = 1 / dy;
    let t1 = (-hh - ay) * invD;
    let t2 = (hh - ay) * invD;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax >= 0 && tMin <= 1;
}

/**
 * Computes responsive layout metrics for HUD, menus, and touch controls.
 */
export function computeLayout(w, h) {
  const width = Number.isFinite(w) && w > 0 ? w : 1280;
  const height = Number.isFinite(h) && h > 0 ? h : 720;
  const isPortrait = height > width;
  const minDim = Math.min(width, height);

  let isTouchLikely = false;
  if (typeof globalThis !== 'undefined') {
    const win = globalThis.window;
    const nav = globalThis.navigator;
    const hasTouchEvent = win ? 'ontouchstart' in win : false;
    const hasTouchPoints = nav ? (nav.maxTouchPoints || 0) > 0 : false;
    let coarsePointer = false;
    if (win && typeof win.matchMedia === 'function') {
      try {
        coarsePointer = win.matchMedia('(pointer: coarse)').matches;
      } catch {
        coarsePointer = false;
      }
    }
    isTouchLikely = hasTouchEvent || hasTouchPoints || coarsePointer;
  }

  const baseScale = isPortrait
    ? Math.min(width / 540, height / 900)
    : Math.min(width / 1280, height / 720);

  const uiScale = Number(clamp(baseScale, 0.62, 1.35).toFixed(3));
  const hudPad = Math.round(clamp(minDim * 0.025, 12, 28));

  return {
    width,
    height,
    uiScale,
    isPortrait,
    isTouchLikely,
    hudPad
  };
}
