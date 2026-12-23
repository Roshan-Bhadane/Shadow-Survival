/**
 * Client-side Progressive Web App helper (Phase 15).
 * Safe to import in Node.js test environments (all browser globals guarded).
 */

export const PWA_CACHE_HINT = 'shadow-survival-v15-1';

export const INSTALL_GUIDE_STEPS = [
  'Open Shadow Survival in Google Chrome on Android.',
  'Tap the browser menu (⋮) and select Install App or Add to Home Screen.',
  'Launch Shadow Survival from your home-screen icon for standalone play.',
  'Rotate to landscape orientation for full twin-stick controls.'
];

export const INSTALL_GUIDE_NOTE =
  'Menu labels vary slightly across Android devices and browsers.';

let deferredPrompt = null;
let waitingWorker = null;
let updateReady = false;
let listenersBound = false;
let controllerListenerBound = false;
let reloadingForUpdate = false;
const subscribers = new Set();

function getWindow(win) {
  if (win !== undefined) return win;
  return typeof window !== 'undefined' ? window : null;
}

function getNavigator() {
  return typeof navigator !== 'undefined' ? navigator : null;
}

function isDevBuild() {
  return Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV);
}

function isSupportedOrigin(win) {
  if (!win || !win.location) return false;
  const { protocol, hostname } = win.location;
  if (protocol === 'https:') return true;
  if (protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]')) {
    return true;
  }
  return false;
}

function getInstallSnapshot(win) {
  return {
    canInstall: Boolean(deferredPrompt),
    isStandalone: isStandaloneMode(win),
    updateReady: Boolean(updateReady)
  };
}

function notifySubscribers() {
  const snapshot = getInstallSnapshot();
  for (const cb of subscribers) {
    try {
      cb(snapshot);
    } catch {
      // Never let one subscriber break notification fan-out.
    }
  }
}

function bindWindowInstallEvents() {
  const win = getWindow();
  if (!win || listenersBound) return;
  listenersBound = true;

  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notifySubscribers();
  });

  win.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notifySubscribers();
  });
}

function setWaitingWorker(worker, onUpdateReady) {
  waitingWorker = worker || null;
  updateReady = Boolean(waitingWorker);
  notifySubscribers();
  if (updateReady && typeof onUpdateReady === 'function') {
    onUpdateReady({ applyUpdate: applyServiceWorkerUpdate });
  }
}

/**
 * Returns true if the app is currently running in standalone/fullscreen PWA mode.
 * @param {Window|null|undefined} [win]
 * @returns {boolean}
 */
export function isStandaloneMode(win) {
  const w = getWindow(win);
  if (!w) return false;

  if (typeof w.matchMedia === 'function') {
    try {
      if (w.matchMedia('(display-mode: standalone)').matches) return true;
      if (w.matchMedia('(display-mode: fullscreen)').matches) return true;
    } catch {
      // Ignore unsupported media query errors.
    }
  }

  return Boolean(w.navigator && w.navigator.standalone === true);
}

/**
 * Returns true when a deferred browser install prompt is available to trigger.
 * @returns {boolean}
 */
export function canPromptInstall() {
  return Boolean(deferredPrompt);
}

/**
 * Returns true when a new service worker version is installed and waiting to activate.
 * @returns {boolean}
 */
export function getUpdateReady() {
  return Boolean(updateReady);
}

/**
 * Subscribes to install-prompt, app-installed, and SW update-ready transitions.
 * @param {(state: { canInstall: boolean, isStandalone: boolean, updateReady: boolean }) => void} cb
 * @returns {() => void} Unsubscribe function
 */
export function subscribeInstallState(cb) {
  if (typeof cb !== 'function') return () => {};
  bindWindowInstallEvents();
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

/**
 * Triggers the native browser install prompt if available.
 * @returns {Promise<{ outcome: 'accepted' | 'dismissed' | 'unavailable' }>}
 */
export async function promptInstall() {
  if (!deferredPrompt || typeof deferredPrompt.prompt !== 'function') {
    return { outcome: 'unavailable' };
  }

  const promptEvent = deferredPrompt;
  deferredPrompt = null;

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    const outcome = choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
    notifySubscribers();
    return { outcome };
  } catch {
    notifySubscribers();
    return { outcome: 'dismissed' };
  }
}

/**
 * Tells the waiting service worker to skip waiting and activates it on reload.
 * @returns {boolean} True if a SKIP_WAITING message was sent.
 */
export function applyServiceWorkerUpdate() {
  if (!waitingWorker || typeof waitingWorker.postMessage !== 'function') {
    return false;
  }
  reloadingForUpdate = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

/**
 * Registers the relative-scope service worker (`./sw.js`) on supported origins.
 * Skipped automatically in Vite dev mode or unsupported environments.
 * @param {{ onUpdateReady?: (ctx: { applyUpdate: () => boolean }) => void }} [options]
 * @returns {Promise<{ registration: ServiceWorkerRegistration, applyUpdate: () => boolean } | null>}
 */
export async function registerServiceWorker({ onUpdateReady } = {}) {
  const win = getWindow();
  const nav = getNavigator();
  if (!win || !nav || !nav.serviceWorker || typeof nav.serviceWorker.register !== 'function') {
    return null;
  }

  bindWindowInstallEvents();

  if (isDevBuild() || !isSupportedOrigin(win)) {
    return null;
  }

  if (!controllerListenerBound) {
    controllerListenerBound = true;
    nav.serviceWorker.addEventListener('controllerchange', () => {
      if (!reloadingForUpdate) return;
      reloadingForUpdate = false;
      if (win.location && typeof win.location.reload === 'function') {
        win.location.reload();
      }
    });
  }

  try {
    const registration = await nav.serviceWorker.register('./sw.js', { scope: './' });

    if (registration.waiting && nav.serviceWorker.controller) {
      setWaitingWorker(registration.waiting, onUpdateReady);
    }

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;

      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && nav.serviceWorker.controller) {
          setWaitingWorker(installing, onUpdateReady);
        }
      });
    });

    return {
      registration,
      applyUpdate: applyServiceWorkerUpdate
    };
  } catch {
    return null;
  }
}
