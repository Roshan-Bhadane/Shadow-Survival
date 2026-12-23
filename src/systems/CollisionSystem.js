import { WORLD } from '../config.js';
import { clamp, distSq, circleRectResolve, lineIntersectsRect } from '../utils/math.js';

/**
 * Normalizes an obstacle rect shape to center-anchored { x, y, w, h, angle? } for math helpers.
 */
function normalizeRect(rect) {
  if (!rect || rect.solid === false) return null;
  if (typeof rect.w === 'number' && typeof rect.h === 'number') {
    return rect;
  }
  if (typeof rect.width === 'number' && typeof rect.height === 'number') {
    return { x: rect.x, y: rect.y, w: rect.width, h: rect.height, angle: rect.angle || 0 };
  }
  return null;
}

/**
 * Fast squared-distance circle-circle overlap check.
 */
export function circlesOverlap(a, b) {
  if (!a || !b) return false;
  const r = (a.radius ?? a.r ?? 0) + (b.radius ?? b.r ?? 0);
  return distSq(a.x, a.y, b.x, b.y) <= r * r;
}

/**
 * Tests segment (x1, y1) -> (x2, y2) against circle (cx, cy, r) by finding the closest
 * normalized parameter t in [0, 1]. Handles degenerate zero-length segments cleanly.
 * Returns { hit: boolean, t: number }.
 */
export function segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r = 0) {
  const radius = Math.max(0, r);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;

  if (lenSq <= 1e-12) {
    return {
      hit: distSq(x1, y1, cx, cy) <= radius * radius,
      t: 0
    };
  }

  const t = clamp(((cx - x1) * dx + (cy - y1) * dy) / lenSq, 0, 1);
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return {
    hit: distSq(px, py, cx, cy) <= radius * radius,
    t
  };
}

/**
 * Resolves a circle entity ({ x, y, radius }) against all solid center-anchored obstacle rects.
 * circleRectResolve returns a push delta vector { x, y, hit } to add to entity position.
 */
export function resolveCircleObstacles(entity, obstacles = []) {
  let collided = false;
  let totalPushX = 0;
  let totalPushY = 0;
  let hitRect = null;

  if (!entity || !obstacles || obstacles.length === 0) {
    return { collided: false, pushX: 0, pushY: 0, hitRect: null };
  }

  for (let i = 0; i < obstacles.length; i++) {
    const rect = normalizeRect(obstacles[i]);
    if (!rect) continue;

    const push = circleRectResolve(entity, rect);
    if (push && push.hit) {
      entity.x += push.x;
      entity.y += push.y;
      collided = true;
      totalPushX += push.x;
      totalPushY += push.y;
      hitRect = rect;
    }
  }

  return { collided, pushX: totalPushX, pushY: totalPushY, hitRect };
}

/**
 * Returns true if segment (x1, y1) -> (x2, y2) does NOT intersect any solid obstacle rect.
 */
export function hasLineOfSight(x1, y1, x2, y2, obstacles = []) {
  if (!obstacles || obstacles.length === 0) return true;
  for (let i = 0; i < obstacles.length; i++) {
    const rect = normalizeRect(obstacles[i]);
    if (!rect) continue;
    if (lineIntersectsRect(x1, y1, x2, y2, rect)) {
      return false;
    }
  }
  return true;
}

/**
 * Keeps an entity inside the playable world bounds.
 */
export function clampToWorld(entity, padding = WORLD.padding) {
  const r = entity.radius ?? 0;
  const minX = padding + r;
  const minY = padding + r;
  const maxX = WORLD.width - padding - r;
  const maxY = WORLD.height - padding - r;
  entity.x = clamp(entity.x, minX, maxX);
  entity.y = clamp(entity.y, minY, maxY);
}
