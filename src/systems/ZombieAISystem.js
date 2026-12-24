import { WORLD } from '../config.js';
import { clamp, distSq } from '../utils/math.js';
import { resolveCircleObstacles, clampToWorld, hasLineOfSight } from './CollisionSystem.js';

/**
 * Updates all active zombies with:
 * - Organic steering toward player (or standoff strafing for ranged Toxic Spitters)
 * - Soft zombie-to-zombie separation so hordes fan out around cover instead of stacking
 * - Tangential wall-slide obstacle avoidance + periodic unstuck jitter
 * - Melee & ranged attack triggers via callbacks
 *
 * callbacks:
 * - onMeleeHit(zombie, damage)
 * - onSpawnEnemyProjectile({ x, y, vx, vy, damage, radius, color, lifeMs, maxDist, isEnemy })
 */
export function updateZombiesAI(zombies, playerPos, obstacles = [], dtSec = 0.016, timeMs = 0, callbacks = {}) {
  const dt = clamp(dtSec || 0, 0, 0.1);
  if (!zombies || zombies.length === 0 || !playerPos) return;

  const activeList = [];
  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (z && z.active) activeList.push(z);
  }

  const count = activeList.length;
  const playerRadius = 18;

  for (let i = 0; i < count; i++) {
    const z = activeList[i];
    const toPX = playerPos.x - z.x;
    const toPY = playerPos.y - z.y;
    const distToPlayer = Math.hypot(toPX, toPY) || 0.001;
    const baseAngle = Math.atan2(toPY, toPX);

    // 1. Soft separation vector from neighboring active zombies
    let sepX = 0;
    let sepY = 0;
    for (let j = 0; j < count; j++) {
      if (i === j) continue;
      const other = activeList[j];
      const minDist = z.radius + other.radius + 6;
      const dx = z.x - other.x;
      const dy = z.y - other.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.0001 && dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        const push = (minDist - d) / minDist;
        sepX += (dx / d) * push;
        sepY += (dy / d) * push;
      }
    }

    // 2. Desired movement direction (ranged keeps standoff distance)
    let moveAngle = baseAngle;
    let speedFactor = 1.0;

    if (z.ranged) {
      const los = hasLineOfSight(z.x, z.y, playerPos.x, playerPos.y, obstacles);
      const preferredMin = 180;
      const preferredMax = 290;

      if (distToPlayer < preferredMin && los) {
        // Back away slightly while strafing
        moveAngle = baseAngle + Math.PI + z.strafeDir * 0.45;
        speedFactor = 0.72;
      } else if (distToPlayer <= preferredMax && los) {
        // Strafe slowly to keep line-of-sight & dodge bullets
        moveAngle = baseAngle + z.strafeDir * (Math.PI * 0.48);
        speedFactor = 0.58;
      }
    }

    // Apply unstuck steering offset when blocked by obstacles
    if (z.jitterTimerMs > 0) {
      moveAngle += z.steerAngle;
    } else {
      z.steerAngle *= Math.exp(-5 * dt);
      moveAngle += z.steerAngle;
    }

    // Combine seek + soft separation
    const seekWeight = 1.0;
    const sepWeight = z.typeId === 'tank' ? 0.6 : 1.15;
    let dirX = Math.cos(moveAngle) * seekWeight + sepX * sepWeight;
    let dirY = Math.sin(moveAngle) * seekWeight + sepY * sepWeight;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen > 0.001) {
      dirX /= dirLen;
      dirY /= dirLen;
    }

    const prevX = z.x;
    const prevY = z.y;
    const moveSpeed = z.speed * speedFactor;

    z.vx = dirX * moveSpeed;
    z.vy = dirY * moveSpeed;
    z.x += z.vx * dt;
    z.y += z.vy * dt;

    // 3. Obstacle collision resolution + tangential wall-slide avoidance
    let colRes = { collided: false, pushX: 0, pushY: 0 };
    if (obstacles && obstacles.length > 0) {
      colRes = resolveCircleObstacles(z, obstacles);
      if (colRes.collided) {
        const pushLen = Math.hypot(colRes.pushX, colRes.pushY);
        if (pushLen > 0.001) {
          const nx = colRes.pushX / pushLen;
          const ny = colRes.pushY / pushLen;
          // Two perpendicular wall tangents; choose the one closer to the player direction
          const t1x = -ny;
          const t1y = nx;
          const t2x = ny;
          const t2y = -nx;
          const dot1 = t1x * toPX + t1y * toPY;
          const dot2 = t2x * toPX + t2y * toPY;
          const chosenX = dot1 >= dot2 ? t1x : t2x;
          const chosenY = dot1 >= dot2 ? t1y : t2y;

          const slideStep = moveSpeed * 0.62 * dt;
          z.x += chosenX * slideStep;
          z.y += chosenY * slideStep;
          resolveCircleObstacles(z, obstacles);
        }
      }
    }

    clampToWorld(z, WORLD.padding);

    // 4. Stuck detection + periodic unstuck angle jitter
    const actualMoved = Math.hypot(z.x - prevX, z.y - prevY);
    const expectedMove = moveSpeed * dt;
    const shouldCheckStuck = !z.ranged || distToPlayer > 220;

    if (shouldCheckStuck && (colRes.collided || actualMoved < expectedMove * 0.28)) {
      z.stuckTimer += dt;
      if (z.stuckTimer >= 0.35 && z.jitterTimerMs <= 0) {
        // Flip side occasionally so zombies don't ping-pong forever
        if (z.stuckTimer > 1.15) {
          z.steerDir *= -1;
          z.stuckTimer = 0.25;
        }
        const jitterRad = (55 + Math.random() * 50) * (Math.PI / 180);
        z.steerAngle = z.steerDir * jitterRad;
        z.jitterTimerMs = 420 + Math.random() * 260;
      }
    } else {
      z.stuckTimer = Math.max(0, z.stuckTimer - dt * 1.6);
    }

    // Smooth facing toward player when close or attacking, otherwise toward travel dir
    z.angle = baseAngle;
    z.lastX = z.x;
    z.lastY = z.y;

    // 5. Attack execution
    if (z.attackTimerMs <= 0) {
      if (z.ranged) {
        if (distToPlayer <= z.attackRange && hasLineOfSight(z.x, z.y, playerPos.x, playerPos.y, obstacles)) {
          z.attackTimerMs = z.attackCooldownMs;
          z.triggerAttackAnim();
          const projSpeed = 295;
          callbacks.onSpawnEnemyProjectile?.({
            x: z.x + Math.cos(baseAngle) * (z.radius * 0.85),
            y: z.y + Math.sin(baseAngle) * (z.radius * 0.85),
            vx: Math.cos(baseAngle) * projSpeed,
            vy: Math.sin(baseAngle) * projSpeed,
            damage: z.damage,
            radius: 7,
            color: 0x94d82d,
            lifeMs: 2200,
            maxDist: z.attackRange + 140,
            isEnemy: true
          });
        }
      } else if (distToPlayer <= z.attackRange + playerRadius * 0.45) {
        z.attackTimerMs = z.attackCooldownMs;
        z.triggerAttackAnim();
        callbacks.onMeleeHit?.(z, z.damage);
      }
    }

    // 6. Sync entity timers, knockback, sprite & HP bar
    z.update(dt, timeMs);
  }
}

/**
 * @deprecated Use findCursorTarget / resolveShootingIntent instead.
 * Selects the best alive enemy target for Auto-Shooting Mode within maxRange.
 * Strongly prefers enemies with unobstructed line-of-sight (via lineIntersectsRect).
 * Returns { x, y, entity, isBoss, dist, hasLOS } or null.
 */
export function findAutoAimTarget(playerPos, zombies = [], boss = null, maxRange = 760, obstacles = []) {
  if (!playerPos) return null;
  const maxRangeSq = maxRange * maxRange;

  let bestVisible = null;
  let bestVisibleDistSq = Infinity;

  let bestOccluded = null;
  let bestOccludedDistSq = Infinity;

  const hasObstacleBlock = (tx, ty) => !hasLineOfSight(playerPos.x, playerPos.y, tx, ty, obstacles);

  const consider = (entity, isBoss) => {
    if (!entity || !entity.active) return;
    const dSq = distSq(playerPos.x, playerPos.y, entity.x, entity.y);
    if (dSq > maxRangeSq) return;

    const blocked = hasObstacleBlock(entity.x, entity.y);
    if (!blocked) {
      if (dSq < bestVisibleDistSq) {
        bestVisibleDistSq = dSq;
        bestVisible = {
          x: entity.x,
          y: entity.y,
          entity,
          isBoss,
          dist: Math.sqrt(dSq),
          hasLOS: true
        };
      }
    } else if (!bestVisible && dSq < bestOccludedDistSq) {
      bestOccludedDistSq = dSq;
      bestOccluded = {
        x: entity.x,
        y: entity.y,
        entity,
        isBoss,
        dist: Math.sqrt(dSq),
        hasLOS: false
      };
    }
  };

  if (zombies) {
    for (let i = 0; i < zombies.length; i++) {
      consider(zombies[i], false);
    }
  }

  if (boss && boss.active) {
    consider(boss, true);
  }

  return bestVisible || bestOccluded;
}

/**
 * Finds the active hovered enemy under the cursor within maxRange and strict unobstructed LOS.
 * Returns { x, y, entity, isBoss, distToCursor, distToPlayer, hasLOS: true } or null.
 */
export function findCursorTarget(
  cursorWorldPos,
  playerPos,
  zombies = [],
  boss = null,
  maxRange = 760,
  obstacles = [],
  hoverPadding = 16
) {
  if (!cursorWorldPos || !playerPos) return null;

  let best = null;
  const maxRangeSq = maxRange * maxRange;

  const consider = (entity, isBoss) => {
    if (!entity || !entity.active) return;

    const playerDistSq = distSq(playerPos.x, playerPos.y, entity.x, entity.y);
    if (playerDistSq > maxRangeSq) return;

    const hitRadius = (entity.radius || 20) + hoverPadding;
    const cursorDistSq = distSq(cursorWorldPos.x, cursorWorldPos.y, entity.x, entity.y);
    if (cursorDistSq > hitRadius * hitRadius) return;

    if (!hasLineOfSight(playerPos.x, playerPos.y, entity.x, entity.y, obstacles)) {
      return;
    }

    const distToCursor = Math.sqrt(cursorDistSq);
    const distToPlayer = Math.sqrt(playerDistSq);

    if (
      !best ||
      distToCursor < best.distToCursor - 1e-9 ||
      (Math.abs(distToCursor - best.distToCursor) <= 1e-9 && distToPlayer < best.distToPlayer)
    ) {
      best = {
        x: entity.x,
        y: entity.y,
        entity,
        isBoss,
        distToCursor,
        distToPlayer,
        hasLOS: true
      };
    }
  };

  if (zombies) {
    for (let i = 0; i < zombies.length; i++) {
      consider(zombies[i], false);
    }
  }

  if (boss && boss.active) {
    consider(boss, true);
  }

  return best;
}

export const DEFAULT_MOBILE_AIM_TOLERANCE_RAD = 0.22; // ~12.6 deg half-angle (~25 deg full cone)

/**
 * Finds the best alive visible enemy aligned with a directional aim ray (used by Mobile AUTO mode).
 * Strictly ignores enemies behind the player, outside `aimToleranceRad`, out of `maxRange`,
 * or occluded by solid obstacles. Never performs proximity-based nearest-enemy targeting.
 * Returns { x, y, entity, isBoss, dist, angleDiff, hasLOS: true } or null.
 */
export function findDirectionalTarget(
  playerPos,
  aimAngle,
  zombies = [],
  boss = null,
  maxRange = 760,
  obstacles = [],
  aimToleranceRad = DEFAULT_MOBILE_AIM_TOLERANCE_RAD
) {
  if (!playerPos || !Number.isFinite(aimAngle)) return null;

  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  const maxRangeSq = maxRange * maxRange;
  const safeTol = Number.isFinite(aimToleranceRad) && aimToleranceRad >= 0
    ? aimToleranceRad
    : DEFAULT_MOBILE_AIM_TOLERANCE_RAD;

  let best = null;

  const consider = (entity, isBoss) => {
    if (!entity || !entity.active) return;

    const dx = entity.x - playerPos.x;
    const dy = entity.y - playerPos.y;
    const dSq = dx * dx + dy * dy;
    if (dSq > maxRangeSq) return;

    const dist = Math.sqrt(dSq);
    const radius = entity.radius || (isBoss ? 44 : 20);
    const dot = dx * dirX + dy * dirY;

    // Never fire at enemies behind the player
    if (dist > radius && dot <= 0) return;

    let aligned = false;
    let angleDiff = 0;
    if (dist <= radius * 0.65) {
      aligned = dot >= -radius * 0.25;
      angleDiff = 0;
    } else {
      const entityAngle = Math.atan2(dy, dx);
      angleDiff = Math.abs(Math.atan2(Math.sin(entityAngle - aimAngle), Math.cos(entityAngle - aimAngle)));
      const angularSize = Math.asin(Math.min(1, radius / Math.max(dist, radius)));
      aligned = angleDiff <= safeTol + angularSize * 0.65;
    }

    if (!aligned) return;

    if (!hasLineOfSight(playerPos.x, playerPos.y, entity.x, entity.y, obstacles)) {
      return;
    }

    if (
      !best ||
      angleDiff < best.angleDiff - 1e-6 ||
      (Math.abs(angleDiff - best.angleDiff) <= 1e-6 && dist < best.dist)
    ) {
      best = {
        x: entity.x,
        y: entity.y,
        entity,
        isBoss,
        dist,
        angleDiff,
        hasLOS: true
      };
    }
  };

  if (zombies) {
    for (let i = 0; i < zombies.length; i++) {
      consider(zombies[i], false);
    }
  }

  if (boss && boss.active) {
    consider(boss, true);
  }

  return best;
}

/**
 * Resolves aim angle, hovered/aligned target, and firing intent for desktop ('auto' / 'manual')
 * and mobile twin-stick control modes without duplicating weapon logic.
 * - Mobile twin-stick 'auto': right joystick aims; automatically fires ONLY while the aim direction
 *   is aligned with a visible valid enemy (no outer ring required, never proximity auto-aim).
 * - Mobile twin-stick 'manual': inner zone aims only, outer zone aims + fires in stick direction.
 * - Desktop 'auto': cursor-targeted automatic fire strictly while hovering a valid enemy.
 * - Desktop 'manual': cursor aims; left mouse button / firePressed fires.
 * Returns { aimAngle, target, wantsFire, canAttemptFire }.
 */
export function resolveShootingIntent({
  shootingMode = 'manual',
  cursorWorldPos = null,
  playerPos = null,
  zombies = [],
  boss = null,
  maxRange = 760,
  obstacles = [],
  mouseDown = false,
  firePressed = false,
  hasAmmo = false,
  isReloading = false,
  hoverPadding = 16,
  aimToleranceRad = DEFAULT_MOBILE_AIM_TOLERANCE_RAD,
  twinStick = null,
  fallbackAngle = 0
} = {}) {
  // Mobile Twin-Stick mode
  if (twinStick && twinStick.active) {
    const aimAngle = twinStick.hasAim ? twinStick.angle : fallbackAngle;
    if (shootingMode === 'auto') {
      const target = twinStick.hasAim
        ? findDirectionalTarget(playerPos, aimAngle, zombies, boss, maxRange, obstacles, aimToleranceRad)
        : null;
      const wantsFire = Boolean(twinStick.hasAim && target);
      const canAttemptFire = wantsFire && Boolean(hasAmmo) && !isReloading;
      return { aimAngle, target, wantsFire, canAttemptFire };
    }
    const wantsFire = Boolean(twinStick.hasAim && twinStick.firing);
    const canAttemptFire = wantsFire && Boolean(hasAmmo) && !isReloading;
    return { aimAngle, target: null, wantsFire, canAttemptFire };
  }

  const aimAngle = cursorWorldPos && playerPos
    ? Math.atan2(cursorWorldPos.y - playerPos.y, cursorWorldPos.x - playerPos.x)
    : fallbackAngle;

  let target = null;
  let wantsFire = false;

  if (shootingMode === 'auto') {
    target = findCursorTarget(cursorWorldPos, playerPos, zombies, boss, maxRange, obstacles, hoverPadding);
    wantsFire = Boolean(target);
  } else {
    target = null;
    wantsFire = Boolean(mouseDown || firePressed);
  }

  const canAttemptFire = wantsFire && Boolean(hasAmmo) && !isReloading;
  return { aimAngle, target, wantsFire, canAttemptFire };
}
