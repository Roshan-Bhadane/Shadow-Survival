// High-DPI display scaling helper for Phaser 3.90.0.
// Keeps logical layout & pointer coordinates in CSS pixels (Phaser.Scale.RESIZE)
// while backing both the WebGL/Canvas framebuffer and Phaser Text textures at
// min(devicePixelRatio, maxDpr) for crisp Android & HiDPI rendering.

export const DEFAULT_MAX_DPR = 2;

/**
 * Returns clamped effective DPR in [1, maxDpr]. Pure & safe in Node tests.
 */
export function getEffectiveDpr(rawDpr = 1, maxDpr = DEFAULT_MAX_DPR) {
  const safeMax = Number.isFinite(maxDpr) && maxDpr >= 1 ? maxDpr : DEFAULT_MAX_DPR;
  const safeRaw = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  return Math.max(1, Math.min(safeMax, safeRaw));
}

/**
 * Computes synchronized CSS display size and physical backing canvas dimensions.
 * Pure & safe in Node tests.
 */
export function computeDpiSizing(cssWidth, cssHeight, rawDpr = 1, maxDpr = DEFAULT_MAX_DPR) {
  const dpr = getEffectiveDpr(rawDpr, maxDpr);
  const w = Math.max(1, Math.round(Number.isFinite(cssWidth) ? cssWidth : 1));
  const h = Math.max(1, Math.round(Number.isFinite(cssHeight) ? cssHeight : 1));
  return {
    dpr,
    cssWidth: w,
    cssHeight: h,
    canvasWidth: Math.max(1, Math.round(w * dpr)),
    canvasHeight: Math.max(1, Math.round(h * dpr))
  };
}

let textFactoryPatched = false;
let activeDprGetter = () => 1;

/**
 * Installs a single central default resolution hook on Phaser's text factory so
 * Text objects rasterize crisply at the effective DPR without sprinkling a
 * `resolution` property onto every text callsite.
 */
export function installTextDprDefault(PhaserLib, getDpr = () => 1) {
  activeDprGetter = typeof getDpr === 'function' ? getDpr : () => 1;
  if (textFactoryPatched) return false;
  const proto = PhaserLib?.GameObjects?.GameObjectFactory?.prototype;
  if (!proto || typeof proto.text !== 'function') return false;

  const origText = proto.text;
  proto.text = function patchedText(x, y, text, style) {
    const nextStyle = style && typeof style === 'object' ? { ...style } : {};
    if (!nextStyle.resolution) {
      nextStyle.resolution = activeDprGetter();
    }
    return origText.call(this, x, y, text, nextStyle);
  };
  textFactoryPatched = true;
  return true;
}

function refreshLiveSceneTextResolution(game, dpr) {
  try {
    const scenes = game?.scene?.scenes;
    if (!Array.isArray(scenes)) return;
    const visit = (list) => {
      if (!Array.isArray(list)) return;
      for (let i = 0; i < list.length; i++) {
        const obj = list[i];
        if (!obj) continue;
        if (obj.type === 'Text' && obj.style && obj.style.resolution !== dpr && typeof obj.setResolution === 'function') {
          obj.setResolution(dpr);
        } else if (Array.isArray(obj.list)) {
          visit(obj.list);
        }
      }
    };
    for (let i = 0; i < scenes.length; i++) {
      visit(scenes[i]?.children?.list);
    }
  } catch {
    // Non-fatal during scene transitions
  }
}

/**
 * Synchronizes backing canvas resolution to capped DPR without altering Phaser's
 * logical CSS-pixel game size, layout coordinates, camera zoom, or pointer math.
 * Avoids redundant canvas reallocations to prevent flicker on mobile transitions.
 */
export function installHighDpiCanvas(game, maxDpr = DEFAULT_MAX_DPR) {
  if (!game || typeof window === 'undefined') {
    return () => {};
  }

  let state = {
    dpr: 1,
    cssWidth: 0,
    cssHeight: 0,
    canvasWidth: 0,
    canvasHeight: 0
  };
  let rendererPatched = false;
  let origResize = null;
  let origSetProj = null;
  let origPushScissor = null;
  let origCanvasResetTransform = null;
  let dprMediaQuery = null;
  let resizeTimer = null;

  const getCurrentSizing = (overrideW, overrideH) => {
    const cssW = overrideW ?? game.scale?.baseSize?.width ?? game.scale?.width ?? window.innerWidth;
    const cssH = overrideH ?? game.scale?.baseSize?.height ?? game.scale?.height ?? window.innerHeight;
    return computeDpiSizing(cssW, cssH, window.devicePixelRatio || 1, maxDpr);
  };

  const patchRenderer = () => {
    const renderer = game.renderer;
    if (!renderer || rendererPatched) return;
    rendererPatched = true;

    const isWebGL = Boolean(renderer.gl);
    if (isWebGL) {
      origResize = renderer.resize.bind(renderer);
      origSetProj = renderer.setProjectionMatrix.bind(renderer);
      origPushScissor = renderer.pushScissor.bind(renderer);

      // Map renderer projection from physical framebuffer coords back to logical CSS coords
      // whenever rendering directly to the default screen framebuffer (not a smaller RT).
      renderer.setProjectionMatrix = function patchedSetProjection(w, h) {
        if (!this.currentFramebuffer && w === state.canvasWidth && h === state.canvasHeight && state.dpr > 1) {
          return origSetProj(state.cssWidth, state.cssHeight);
        }
        return origSetProj(w, h);
      };

      // Scale screen-space camera scissors from logical CSS coords into physical backing pixels.
      renderer.pushScissor = function patchedPushScissor(x, y, w, h, drawingBufferHeight) {
        if (!this.currentFramebuffer && drawingBufferHeight === undefined && state.dpr > 1) {
          const sx = Math.round(x * state.dpr);
          const sy = Math.round(y * state.dpr);
          const sw = Math.round(w * state.dpr);
          const sh = Math.round(h * state.dpr);
          return origPushScissor(sx, sy, sw, sh, drawingBufferHeight);
        }
        return origPushScissor(x, y, w, h, drawingBufferHeight);
      };

      renderer.resize = function patchedWebGLResize(w, h) {
        const next = getCurrentSizing(w, h);
        const canvas = game.canvas;
        const sizeChanged =
          !canvas ||
          canvas.width !== next.canvasWidth ||
          canvas.height !== next.canvasHeight ||
          state.dpr !== next.dpr ||
          state.cssWidth !== next.cssWidth ||
          state.cssHeight !== next.cssHeight;

        state = next;
        if (canvas) {
          if (canvas.width !== next.canvasWidth) canvas.width = next.canvasWidth;
          if (canvas.height !== next.canvasHeight) canvas.height = next.canvasHeight;
          const styleW = `${next.cssWidth}px`;
          const styleH = `${next.cssHeight}px`;
          if (canvas.style.width !== styleW) canvas.style.width = styleW;
          if (canvas.style.height !== styleH) canvas.style.height = styleH;
        }
        if (sizeChanged) {
          origResize(next.canvasWidth, next.canvasHeight);
          if (next.dpr > 1) {
            // Re-apply logical ortho projection after origResize sets physical viewport/scissor
            origSetProj(next.cssWidth, next.cssHeight);
          }
          if (game.scale && typeof game.scale.updateBounds === 'function') {
            game.scale.updateBounds();
            if (game.scale.canvasBounds.width > 0 && game.scale.canvasBounds.height > 0) {
              game.scale.displayScale.set(
                game.scale.baseSize.width / game.scale.canvasBounds.width,
                game.scale.baseSize.height / game.scale.canvasBounds.height
              );
            }
          }
        }
        return this;
      };
    } else if (renderer.gameContext) {
      // Canvas2D fallback renderer
      origResize = renderer.resize.bind(renderer);
      origCanvasResetTransform = typeof renderer.resetTransform === 'function'
        ? renderer.resetTransform.bind(renderer)
        : null;

      renderer.resize = function patchedCanvasResize(w, h) {
        const next = getCurrentSizing(w, h);
        const canvas = game.canvas;
        state = next;
        if (canvas) {
          if (canvas.width !== next.canvasWidth) canvas.width = next.canvasWidth;
          if (canvas.height !== next.canvasHeight) canvas.height = next.canvasHeight;
          const styleW = `${next.cssWidth}px`;
          const styleH = `${next.cssHeight}px`;
          if (canvas.style.width !== styleW) canvas.style.width = styleW;
          if (canvas.style.height !== styleH) canvas.style.height = styleH;
        }
        origResize(next.canvasWidth, next.canvasHeight);
        if (renderer.gameContext && typeof renderer.gameContext.setTransform === 'function') {
          renderer.gameContext.setTransform(next.dpr, 0, 0, next.dpr, 0, 0);
        }
        if (game.scale && typeof game.scale.updateBounds === 'function') {
          game.scale.updateBounds();
        }
      };

      if (origCanvasResetTransform) {
        renderer.resetTransform = function patchedResetTransform() {
          if (renderer.gameContext && typeof renderer.gameContext.setTransform === 'function') {
            renderer.gameContext.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
            return;
          }
          origCanvasResetTransform();
        };
      }
    }
  };

  const applyDpr = (forceTextRefresh = false) => {
    patchRenderer();
    const prevDpr = state.dpr;
    const next = getCurrentSizing();
    const needsCanvasSync =
      next.dpr !== state.dpr ||
      next.cssWidth !== state.cssWidth ||
      next.cssHeight !== state.cssHeight ||
      (game.canvas && (game.canvas.width !== next.canvasWidth || game.canvas.height !== next.canvasHeight));

    if (needsCanvasSync && game.renderer && typeof game.renderer.resize === 'function') {
      game.renderer.resize(next.cssWidth, next.cssHeight);
    }
    if ((forceTextRefresh || prevDpr !== next.dpr) && next.dpr > 0) {
      refreshLiveSceneTextResolution(game, next.dpr);
    }
  };

  const scheduleApplyDpr = () => {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      applyDpr(false);
    }, 90);
  };

  const onScaleResize = (gameSize) => {
    patchRenderer();
    if (game.renderer && typeof game.renderer.resize === 'function') {
      game.renderer.resize(gameSize.width, gameSize.height);
    }
  };

  const watchDprChange = () => {
    if (typeof window.matchMedia !== 'function') return;
    if (dprMediaQuery && typeof dprMediaQuery.removeEventListener === 'function') {
      dprMediaQuery.removeEventListener('change', onDprMediaChange);
    }
    dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    if (dprMediaQuery && typeof dprMediaQuery.addEventListener === 'function') {
      dprMediaQuery.addEventListener('change', onDprMediaChange);
    }
  };

  const onDprMediaChange = () => {
    applyDpr(true);
    watchDprChange();
  };

  if (game.isBooted) {
    applyDpr(false);
  } else {
    game.events?.once?.('ready', () => applyDpr(false));
  }

  game.scale?.on?.('resize', onScaleResize);
  window.addEventListener('orientationchange', scheduleApplyDpr);
  document.addEventListener('fullscreenchange', scheduleApplyDpr);
  document.addEventListener('webkitfullscreenchange', scheduleApplyDpr);
  watchDprChange();

  return () => {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    game.scale?.off?.('resize', onScaleResize);
    window.removeEventListener('orientationchange', scheduleApplyDpr);
    document.removeEventListener('fullscreenchange', scheduleApplyDpr);
    document.removeEventListener('webkitfullscreenchange', scheduleApplyDpr);
    if (dprMediaQuery && typeof dprMediaQuery.removeEventListener === 'function') {
      dprMediaQuery.removeEventListener('change', onDprMediaChange);
    }
  };
}
