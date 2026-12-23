// Pure ES module twin-stick input math & multitouch state machine (zero Phaser imports).
import { clamp } from '../utils/math.js';

export const DEFAULT_STICK_CONFIG = {
  leftMaxRadius: 48,
  rightMaxRadius: 54,
  deadZone: 0.14,
  leftDeadZone: 0.14,
  rightDeadZone: 0.14,
  leftSensitivity: 1.0,
  rightSensitivity: 1.0,
  maxResponse: 1.0,
  fireThreshold: 0.62
};

function createIdleLeftState() {
  return {
    x: 0,
    y: 0,
    magnitude: 0,
    active: false,
    angle: 0,
    thumbX: 0,
    thumbY: 0
  };
}

function createIdleRightState() {
  return {
    x: 0,
    y: 0,
    magnitude: 0,
    active: false,
    hasAim: false,
    angle: 0,
    firing: false,
    zone: 'idle',
    thumbX: 0,
    thumbY: 0
  };
}

/**
 * Computes normalized movement stick vector with dead zone and smooth progressive rescaling.
 */
export function computeStickVector(
  dx,
  dy,
  maxRadius,
  deadZone = DEFAULT_STICK_CONFIG.deadZone,
  sensitivity = 1.0,
  maxResponse = 1.0
) {
  if (!Number.isFinite(maxRadius) || maxRadius <= 0) {
    return createIdleLeftState();
  }

  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const dz = clamp(Number.isFinite(deadZone) ? deadZone : DEFAULT_STICK_CONFIG.deadZone, 0, 0.99);
  const sens = clamp(Number.isFinite(sensitivity) ? sensitivity : 1.0, 0.4, 2.0);
  const peak = clamp(Number.isFinite(maxResponse) ? maxResponse : 1.0, 0.5, 1.0);

  const dist = Math.hypot(safeDx, safeDy);
  const angle = dist > 0 ? Math.atan2(safeDy, safeDx) : 0;
  const clampedDist = Math.min(dist, maxRadius);
  const thumbX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
  const thumbY = dist > 0 ? Math.sin(angle) * clampedDist : 0;
  const rawMag = clamp(dist / maxRadius, 0, 1);

  if (rawMag <= dz) {
    return {
      x: 0,
      y: 0,
      magnitude: 0,
      active: false,
      angle: 0,
      thumbX,
      thumbY
    };
  }

  const scaledMag = clamp(((rawMag - dz) / (1 - dz)) * sens, 0, peak);
  return {
    x: Math.cos(angle) * scaledMag,
    y: Math.sin(angle) * scaledMag,
    magnitude: scaledMag,
    active: true,
    angle,
    thumbX,
    thumbY
  };
}

/**
 * Computes right aim/fire twin-stick state using raw clamped magnitude:
 *  - magnitude <= deadZone         -> zone 'idle' (no aim, no fire)
 *  - deadZone < mag < fireThresh   -> zone 'aim'  (aim only, zero shots)
 *  - magnitude >= fireThreshold    -> zone 'fire' (aim + continuous fire)
 */
export function computeAimStickState(
  dx,
  dy,
  maxRadius,
  deadZone = DEFAULT_STICK_CONFIG.deadZone,
  fireThreshold = DEFAULT_STICK_CONFIG.fireThreshold,
  sensitivity = 1.0
) {
  if (!Number.isFinite(maxRadius) || maxRadius <= 0) {
    return createIdleRightState();
  }

  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const dz = clamp(Number.isFinite(deadZone) ? deadZone : DEFAULT_STICK_CONFIG.deadZone, 0, 0.95);
  const ft = clamp(
    Number.isFinite(fireThreshold) ? fireThreshold : DEFAULT_STICK_CONFIG.fireThreshold,
    dz + 0.01,
    1
  );
  const sens = clamp(Number.isFinite(sensitivity) ? sensitivity : 1.0, 0.4, 2.0);

  const dist = Math.hypot(safeDx, safeDy);
  const angle = dist > 0 ? Math.atan2(safeDy, safeDx) : 0;
  const clampedDist = Math.min(dist, maxRadius);
  const thumbX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
  const thumbY = dist > 0 ? Math.sin(angle) * clampedDist : 0;
  const rawMagnitude = clamp(dist / maxRadius, 0, 1);

  if (rawMagnitude <= dz) {
    return {
      x: 0,
      y: 0,
      magnitude: rawMagnitude,
      active: false,
      hasAim: false,
      angle: 0,
      firing: false,
      zone: 'idle',
      thumbX,
      thumbY
    };
  }

  const magnitude = clamp(rawMagnitude * sens, 0, 1);
  const firing = magnitude >= ft;
  return {
    x: Math.cos(angle) * magnitude,
    y: Math.sin(angle) * magnitude,
    magnitude,
    active: true,
    hasAim: true,
    angle,
    firing,
    zone: firing ? 'fire' : 'aim',
    thumbX,
    thumbY
  };
}

/**
 * Independent multi-touch controller for Left (MOVE) and Right (AIM/FIRE) virtual sticks.
 */
export class TwinStickController {
  constructor(config = {}) {
    this.leftMaxRadius = config.leftMaxRadius ?? DEFAULT_STICK_CONFIG.leftMaxRadius;
    this.rightMaxRadius = config.rightMaxRadius ?? DEFAULT_STICK_CONFIG.rightMaxRadius;
    this.deadZone = config.deadZone ?? DEFAULT_STICK_CONFIG.deadZone;
    this.leftDeadZone = config.leftDeadZone ?? this.deadZone;
    this.rightDeadZone = config.rightDeadZone ?? this.deadZone;
    this.leftSensitivity = config.leftSensitivity ?? DEFAULT_STICK_CONFIG.leftSensitivity;
    this.rightSensitivity = config.rightSensitivity ?? DEFAULT_STICK_CONFIG.rightSensitivity;
    this.maxResponse = config.maxResponse ?? DEFAULT_STICK_CONFIG.maxResponse;
    this.fireThreshold = config.fireThreshold ?? DEFAULT_STICK_CONFIG.fireThreshold;

    this.width = config.width ?? 1280;
    this.height = config.height ?? 720;
    this.leftOrigin = config.leftOrigin
      ? { x: config.leftOrigin.x, y: config.leftOrigin.y }
      : { x: 110, y: this.height - 110 };
    this.rightOrigin = config.rightOrigin
      ? { x: config.rightOrigin.x, y: config.rightOrigin.y }
      : { x: this.width - 110, y: this.height - 110 };

    this.enabled = config.enabled !== undefined ? Boolean(config.enabled) : true;
    this.leftPointerId = null;
    this.rightPointerId = null;
    this.lastAimAngle = 0;
    this.leftState = createIdleLeftState();
    this.rightState = createIdleRightState();
  }

  setLayout(layout = {}) {
    if (typeof layout.width === 'number' && Number.isFinite(layout.width)) {
      this.width = layout.width;
    }
    if (typeof layout.height === 'number' && Number.isFinite(layout.height)) {
      this.height = layout.height;
    }
    if (layout.leftOrigin && Number.isFinite(layout.leftOrigin.x) && Number.isFinite(layout.leftOrigin.y)) {
      this.leftOrigin = { x: layout.leftOrigin.x, y: layout.leftOrigin.y };
    }
    if (layout.rightOrigin && Number.isFinite(layout.rightOrigin.x) && Number.isFinite(layout.rightOrigin.y)) {
      this.rightOrigin = { x: layout.rightOrigin.x, y: layout.rightOrigin.y };
    }
    if (typeof layout.leftMaxRadius === 'number' && Number.isFinite(layout.leftMaxRadius)) {
      this.leftMaxRadius = layout.leftMaxRadius;
    }
    if (typeof layout.rightMaxRadius === 'number' && Number.isFinite(layout.rightMaxRadius)) {
      this.rightMaxRadius = layout.rightMaxRadius;
    }
    if (typeof layout.deadZone === 'number' && Number.isFinite(layout.deadZone)) {
      this.deadZone = layout.deadZone;
      if (typeof layout.leftDeadZone !== 'number') this.leftDeadZone = layout.deadZone;
      if (typeof layout.rightDeadZone !== 'number') this.rightDeadZone = layout.deadZone;
    }
    if (typeof layout.leftDeadZone === 'number' && Number.isFinite(layout.leftDeadZone)) {
      this.leftDeadZone = layout.leftDeadZone;
    }
    if (typeof layout.rightDeadZone === 'number' && Number.isFinite(layout.rightDeadZone)) {
      this.rightDeadZone = layout.rightDeadZone;
    }
    if (typeof layout.leftSensitivity === 'number' && Number.isFinite(layout.leftSensitivity)) {
      this.leftSensitivity = layout.leftSensitivity;
    }
    if (typeof layout.rightSensitivity === 'number' && Number.isFinite(layout.rightSensitivity)) {
      this.rightSensitivity = layout.rightSensitivity;
    }
    if (typeof layout.maxResponse === 'number' && Number.isFinite(layout.maxResponse)) {
      this.maxResponse = layout.maxResponse;
    }
    if (typeof layout.fireThreshold === 'number' && Number.isFinite(layout.fireThreshold)) {
      this.fireThreshold = layout.fireThreshold;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.resetAll();
    }
  }

  onPointerDown(pointerId, x, y, isBlocked = false) {
    if (!this.enabled || isBlocked) return null;
    if (pointerId === null || pointerId === undefined) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

    // Never allow the same pointer to own both sticks.
    if (pointerId === this.leftPointerId || pointerId === this.rightPointerId) {
      return null;
    }

    const distRight = Math.hypot(x - this.rightOrigin.x, y - this.rightOrigin.y);
    const distLeft = Math.hypot(x - this.leftOrigin.x, y - this.leftOrigin.y);

    const nearRight = distRight <= this.rightMaxRadius * 2.25;
    const nearLeft = distLeft <= this.leftMaxRadius * 2.3;

    // Require proximity to the joystick origin so accidental mid-screen taps
    // never snap directly into the outer firing zone and fire unexpected shots.
    const canRight = this.rightPointerId === null && nearRight;
    const canLeft = this.leftPointerId === null && nearLeft;

    // If both proximity radii overlap on very narrow screens, pick the closer origin.
    if (canRight && canLeft) {
      if (distLeft < distRight) {
        return this._captureLeft(pointerId, x, y);
      }
      return this._captureRight(pointerId, x, y);
    }
    if (canRight) {
      return this._captureRight(pointerId, x, y);
    }
    if (canLeft) {
      return this._captureLeft(pointerId, x, y);
    }

    return null;
  }

  _captureLeft(pointerId, x, y) {
    this.leftPointerId = pointerId;
    this.leftState = computeStickVector(
      x - this.leftOrigin.x,
      y - this.leftOrigin.y,
      this.leftMaxRadius,
      this.leftDeadZone,
      this.leftSensitivity,
      this.maxResponse
    );
    return 'left';
  }

  _captureRight(pointerId, x, y) {
    this.rightPointerId = pointerId;
    this.rightState = computeAimStickState(
      x - this.rightOrigin.x,
      y - this.rightOrigin.y,
      this.rightMaxRadius,
      this.rightDeadZone,
      this.fireThreshold,
      this.rightSensitivity
    );
    if (this.rightState.hasAim) {
      this.lastAimAngle = this.rightState.angle;
    }
    return 'right';
  }

  onPointerMove(pointerId, x, y) {
    if (!this.enabled || pointerId === null || pointerId === undefined) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

    if (pointerId === this.leftPointerId) {
      this.leftState = computeStickVector(
        x - this.leftOrigin.x,
        y - this.leftOrigin.y,
        this.leftMaxRadius,
        this.leftDeadZone,
        this.leftSensitivity,
        this.maxResponse
      );
      return 'left';
    }

    if (pointerId === this.rightPointerId) {
      this.rightState = computeAimStickState(
        x - this.rightOrigin.x,
        y - this.rightOrigin.y,
        this.rightMaxRadius,
        this.rightDeadZone,
        this.fireThreshold,
        this.rightSensitivity
      );
      if (this.rightState.hasAim) {
        this.lastAimAngle = this.rightState.angle;
      }
      return 'right';
    }

    return null;
  }

  onPointerUp(pointerId) {
    if (pointerId === null || pointerId === undefined) return null;

    if (pointerId === this.leftPointerId) {
      this.leftPointerId = null;
      this.leftState = createIdleLeftState();
      return 'left';
    }

    if (pointerId === this.rightPointerId) {
      this.rightPointerId = null;
      this.rightState = createIdleRightState();
      return 'right';
    }

    return null;
  }

  onPointerCancel(pointerId) {
    return this.onPointerUp(pointerId);
  }

  isConsumingPointer(pointerId) {
    if (pointerId === null || pointerId === undefined) return false;
    return pointerId === this.leftPointerId || pointerId === this.rightPointerId;
  }

  resetAll() {
    this.leftPointerId = null;
    this.rightPointerId = null;
    this.leftState = createIdleLeftState();
    this.rightState = createIdleRightState();
  }

  getMoveVector() {
    return {
      x: this.leftState.x,
      y: this.leftState.y
    };
  }

  getAimState() {
    return {
      active: this.rightPointerId !== null,
      hasAim: this.rightState.hasAim,
      angle: this.rightState.hasAim ? this.rightState.angle : this.lastAimAngle,
      firing: this.rightState.firing,
      zone: this.rightState.zone,
      magnitude: this.rightState.magnitude,
      thumbX: this.rightState.thumbX,
      thumbY: this.rightState.thumbY
    };
  }

  getLeftState() {
    return {
      ...this.leftState,
      active: this.leftPointerId !== null
    };
  }
}
