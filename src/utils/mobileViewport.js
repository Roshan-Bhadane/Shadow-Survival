/**
 * Mobile viewport, portrait orientation guard, and fullscreen helpers
 * for SHADOW SURVIVAL.
 *
 * Pure helpers (`isPortraitOrientation`, `shouldBlockPortrait`,
 * `getOrientationGuardCopy`) have zero DOM dependencies so they can be
 * imported and unit-tested directly in Node.
 */

const GUARD_ELEMENT_ID = 'orientation-guard';
const MIN_DESKTOP_PORTRAIT_WIDTH = 520;
const BLOCKED_INPUT_EVENTS = ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'keydown'];

/**
 * Return whether the given viewport dimensions represent a portrait orientation.
 * @param {number} width
 * @param {number} height
 * @returns {boolean}
 */
export function isPortraitOrientation(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && height > width;
}

/**
 * Determine whether gameplay should be blocked by the portrait orientation guard.
 *
 * - Always false for landscape or square viewports (`width >= height`).
 * - Always false for ordinary fine-pointer desktop windows (`width >= 520 && !hasCoarsePointer && !forceTouch`).
 * - True in portrait when the device has a coarse pointer, touch is forced, or width < 520.
 *
 * @param {object} [params]
 * @param {number} params.width
 * @param {number} params.height
 * @param {boolean} [params.hasCoarsePointer=false]
 * @param {boolean} [params.forceTouch=false]
 * @returns {boolean}
 */
export function shouldBlockPortrait({
  width,
  height,
  hasCoarsePointer = false,
  forceTouch = false,
} = {}) {
  if (!isPortraitOrientation(width, height)) {
    return false;
  }
  return Boolean(hasCoarsePointer || forceTouch || width < MIN_DESKTOP_PORTRAIT_WIDTH);
}

/**
 * Canonical copy displayed inside the portrait orientation guard overlay.
 * @returns {{ title: string, subtitle: string }}
 */
export function getOrientationGuardCopy() {
  return {
    title: 'ROTATE YOUR DEVICE',
    subtitle: 'Shadow Survival is designed for landscape gameplay.',
  };
}

/**
 * Check whether the Fullscreen API is supported on the given document.
 * @param {Document | null} [doc]
 * @returns {boolean}
 */
export function isFullscreenSupported(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return false;
  if (doc.fullscreenEnabled || doc.webkitFullscreenEnabled) return true;
  const root = doc.documentElement;
  return Boolean(
    root &&
      (typeof root.requestFullscreen === 'function' ||
        typeof root.webkitRequestFullscreen === 'function')
  );
}

/**
 * Check whether an element is currently in fullscreen mode.
 * @param {Document | null} [doc]
 * @returns {boolean}
 */
export function isFullscreenActive(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return false;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Attempt to enter fullscreen mode and optionally lock screen orientation to landscape.
 * Never throws when unsupported or denied by the browser.
 *
 * @param {Element | null} [targetEl]
 * @param {{ lockLandscape?: boolean }} [opts]
 * @returns {Promise<{ entered: boolean, lockedLandscape: boolean, supported: boolean }>}
 */
export async function requestImmersiveFullscreen(
  targetEl,
  opts = { lockLandscape: true }
) {
  const lockLandscape = opts?.lockLandscape !== false;
  const defaultDoc = typeof document !== 'undefined' ? document : null;
  const el = targetEl || defaultDoc?.documentElement || null;
  const doc = el?.ownerDocument || defaultDoc;

  const hasElementMethod = Boolean(
    el &&
      (typeof el.requestFullscreen === 'function' ||
        typeof el.webkitRequestFullscreen === 'function')
  );
  const supported = hasElementMethod || isFullscreenSupported(doc);

  let entered = isFullscreenActive(doc);

  if (!entered && el && hasElementMethod) {
    try {
      const request =
        typeof el.requestFullscreen === 'function'
          ? el.requestFullscreen()
          : el.webkitRequestFullscreen();
      if (request && typeof request.then === 'function') {
        await request;
      }
      entered = true;
    } catch {
      entered = false;
    }
  }

  let lockedLandscape = false;
  if (lockLandscape) {
    const orientation = typeof screen !== 'undefined' ? screen?.orientation : null;
    if (orientation && typeof orientation.lock === 'function') {
      try {
        await orientation.lock('landscape').then(
          () => {
            lockedLandscape = true;
          },
          () => {
            lockedLandscape = false;
          }
        );
      } catch {
        lockedLandscape = false;
      }
    }
  }

  return {
    entered: Boolean(entered),
    lockedLandscape: Boolean(lockedLandscape),
    supported: Boolean(supported),
  };
}

/**
 * Safely exit fullscreen mode (if active) and unlock screen orientation (if supported).
 * @param {Document | null} [doc]
 * @returns {Promise<boolean>}
 */
export async function exitFullscreen(doc = typeof document !== 'undefined' ? document : null) {
  const unlockOrientation = () => {
    try {
      const orientation = typeof screen !== 'undefined' ? screen?.orientation : null;
      if (orientation && typeof orientation.unlock === 'function') {
        orientation.unlock();
      }
    } catch {
      // Orientation unlock can throw if unsupported or never locked.
    }
  };

  if (!doc) {
    unlockOrientation();
    return false;
  }

  if (!isFullscreenActive(doc)) {
    unlockOrientation();
    return false;
  }

  let exited = false;
  try {
    const exitFn =
      typeof doc.exitFullscreen === 'function'
        ? doc.exitFullscreen.bind(doc)
        : typeof doc.webkitExitFullscreen === 'function'
          ? doc.webkitExitFullscreen.bind(doc)
          : null;

    if (exitFn) {
      const res = exitFn();
      if (res && typeof res.then === 'function') {
        await res;
      }
      exited = true;
    }
  } catch {
    exited = false;
  }

  unlockOrientation();
  return exited;
}

/**
 * Subscribe to standard and WebKit fullscreen change events.
 * @param {(isActive: boolean, event: Event) => void} cb
 * @returns {() => void} Unsubscribe function.
 */
export function subscribeFullscreenChange(cb) {
  if (typeof document === 'undefined' || typeof cb !== 'function') {
    return () => {};
  }

  const handler = (event) => {
    cb(isFullscreenActive(document), event);
  };

  document.addEventListener('fullscreenchange', handler);
  document.addEventListener('webkitfullscreenchange', handler);

  return () => {
    document.removeEventListener('fullscreenchange', handler);
    document.removeEventListener('webkitfullscreenchange', handler);
  };
}

function buildOrientationGuardMarkup() {
  const { title, subtitle } = getOrientationGuardCopy();
  return `
    <div class="ss-orientation-card">
      <div class="ss-rotate-stage" aria-hidden="true">
        <div class="ss-rotate-ring"></div>
        <svg
          class="ss-rotate-icon"
          viewBox="0 0 96 96"
          width="88"
          height="88"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-hidden="true"
        >
          <path
            d="M21 31C26.5 19.5 38.2 12 51.5 12C60.7 12 69.1 15.7 75.2 21.8"
            stroke="#f08c00"
            stroke-width="3"
            stroke-linecap="round"
            stroke-dasharray="4 4"
            opacity="0.85"
          />
          <path
            d="M75.5 14V22.5H67"
            stroke="#ffb347"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <rect
            x="30"
            y="18"
            width="36"
            height="60"
            rx="6"
            fill="#14161b"
            stroke="#e8e6e1"
            stroke-width="2.5"
          />
          <rect
            x="34"
            y="25"
            width="28"
            height="43"
            rx="2"
            fill="#0d0e12"
            stroke="#c92a2a"
            stroke-width="1.25"
            stroke-opacity="0.7"
          />
          <line
            x1="43"
            y1="21.5"
            x2="53"
            y2="21.5"
            stroke="#e8e6e1"
            stroke-width="2"
            stroke-linecap="round"
            opacity="0.7"
          />
          <circle cx="48" cy="73" r="2.1" fill="#ff4d4d" />
          <circle cx="48" cy="46.5" r="7" stroke="#ff4d4d" stroke-width="1.6" opacity="0.9" />
          <line x1="48" y1="36.5" x2="48" y2="41.5" stroke="#ffb347" stroke-width="1.6" stroke-linecap="round" />
          <line x1="48" y1="51.5" x2="48" y2="56.5" stroke="#ffb347" stroke-width="1.6" stroke-linecap="round" />
          <line x1="38" y1="46.5" x2="43" y2="46.5" stroke="#ffb347" stroke-width="1.6" stroke-linecap="round" />
          <line x1="53" y1="46.5" x2="58" y2="46.5" stroke="#ffb347" stroke-width="1.6" stroke-linecap="round" />
          <circle cx="48" cy="46.5" r="1.6" fill="#e8e6e1" />
        </svg>
      </div>
      <h2 class="ss-orientation-title">${title}</h2>
      <p class="ss-orientation-subtitle">${subtitle}</p>
      <div class="ss-orientation-divider" aria-hidden="true"></div>
      <p class="ss-orientation-hint">Landscape mode unlocks full twin-stick combat.</p>
    </div>
  `.trim();
}

/**
 * Install the idempotent `#orientation-guard` overlay and viewport listeners.
 * Blocks all pointer, touch, wheel, and keyboard interaction while visible so
 * nothing leaks into Phaser.
 *
 * @param {object} [options]
 * @param {(blocked: boolean) => void} [options.onBlockedChange]
 * @param {unknown} [options.game]
 * @returns {{ isBlocked: () => boolean, refresh: () => boolean, destroy: () => void }}
 */
export function installOrientationGuard({ onBlockedChange, game } = {}) {
  void game;

  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) {
    return {
      isBlocked: () => false,
      refresh: () => false,
      destroy: () => {},
    };
  }

  let guardEl = document.getElementById(GUARD_ELEMENT_ID);
  if (!guardEl) {
    guardEl = document.createElement('div');
    guardEl.id = GUARD_ELEMENT_ID;
    document.body.appendChild(guardEl);
  }

  guardEl.setAttribute('role', 'dialog');
  guardEl.setAttribute('aria-modal', 'true');
  guardEl.setAttribute('aria-live', 'polite');
  guardEl.setAttribute('aria-hidden', 'true');
  guardEl.innerHTML = buildOrientationGuardMarkup();

  let blocked = false;
  let destroyed = false;

  const coarseMediaQuery =
    typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;

  const interceptOverlayEvent = (event) => {
    if (!blocked) return;
    if (event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    if (typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  };

  const interceptWindowEvent = (event) => {
    if (!blocked) return;
    if (event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    } else if (typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  };

  const evaluate = () => {
    if (destroyed) return blocked;

    const hasCoarsePointer = Boolean(coarseMediaQuery?.matches);
    const nextBlocked = shouldBlockPortrait({
      width: window.innerWidth,
      height: window.innerHeight,
      hasCoarsePointer,
    });

    guardEl.classList.toggle('is-visible', nextBlocked);
    guardEl.setAttribute('aria-hidden', nextBlocked ? 'false' : 'true');

    if (nextBlocked !== blocked) {
      blocked = nextBlocked;
      if (typeof onBlockedChange === 'function') {
        onBlockedChange(blocked);
      }
    }

    return blocked;
  };

  const passiveFalseCapture = { passive: false, capture: true };

  for (const eventName of BLOCKED_INPUT_EVENTS) {
    guardEl.addEventListener(eventName, interceptOverlayEvent, passiveFalseCapture);
    window.addEventListener(eventName, interceptWindowEvent, passiveFalseCapture);
  }

  window.addEventListener('resize', evaluate);
  window.addEventListener('orientationchange', evaluate);
  document.addEventListener('fullscreenchange', evaluate);
  document.addEventListener('webkitfullscreenchange', evaluate);

  const orientation = typeof screen !== 'undefined' ? screen?.orientation : null;
  if (orientation && typeof orientation.addEventListener === 'function') {
    orientation.addEventListener('change', evaluate);
  }

  if (coarseMediaQuery) {
    if (typeof coarseMediaQuery.addEventListener === 'function') {
      coarseMediaQuery.addEventListener('change', evaluate);
    } else if (typeof coarseMediaQuery.addListener === 'function') {
      coarseMediaQuery.addListener(evaluate);
    }
  }

  // Initial synchronous evaluation.
  evaluate();

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;

    for (const eventName of BLOCKED_INPUT_EVENTS) {
      guardEl.removeEventListener(eventName, interceptOverlayEvent, passiveFalseCapture);
      window.removeEventListener(eventName, interceptWindowEvent, passiveFalseCapture);
    }

    window.removeEventListener('resize', evaluate);
    window.removeEventListener('orientationchange', evaluate);
    document.removeEventListener('fullscreenchange', evaluate);
    document.removeEventListener('webkitfullscreenchange', evaluate);

    if (orientation && typeof orientation.removeEventListener === 'function') {
      orientation.removeEventListener('change', evaluate);
    }

    if (coarseMediaQuery) {
      if (typeof coarseMediaQuery.removeEventListener === 'function') {
        coarseMediaQuery.removeEventListener('change', evaluate);
      } else if (typeof coarseMediaQuery.removeListener === 'function') {
        coarseMediaQuery.removeListener(evaluate);
      }
    }

    guardEl.classList.remove('is-visible');
    guardEl.setAttribute('aria-hidden', 'true');
    if (guardEl.parentNode) {
      guardEl.parentNode.removeChild(guardEl);
    }
  };

  return {
    isBlocked: () => blocked,
    refresh: () => evaluate(),
    destroy,
  };
}
