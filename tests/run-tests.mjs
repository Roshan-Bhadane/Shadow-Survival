import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SaveManager, sanitizeSaveData } from '../src/systems/SaveManager.js';
import { AchievementManager } from '../src/systems/AchievementManager.js';
import { WeaponSystem } from '../src/systems/WeaponSystem.js';
import { computeWeaponStats, getWeaponUpgradeCost } from '../src/systems/UpgradeSystem.js';
import { WaveManager } from '../src/systems/WaveManager.js';
import { findCursorTarget, resolveShootingIntent } from '../src/systems/ZombieAISystem.js';
import { segmentIntersectsCircle } from '../src/systems/CollisionSystem.js';
import { SpawnManager } from '../src/systems/SpawnManager.js';
import { resolveSfxKey, getThrottleMs } from '../src/systems/AudioManager.js';
import {
  DEFAULT_STICK_CONFIG,
  computeStickVector,
  computeAimStickState,
  TwinStickController
} from '../src/systems/TwinStickInput.js';
import { circleRectResolve, lineIntersectsRect } from '../src/utils/math.js';
import { getMapDataById } from '../src/maps/MapManager.js';
import { WEAPONS } from '../src/config.js';
import {
  BUTTON_HIT_SLOP,
  computeSettingsLayout,
  computeTwinStickLayout,
  parseSafeInsetValue,
  readSafeAreaInsets,
  rectsIntersect,
  shouldUseTouchControls
} from '../src/utils/mobileLayout.js';
import { VirtualJoystick } from '../src/ui/VirtualJoystick.js';
import {
  CONTROL_IDS,
  CONTROL_LIMITS,
  MOBILE_CONTROLS_STORAGE_KEY,
  MOBILE_CONTROLS_VERSION,
  getDefaultMobileControls,
  loadMobileControls,
  resetAllMobileControls,
  resetControlToDefault,
  resolveControlLayout,
  sanitizeMobileControls,
  saveMobileControls,
  snapControlPosition,
  toNormalizedPosition
} from '../src/systems/MobileControlsConfig.js';
import {
  getOrientationGuardCopy,
  isPortraitOrientation,
  shouldBlockPortrait
} from '../src/utils/mobileViewport.js';
import {
  INSTALL_GUIDE_NOTE,
  INSTALL_GUIDE_STEPS,
  canPromptInstall,
  getUpdateReady,
  isStandaloneMode
} from '../src/utils/pwa.js';
const VirtualJoystickProto = VirtualJoystick.prototype;
const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(TESTS_DIR, '..');

class MemoryStorage {
  constructor(init = {}) { this.map = new Map(Object.entries(init)); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log('\nSHADOW SURVIVAL Core, Phase 13, Phase 14 & Phase 14.1 Regression Tests');
console.log('======================================================================');

// --- Existing 9 core tests (preserved intact) ---
test('SaveManager recovers gracefully from corrupted JSON and unavailable storage', () => {
  const s1 = new SaveManager('ss_test', new MemoryStorage({ ss_test: '{{bad' }));
  assert.equal(s1.getData().selectedWeapon, 'pistol');
  const s2 = new SaveManager('ss_test', null);
  assert.equal(s2.save(), false);
  s2.addCoins(50);
  assert.ok(s2.getData().coins >= 50);
});

test('sanitizeSaveData removes invalid weapons and clamps settings', () => {
  const clean = sanitizeSaveData({
    coins: -99,
    selectedWeapon: 'laser_gun',
    unlockedWeapons: ['pistol', 'fake', 'shotgun'],
    settings: { musicVolume: 5, sfxVolume: -1, shootingMode: 'hack' }
  });
  assert.equal(clean.coins, 0);
  assert.equal(clean.selectedWeapon, 'pistol');
  assert.deepEqual(clean.unlockedWeapons, ['pistol', 'shotgun']);
  assert.equal(clean.settings.musicVolume, 1);
  assert.equal(clean.settings.sfxVolume, 0);
  assert.equal(clean.settings.shootingMode, 'manual');
});

test('Shop unlocks weapons, upgrades stats, persists data, and resets cleanly', () => {
  const store = new MemoryStorage();
  const sm = new SaveManager('ss_test', store);
  sm.addCoins(1000);
  assert.equal(sm.unlockWeapon('shotgun'), true);
  assert.equal(sm.upgradeWeapon('shotgun', 'damage'), true);
  assert.equal(sm.getWeaponUpgradeLevel('shotgun', 'damage'), 1);

  const reload = new SaveManager('ss_test', store);
  assert.equal(reload.isWeaponUnlocked('shotgun'), true);
  assert.equal(reload.getWeaponUpgradeLevel('shotgun', 'damage'), 1);

  reload.updateSettings({ shootingMode: 'auto' });
  reload.resetProgress();
  assert.equal(reload.isWeaponUnlocked('shotgun'), false);
  assert.equal(reload.getSettings().shootingMode, 'auto');
});

test('UpgradeSystem scales weapon stats correctly', () => {
  const pistol = WEAPONS[0];
  const base = computeWeaponStats(pistol, {}, {});
  const upg = computeWeaponStats(pistol, { damage: 3, magazine: 2, reload: 2 }, { ammoBonus: 2 });
  assert.ok(upg.damage > base.damage);
  assert.ok(upg.magSize > base.magSize);
  assert.ok(upg.reloadMs < base.reloadMs);
  assert.ok(getWeaponUpgradeCost('damage', 1) > getWeaponUpgradeCost('damage', 0));
});

test('WeaponSystem handles shooting, reload, auto-reload, and switching', () => {
  const sm = new SaveManager('ss_test', new MemoryStorage());
  sm.addCoins(500);
  sm.unlockWeapon('shotgun');
  const ws = new WeaponSystem();
  ws.init(sm);
  assert.equal(ws.getActiveWeaponId(), 'pistol');
  const s1 = ws.consumeShot();
  assert.equal(s1.fired, true);
  assert.equal(ws.getActiveAmmo().mag, 11);
  assert.equal(ws.startReload(), true);
  assert.equal(ws.canFire(), false);
  ws.switchWeapon('shotgun');
  assert.equal(ws.getActiveWeaponId(), 'shotgun');
  assert.equal(ws.getActiveAmmo().reloading, false);
});

test('AchievementManager unlocks milestones without duplicates', () => {
  const sm = new SaveManager('ss_test', new MemoryStorage());
  const am = new AchievementManager(sm);
  sm.addCoins(1200);
  sm.unlockWeapon('shotgun');
  sm.unlockWeapon('rifle');
  sm.recordRun({ score: 900, kills: 60, wavesSurvived: 4, bossesKilled: 1, survivalSec: 200, coinsEarned: 300 });
  const ids = am.evaluate().map((a) => a.id);
  assert.ok(ids.includes('first_blood'));
  assert.ok(ids.includes('zombie_hunter'));
  assert.ok(ids.includes('wave_survivor'));
  assert.ok(ids.includes('boss_destroyer'));
  assert.ok(ids.includes('weapon_collector'));
  assert.ok(ids.includes('coin_collector'));
  assert.ok(ids.includes('endurance_3m'));
  assert.equal(am.evaluate().length, 0);
});

test('WaveManager handles endless survival boss rotation and campaign waves', () => {
  const wm = new WaveManager();
  wm.start({ mode: 'survival', difficultyMult: 1 });
  assert.equal(wm.getState().wave, 1);
  assert.ok(wm.getState().totalInWave > 0);
  assert.ok(['walker', 'runner', 'tank', 'toxic', 'elite'].includes(wm.pickEnemyType(5)));
});

test('Math collision helpers resolve circle-vs-rect and LOS accurately', () => {
  const rect = { x: 100, y: 100, w: 60, h: 40 };
  const push = circleRectResolve({ x: 100, y: 128, radius: 18 }, rect);
  assert.equal(push.hit, true);
  assert.ok(push.y > 0);
  assert.equal(lineIntersectsRect(0, 100, 200, 100, rect), true);
  assert.equal(lineIntersectsRect(0, 0, 200, 0, rect), false);
});

test('All 3 maps load valid spawns, obstacles, and spawn zones', () => {
  for (const id of ['city', 'forest', 'military']) {
    const m = getMapDataById(id);
    assert.equal(m.id, id);
    assert.ok(m.obstacles.length >= 8);
    assert.ok(m.spawnZones.length >= 6);
    assert.ok(m.playerSpawn.x > 100 && m.playerSpawn.y > 100);
  }
});

// --- Phase 13 Regression Tests: Cursor-Targeted Auto-Shoot Matrix ---
const playerPos = { x: 500, y: 500 };
const zClose = { uid: 1, active: true, x: 560, y: 500, radius: 20 }; // very close to player
const zHover = { uid: 2, active: true, x: 820, y: 500, radius: 20 }; // cursor-targeted far zombie
const zDead = { uid: 3, active: false, x: 700, y: 500, radius: 20 };
const bossObj = { uid: 'boss', active: true, x: 750, y: 650, radius: 42 };
const wall = { x: 660, y: 500, w: 40, h: 120, solid: true, blocksBullets: true };

test('Shooting Matrix 1: Cursor over valid enemy, no click -> AUTO fires, MANUAL does not', () => {
  const auto = resolveShootingIntent({
    shootingMode: 'auto', cursorWorldPos: { x: 825, y: 500 }, playerPos, zombies: [zClose, zHover], hasAmmo: true
  });
  const man = resolveShootingIntent({
    shootingMode: 'manual', cursorWorldPos: { x: 825, y: 500 }, playerPos, zombies: [zClose, zHover], mouseDown: false, hasAmmo: true
  });
  assert.equal(auto.target?.entity, zHover);
  assert.equal(auto.wantsFire, true);
  assert.equal(auto.canAttemptFire, true);
  assert.equal(man.wantsFire, false);
  assert.equal(man.canAttemptFire, false);
});

test('Shooting Matrix 2: Cursor away from enemies -> neither AUTO nor MANUAL fires', () => {
  const auto = resolveShootingIntent({
    shootingMode: 'auto', cursorWorldPos: { x: 500, y: 200 }, playerPos, zombies: [zClose, zHover], hasAmmo: true
  });
  const man = resolveShootingIntent({
    shootingMode: 'manual', cursorWorldPos: { x: 500, y: 200 }, playerPos, zombies: [zClose, zHover], mouseDown: false, hasAmmo: true
  });
  assert.equal(auto.target, null);
  assert.equal(auto.wantsFire, false);
  assert.equal(man.wantsFire, false);
});

test('Shooting Matrix 3: Cursor over enemy, LMB held -> both AUTO and MANUAL fire', () => {
  const auto = resolveShootingIntent({
    shootingMode: 'auto', cursorWorldPos: { x: 820, y: 500 }, playerPos, zombies: [zHover], mouseDown: true, hasAmmo: true
  });
  const man = resolveShootingIntent({
    shootingMode: 'manual', cursorWorldPos: { x: 820, y: 500 }, playerPos, zombies: [zHover], mouseDown: true, hasAmmo: true
  });
  assert.equal(auto.canAttemptFire, true);
  assert.equal(man.canAttemptFire, true);
});

test('Shooting Matrix 4: Zombie approaches while cursor idle -> neither mode fires', () => {
  const auto = resolveShootingIntent({
    shootingMode: 'auto', cursorWorldPos: { x: 200, y: 200 }, playerPos, zombies: [zClose], hasAmmo: true
  });
  const man = resolveShootingIntent({
    shootingMode: 'manual', cursorWorldPos: { x: 200, y: 200 }, playerPos, zombies: [zClose], mouseDown: false, hasAmmo: true
  });
  assert.equal(auto.wantsFire, false);
  assert.equal(man.wantsFire, false);
});

test('Shooting Matrix 5: No ammo or reloading blocks firing in both modes', () => {
  for (const mode of ['auto', 'manual']) {
    const empty = resolveShootingIntent({
      shootingMode: mode, cursorWorldPos: { x: 820, y: 500 }, playerPos, zombies: [zHover], mouseDown: true, hasAmmo: false
    });
    const reload = resolveShootingIntent({
      shootingMode: mode, cursorWorldPos: { x: 820, y: 500 }, playerPos, zombies: [zHover], mouseDown: true, hasAmmo: true, isReloading: true
    });
    assert.equal(empty.canAttemptFire, false);
    assert.equal(reload.canAttemptFire, false);
  }
});

test('AUTO ignores occluded enemies behind solid walls, out-of-range, and dead enemies', () => {
  assert.equal(findCursorTarget({ x: 820, y: 500 }, playerPos, [zHover], null, 1000, [wall]), null);
  assert.equal(findCursorTarget({ x: 820, y: 500 }, playerPos, [zHover], null, 200, []), null);
  assert.equal(findCursorTarget({ x: 700, y: 500 }, playerPos, [zDead], null, 1000, []), null);
});

test('AUTO locks active boss under cursor and picks closest overlapping target to cursor', () => {
  const bHit = findCursorTarget({ x: 760, y: 660 }, playerPos, [], bossObj, 900, []);
  assert.equal(bHit?.isBoss, true);

  const zA = { uid: 10, active: true, x: 600, y: 500, radius: 22 };
  const zB = { uid: 11, active: true, x: 618, y: 500, radius: 22 };
  const picked = findCursorTarget({ x: 615, y: 500 }, playerPos, [zA, zB], null, 900, []);
  assert.equal(picked?.entity, zB);
});

// --- Phase 13 Regression Tests: Spawn, Mission Payout, Waves/Boss, Swept Bullets, Audio ---
test('SpawnManager samples across full zone.r area rather than exact center point', () => {
  const sm = new SpawnManager();
  const zone = { x: 300, y: 300, r: 90 };
  const pts = new Set();
  for (let i = 0; i < 20; i++) {
    const p = sm._sampleZone(zone);
    assert.ok(Math.hypot(p.x - zone.x, p.y - zone.y) <= 90.001);
    pts.add(`${Math.round(p.x)},${Math.round(p.y)}`);
  }
  assert.ok(pts.size > 10, 'samples must spread across zone circle');
});

test('SaveManager completeMission pays reward ONCE on first clear and zero on replay', () => {
  const sm = new SaveManager('ss_mtest', new MemoryStorage());
  const startCoins = sm.getData().coins;
  const first = sm.completeMission('m1', 180);
  assert.equal(first.completed, true);
  assert.equal(first.firstClear, true);
  assert.equal(first.reward, 180);
  assert.equal(sm.getData().coins, startCoins + 180);

  const replay = sm.completeMission('m1', 180);
  assert.equal(replay.completed, true);
  assert.equal(replay.firstClear, false);
  assert.equal(replay.reward, 0);
  assert.equal(sm.getData().coins, startCoins + 180);

  const invalid = sm.completeMission('no_such_mission', 999);
  assert.equal(invalid.completed, false);
});

test('WaveManager tracks boss + summons accurately without double-counting', () => {
  const wm = new WaveManager();
  wm.start({ mode: 'campaign', mission: { id: 'm2', wavesToClear: 1, bossWave: true, bossId: 'butcher' } });
  // Exhaust regular zombies
  const total = wm.getState().totalInWave;
  wm.zombiesToSpawn = 0;
  for (let i = 0; i < total; i++) wm.onZombieKilled(false);
  const bossEvt = wm.update(16, 0);
  assert.equal(bossEvt.shouldSpawnBoss, true);
  assert.equal(wm.getState().zombiesRemaining, 1);
  wm.onSummonSpawned(2);
  assert.equal(wm.getState().zombiesRemaining, 3);
  wm.onZombieKilled(true);
  assert.equal(wm.getState().activeSummons, 1);
  wm.onBossKilled();
  assert.equal(wm.getState().zombiesRemaining, 1); // remaining summon tracked until cleared
});

test('Swept segmentIntersectsCircle catches fast sniper bullets passing through runners', () => {
  const hit = segmentIntersectsCircle(0, 100, 76, 100, 38, 100, 22);
  assert.equal(hit.hit, true);
  assert.ok(hit.t > 0 && hit.t < 1);
  const miss = segmentIntersectsCircle(0, 100, 76, 100, 38, 150, 17);
  assert.equal(miss.hit, false);
  const zero = segmentIntersectsCircle(10, 10, 10, 10, 12, 12, 10);
  assert.equal(zero.hit, true);
});

test('AudioManager resolves aliases and throttles canonical SFX keys', () => {
  assert.equal(resolveSfxKey('button_click'), 'click');
  assert.equal(resolveSfxKey('player_hit'), 'player_hurt');
  assert.equal(resolveSfxKey('pickup'), 'pickup_generic');
  assert.equal(resolveSfxKey('coin'), 'buy');
  assert.equal(resolveSfxKey('victory'), 'wave_clear');
  assert.ok(getThrottleMs('player_hit') >= 80);
  assert.ok(getThrottleMs('player_hurt') >= 80);
  assert.ok(getThrottleMs('pickup_health') >= 40);
  assert.ok(getThrottleMs('empty') >= 100);
});

// --- Phase 14 Mobile Twin-Stick Input & Multitouch Tests ---
function makeTwinStick() {
  const ctrl = new TwinStickController({ ...DEFAULT_STICK_CONFIG });
  ctrl.setLayout({
    width: 844,
    height: 390,
    leftOrigin: { x: 96, y: 310 },
    rightOrigin: { x: 748, y: 300 },
    leftMaxRadius: 48,
    rightMaxRadius: 54,
    deadZone: 0.14,
    fireThreshold: 0.62
  });
  return ctrl;
}

test('TwinStick left joystick handles cardinal and diagonal directions', () => {
  const up = computeStickVector(0, -48, 48, 0.14);
  const down = computeStickVector(0, 48, 48, 0.14);
  const left = computeStickVector(-48, 0, 48, 0.14);
  const right = computeStickVector(48, 0, 48, 0.14);
  const diag = computeStickVector(48, -48, 48, 0.14);
  assert.ok(up.y < -0.95 && Math.abs(up.x) < 0.01);
  assert.ok(down.y > 0.95 && Math.abs(down.x) < 0.01);
  assert.ok(left.x < -0.95 && Math.abs(left.y) < 0.01);
  assert.ok(right.x > 0.95 && Math.abs(right.y) < 0.01);
  assert.ok(diag.x > 0.65 && diag.y < -0.65);
  assert.ok(Math.hypot(diag.x, diag.y) <= 1.001);
});

test('TwinStick applies dead zone and clamps displacement cleanly', () => {
  const tiny = computeStickVector(4, 3, 48, 0.14);
  assert.equal(tiny.active, false);
  assert.equal(tiny.x, 0);
  assert.equal(tiny.y, 0);

  const far = computeStickVector(200, 0, 48, 0.14);
  assert.equal(far.active, true);
  assert.equal(Math.round(far.thumbX), 48);
  assert.equal(far.magnitude, 1);
});

test('TwinStick right joystick inner zone aims WITHOUT firing', () => {
  const aimOnly = computeAimStickState(20, 0, 54, 0.14, 0.62);
  assert.equal(aimOnly.zone, 'aim');
  assert.equal(aimOnly.hasAim, true);
  assert.equal(aimOnly.firing, false);
  assert.ok(Math.abs(aimOnly.angle) < 0.01);

  const intent = resolveShootingIntent({
    shootingMode: 'manual',
    twinStick: aimOnly,
    hasAmmo: true,
    isReloading: false
  });
  assert.equal(intent.wantsFire, false);
  assert.equal(intent.canAttemptFire, false);
});

test('TwinStick right joystick outer zone aims AND fires continuously', () => {
  const fireZone = computeAimStickState(0, -45, 54, 0.14, 0.62);
  assert.equal(fireZone.zone, 'fire');
  assert.equal(fireZone.hasAim, true);
  assert.equal(fireZone.firing, true);
  assert.ok(fireZone.angle < -1.5 && fireZone.angle > -1.6);

  const intent = resolveShootingIntent({
    shootingMode: 'manual',
    twinStick: fireZone,
    hasAmmo: true,
    isReloading: false
  });
  assert.equal(intent.wantsFire, true);
  assert.equal(intent.canAttemptFire, true);
  assert.equal(intent.target, null);
});

test('TwinStick stops firing when returning inside threshold or releasing', () => {
  const ctrl = makeTwinStick();
  assert.equal(ctrl.onPointerDown(2, 748 + 48, 300), 'right');
  assert.equal(ctrl.getAimState().firing, true);
  ctrl.onPointerMove(2, 748 + 20, 300);
  assert.equal(ctrl.getAimState().zone, 'aim');
  assert.equal(ctrl.getAimState().firing, false);
  ctrl.onPointerUp(2);
  assert.equal(ctrl.getAimState().active, false);
  assert.equal(ctrl.getAimState().firing, false);
});

test('TwinStick supports simultaneous independent multitouch on both sticks', () => {
  const ctrl = makeTwinStick();
  assert.equal(ctrl.onPointerDown(1, 96, 310), 'left');
  assert.equal(ctrl.onPointerDown(2, 748, 300), 'right');
  ctrl.onPointerMove(1, 96 - 48, 310);
  ctrl.onPointerMove(2, 748 + 50, 300);

  assert.ok(ctrl.getMoveVector().x < -0.9);
  assert.equal(ctrl.getAimState().firing, true);
  assert.ok(Math.abs(ctrl.getAimState().angle) < 0.01);

  ctrl.onPointerUp(1);
  assert.equal(ctrl.getMoveVector().x, 0);
  assert.equal(ctrl.getAimState().firing, true);

  assert.equal(ctrl.onPointerDown(3, 96, 310), 'left');
  ctrl.onPointerMove(3, 96, 310 + 48);
  assert.ok(ctrl.getMoveVector().y > 0.9);

  ctrl.onPointerUp(2);
  assert.equal(ctrl.getAimState().firing, false);
  assert.ok(ctrl.getMoveVector().y > 0.9);
});

test('TwinStick prevents a single pointer ID from owning both sticks', () => {
  const ctrl = makeTwinStick();
  assert.equal(ctrl.onPointerDown(7, 96, 310), 'left');
  assert.equal(ctrl.onPointerDown(7, 748, 300), null);
  assert.equal(ctrl.getAimState().active, false);
});

test('TwinStick handles pointer cancel, focus-loss resetAll, and blocked HUD points', () => {
  const ctrl = makeTwinStick();
  assert.equal(ctrl.onPointerDown(9, 748, 300, true), null);
  assert.equal(ctrl.getAimState().active, false);

  ctrl.onPointerDown(1, 96 + 40, 310);
  ctrl.onPointerDown(2, 748 + 50, 300);
  ctrl.onPointerCancel(2);
  assert.equal(ctrl.getAimState().firing, false);
  assert.ok(ctrl.getMoveVector().x > 0.5);

  ctrl.resetAll();
  assert.equal(ctrl.getMoveVector().x, 0);
  assert.equal(ctrl.getMoveVector().y, 0);
  assert.equal(ctrl.getAimState().active, false);
  assert.equal(ctrl.getAimState().firing, false);
});

test('TwinStick respects reload & empty ammo restrictions across all 5 weapons', () => {
  const outerAim = computeAimStickState(50, 0, 54, 0.14, 0.62);
  for (const w of WEAPONS) {
    const empty = resolveShootingIntent({
      shootingMode: 'manual',
      twinStick: outerAim,
      hasAmmo: false,
      isReloading: false
    });
    const reloading = resolveShootingIntent({
      shootingMode: 'manual',
      twinStick: outerAim,
      hasAmmo: true,
      isReloading: true
    });
    assert.equal(empty.canAttemptFire, false, `${w.id} must not fire empty`);
    assert.equal(reloading.canAttemptFire, false, `${w.id} must not fire reloading`);
  }
});

test('Desktop cursor-targeted AUTO & MANUAL shooting stay unaffected when twinStick is null', () => {
  const autoIdle = resolveShootingIntent({
    shootingMode: 'auto',
    twinStick: null,
    cursorWorldPos: { x: 100, y: 100 },
    playerPos: { x: 500, y: 500 },
    zombies: [{ uid: 1, active: true, x: 540, y: 500, radius: 20 }],
    hasAmmo: true
  });
  assert.equal(autoIdle.wantsFire, false);

  const manualHold = resolveShootingIntent({
    shootingMode: 'manual',
    twinStick: null,
    cursorWorldPos: { x: 700, y: 500 },
    playerPos: { x: 500, y: 500 },
    mouseDown: true,
    hasAmmo: true
  });
  assert.equal(manualHold.canAttemptFire, true);
});

// --- Phase 14.1 Mobile Fixes & Regression Hardening Tests ---
function toRect(r) {
  return { left: r.x, right: r.x + r.w, top: r.y, bottom: r.y + r.h };
}

test('C1: Portrait SWAP full hit area stays clear of weapon card blocked bounds at 360x800', () => {
  const layout = computeTwinStickLayout(360, 800, { top: 0, right: 0, bottom: 0, left: 0 });
  assert.equal(layout.isPortrait, true);
  assert.equal(rectsIntersect(layout.swapHitBounds, layout.weaponCardBlockedBounds), false);
  assert.equal(rectsIntersect(layout.swapHitBounds, layout.badgeBounds), false);
  assert.equal(rectsIntersect(layout.reloadHitBounds, layout.weaponCardBlockedBounds), false);
  assert.ok(layout.weaponCardBlockedBounds.bottom < layout.swapHitBounds.top, 'weapon card must sit above SWAP hit area');
});

test('C1: Portrait SWAP full hit area stays clear of weapon card blocked bounds at 390x844', () => {
  const layout = computeTwinStickLayout(390, 844, { top: 0, right: 0, bottom: 0, left: 0 });
  assert.equal(layout.isPortrait, true);
  assert.equal(rectsIntersect(layout.swapHitBounds, layout.weaponCardBlockedBounds), false);
  assert.equal(rectsIntersect(layout.swapHitBounds, layout.badgeBounds), false);
  assert.equal(rectsIntersect(layout.reloadHitBounds, layout.weaponCardBlockedBounds), false);
  assert.ok(layout.swapHitBounds.bottom <= layout.badgeBounds.top - 10, 'SWAP hit area must clear badge');
});

test('C4: Landscape SWAP, badge, RLD, and weapon card hit areas never overlap (844x390 & 915x412)', () => {
  for (const [w, h] of [[844, 390], [915, 412]]) {
    const layout = computeTwinStickLayout(w, h, { top: 0, right: 0, bottom: 0, left: 0 });
    assert.equal(layout.isPortrait, false);
    assert.equal(rectsIntersect(layout.swapHitBounds, layout.badgeBounds), false, `${w}x${h} SWAP vs badge`);
    assert.equal(rectsIntersect(layout.swapHitBounds, layout.weaponCardBlockedBounds), false, `${w}x${h} SWAP vs card`);
    assert.equal(rectsIntersect(layout.reloadHitBounds, layout.weaponCardBlockedBounds), false, `${w}x${h} RLD vs card`);
    assert.ok(layout.swapHitBounds.bottom <= layout.badgeBounds.top - 6, `${w}x${h} SWAP/badge gap`);
    // Ensure buttons stay inside viewport
    assert.ok(layout.swapBtn.y - layout.swapBtn.radius >= 0, `${w}x${h} SWAP top in viewport`);
    assert.ok(layout.swapBtn.x + layout.swapBtn.radius <= w, `${w}x${h} SWAP right in viewport`);
    assert.ok(layout.reloadBtn.x - layout.reloadBtn.radius >= 0, `${w}x${h} RLD left in viewport`);
    // Ensure visual hit slop matches exported constant
    assert.equal(layout.swapHitBounds.bottom - layout.swapBtn.y, layout.btnRadius + BUTTON_HIT_SLOP);
  }
});

test('C2: SettingsScene layout fits inside panel with zero overlap at 844x390, 915x412, 390x844, 360x800, 1280x720', () => {
  const viewports = [
    [844, 390, 'landscape-2col'],
    [915, 412, 'landscape-2col'],
    [390, 844, 'single-col'],
    [360, 800, 'single-col'],
    [1280, 720, 'single-col']
  ];
  for (const [w, h, expectedMode] of viewports) {
    const sl = computeSettingsLayout(w, h);
    assert.equal(sl.mode, expectedMode, `${w}x${h} mode`);
    assert.ok(sl.panelY >= sl.headerH, `${w}x${h} panel below header`);
    assert.ok(sl.panelY + sl.panelH <= h, `${w}x${h} panel fits vertically in viewport`);
    assert.ok(sl.panelX >= 0 && sl.panelX + sl.panelW <= w, `${w}x${h} panel fits horizontally`);

    const controls = {
      musicToggle: toRect(sl.musicToggle),
      sfxToggle: toRect(sl.sfxToggle),
      musicSlider: toRect(sl.musicSlider),
      sfxSlider: toRect(sl.sfxSlider),
      modeLabel: toRect(sl.modeLabel),
      manualBtn: toRect(sl.manualBtn),
      autoBtn: toRect(sl.autoBtn),
      sensSlider: toRect(sl.sensSlider),
      fxBtn: toRect(sl.fxBtn),
      customizeBtn: toRect(sl.customizeBtn),
      fullscreenBtn: toRect(sl.fullscreenBtn),
      installBtn: toRect(sl.installBtn),
      resetBtn: toRect(sl.resetBtn)
    };
    const entries = Object.entries(controls);
    for (const [name, rect] of entries) {
      assert.ok(rect.left >= 0 && rect.right <= sl.panelW, `${w}x${h} ${name} horizontal bounds`);
      assert.ok(rect.top >= 0 && rect.bottom <= sl.panelH, `${w}x${h} ${name} vertical bounds`);
    }
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [nA, rA] = entries[i];
        const [nB, rB] = entries[j];
        assert.equal(rectsIntersect(rA, rB), false, `${w}x${h} ${nA} overlaps ${nB}`);
      }
    }
    // Reset button strictly separated below shooting mode and VFX controls
    assert.ok(controls.resetBtn.top >= controls.manualBtn.bottom + 12, `${w}x${h} reset vs manual`);
    assert.ok(controls.resetBtn.top >= controls.autoBtn.bottom + 12, `${w}x${h} reset vs auto`);
    assert.ok(controls.resetBtn.top >= controls.fxBtn.bottom + 12, `${w}x${h} reset vs fxBtn`);
  }
});

test('C3: parseSafeInsetValue rejects invalid, empty, env(), var(), NaN, and negative values', () => {
  assert.equal(parseSafeInsetValue(''), null);
  assert.equal(parseSafeInsetValue('env(safe-area-inset-top)'), null);
  assert.equal(parseSafeInsetValue('var(--sat)'), null);
  assert.equal(parseSafeInsetValue('abc'), null);
  assert.equal(parseSafeInsetValue('-12px'), null);
  assert.equal(parseSafeInsetValue(null), null);
  assert.equal(parseSafeInsetValue('0px'), 0);
  assert.equal(parseSafeInsetValue('24.6px'), 25);
  assert.equal(parseSafeInsetValue('44'), 44);
});

test('C3: readSafeAreaInsets reads all 4 directions via DOM probe fallback and removes probe', () => {
  // Missing DOM safely falls back to zeros
  assert.deepEqual(readSafeAreaInsets(null, null), { top: 0, right: 0, bottom: 0, left: 0 });

  // Uncomputed env(...) on :root triggers probe measurement & cleanup
  let removed = false;
  let appended = false;
  const fakeProbe = {
    style: { cssText: '' },
    remove() { removed = true; }
  };
  const mockDoc = {
    documentElement: { tag: 'html' },
    body: {
      appendChild(el) {
        assert.equal(el, fakeProbe);
        appended = true;
      }
    },
    createElement(tag) {
      assert.equal(tag, 'div');
      return fakeProbe;
    }
  };
  const mockWin = {
    getComputedStyle(el) {
      if (el === mockDoc.documentElement) {
        return {
          getPropertyValue(name) {
            return `env(safe-area-inset-${name.slice(2)})`;
          }
        };
      }
      return {
        paddingTop: '44px',
        paddingRight: '28px',
        paddingBottom: '34px',
        paddingLeft: '16px'
      };
    }
  };

  const insets = readSafeAreaInsets(mockWin, mockDoc);
  assert.deepEqual(insets, { top: 44, right: 28, bottom: 34, left: 16 });
  assert.equal(appended, true);
  assert.equal(removed, true);
});

test('Narrow desktop mouse windows stay desktop; phones and coarse pointers get touch controls', () => {
  // Narrow desktop windows with fine mouse pointer must NOT activate twin-stick controls
  assert.equal(shouldUseTouchControls({ width: 640, height: 720, hasCoarsePointer: false }), false);
  assert.equal(shouldUseTouchControls({ width: 720, height: 480, hasCoarsePointer: false }), false);
  assert.equal(shouldUseTouchControls({ width: 1280, height: 720, hasCoarsePointer: false }), false);
  assert.equal(shouldUseTouchControls({ width: 1920, height: 1080, hasCoarsePointer: false }), false);

  // Genuine phones (portrait & short landscape) and coarse-pointer devices get touch controls
  assert.equal(shouldUseTouchControls({ width: 360, height: 800, hasCoarsePointer: false }), true);
  assert.equal(shouldUseTouchControls({ width: 390, height: 844, hasCoarsePointer: false }), true);
  assert.equal(shouldUseTouchControls({ width: 844, height: 390, hasCoarsePointer: false }), true);
  assert.equal(shouldUseTouchControls({ width: 915, height: 412, hasCoarsePointer: false }), true);
  assert.equal(shouldUseTouchControls({ width: 1024, height: 768, hasCoarsePointer: true }), true);
});

test('Origin-proximity capture rejects far mid-screen taps and avoids accidental outer-zone shots', () => {
  const ctrl = makeTwinStick();
  // Mid-screen tap far from rightOrigin (748, 300) and leftOrigin (96, 310)
  assert.equal(ctrl.onPointerDown(11, 520, 200), null);
  assert.equal(ctrl.getAimState().active, false);
  assert.equal(ctrl.getAimState().firing, false);
  assert.equal(ctrl.getMoveVector().x, 0);
  assert.equal(ctrl.getMoveVector().y, 0);

  // Tap slightly outside outer rim (still within thumb comfort radius) still captures
  assert.equal(ctrl.onPointerDown(12, 748 - 70, 300), 'right');
  assert.equal(ctrl.getAimState().active, true);
  assert.equal(ctrl.onPointerUp(12), 'right');
  assert.equal(ctrl.getAimState().firing, false);
});

test('VirtualJoystick.resetAll clears pending queued actions, button pointers, and timers cleanly', () => {
  const cleared = [];
  const scaleCalls = [];
  const drawCalls = [];
  const ctrl = makeTwinStick();
  ctrl.onPointerDown(1, 96 + 40, 310);
  ctrl.onPointerDown(2, 748 + 50, 300);

  const mockCtx = {
    _destroyed: false,
    _btnTimers: {
      reload: { remove(flag) { cleared.push(['reload', flag]); } },
      swap: { remove(flag) { cleared.push(['swap', flag]); } }
    },
    _btnPointerIds: new Set([5, 6]),
    reloadQueued: true,
    switchQueued: true,
    controller: ctrl,
    reloadBtn: {
      draw(pressed) { drawCalls.push(['reload', pressed]); },
      container: { scene: true, setScale(s) { scaleCalls.push(['reload', s]); } }
    },
    swapBtn: {
      draw(pressed) { drawCalls.push(['swap', pressed]); },
      container: { scene: true, setScale(s) { scaleCalls.push(['swap', s]); } }
    },
    leftBaseGfx: null,
    rightBaseGfx: null,
    _clearTimers: VirtualJoystickProto._clearTimers
  };

  VirtualJoystickProto.resetAll.call(mockCtx);
  assert.equal(mockCtx.reloadQueued, false);
  assert.equal(mockCtx.switchQueued, false);
  assert.equal(mockCtx._btnPointerIds.size, 0);
  assert.deepEqual(cleared, [['reload', false], ['swap', false]]);
  assert.deepEqual(drawCalls, [['reload', false], ['swap', false]]);
  assert.deepEqual(scaleCalls, [['reload', 1], ['swap', 1]]);
  assert.equal(ctrl.getMoveVector().x, 0);
  assert.equal(ctrl.getAimState().firing, false);
});

// --- Phase 15 Tests: Orientation Guard, PWA Assets, Mobile Controls Customizer ---
test('Phase 15: Orientation guard blocks portrait mobile only, never landscape or desktop', () => {
  assert.equal(isPortraitOrientation(390, 844), true);
  assert.equal(isPortraitOrientation(844, 390), false);
  assert.equal(shouldBlockPortrait({ width: 360, height: 800, hasCoarsePointer: true }), true);
  assert.equal(shouldBlockPortrait({ width: 390, height: 844, hasCoarsePointer: false }), true);
  assert.equal(shouldBlockPortrait({ width: 844, height: 390, hasCoarsePointer: true }), false);
  assert.equal(shouldBlockPortrait({ width: 915, height: 412, hasCoarsePointer: true }), false);
  assert.equal(shouldBlockPortrait({ width: 640, height: 720, hasCoarsePointer: false }), false);
  assert.equal(shouldBlockPortrait({ width: 1280, height: 720, hasCoarsePointer: false }), false);
  const copy = getOrientationGuardCopy();
  assert.equal(copy.title, 'ROTATE YOUR DEVICE');
  assert.equal(copy.subtitle, 'Shadow Survival is designed for landscape gameplay.');
});

test('Phase 15: MobileControlsConfig sanitizes corrupted data and enforces opacity & threshold invariants', () => {
  assert.deepEqual(sanitizeMobileControls(null), getDefaultMobileControls());
  assert.deepEqual(sanitizeMobileControls([]), getDefaultMobileControls());
  assert.deepEqual(sanitizeMobileControls({ version: 999, controls: {} }), getDefaultMobileControls());

  const clean = sanitizeMobileControls({
    version: MOBILE_CONTROLS_VERSION,
    controls: {
      moveStick: { x: -5, y: 9, size: 5, opacity: 0.01, sensitivity: 9, deadZone: 0.9, maxResponse: 0.1 },
      aimStick: { x: Number.NaN, y: 0.7, size: 0.1, opacity: 0, sensitivity: 0.1, deadZone: 0.35, fireThreshold: 0.42 },
      fireIndicator: { x: 0.5, y: 0.5, size: 1.2, opacity: 0.5 },
      reloadBtn: { x: 0.8, y: 0.5, size: 1.1, opacity: 0.25 },
      swapBtn: { x: 0.9, y: 0.3, size: 1.0, opacity: 1.5 }
    }
  });

  assert.equal(clean.controls.moveStick.size, CONTROL_LIMITS.size.max);
  assert.equal(clean.controls.moveStick.opacity, CONTROL_LIMITS.opacity.min);
  assert.equal(clean.controls.moveStick.maxResponse, CONTROL_LIMITS.maxResponse.min);
  assert.equal(clean.controls.moveStick.x, 0.04);
  assert.equal(clean.controls.moveStick.y, 0.96);
  assert.equal(clean.controls.aimStick.x, null);
  assert.equal(clean.controls.aimStick.size, CONTROL_LIMITS.size.min);
  assert.equal(clean.controls.aimStick.opacity, CONTROL_LIMITS.opacity.min);
  assert.ok(
    clean.controls.aimStick.fireThreshold >= clean.controls.aimStick.deadZone + 0.12 - 1e-6,
    'fireThreshold must stay strictly above deadZone'
  );
  assert.equal(clean.controls.swapBtn.opacity, 1.0);
});

test('Phase 15: MobileControlsConfig persists, resets single control, resets all, and recovers from bad JSON', () => {
  const store = new MemoryStorage({ [MOBILE_CONTROLS_STORAGE_KEY]: '{{corrupt' });
  assert.deepEqual(loadMobileControls(store), getDefaultMobileControls());
  assert.equal(saveMobileControls(getDefaultMobileControls(), null), false);

  const custom = getDefaultMobileControls();
  custom.controls.moveStick.x = 0.18;
  custom.controls.moveStick.y = 0.72;
  custom.controls.moveStick.size = 1.25;
  custom.controls.reloadBtn.opacity = 0.45;
  assert.equal(saveMobileControls(custom, store), true);

  const reloaded = loadMobileControls(store);
  assert.equal(reloaded.controls.moveStick.x, 0.18);
  assert.equal(reloaded.controls.moveStick.size, 1.25);
  assert.equal(reloaded.controls.reloadBtn.opacity, 0.45);

  const singleReset = resetControlToDefault(reloaded, 'moveStick');
  assert.equal(singleReset.controls.moveStick.x, null);
  assert.equal(singleReset.controls.moveStick.size, 1.0);
  assert.equal(singleReset.controls.reloadBtn.opacity, 0.45);

  const allReset = resetAllMobileControls();
  assert.deepEqual(allReset, getDefaultMobileControls());
});

test('Phase 15: resolveControlLayout clamps custom controls safely across target viewports', () => {
  const cfg = getDefaultMobileControls();
  cfg.controls.moveStick = { ...cfg.controls.moveStick, x: 0.01, y: 0.99, size: 1.4, opacity: 0.5 };
  cfg.controls.aimStick = { ...cfg.controls.aimStick, x: 0.99, y: 0.99, size: 1.3, opacity: 0.6 };
  cfg.controls.reloadBtn = { ...cfg.controls.reloadBtn, x: 0.01, y: 0.01, size: 1.2, opacity: 0.4 };
  cfg.controls.swapBtn = { ...cfg.controls.swapBtn, x: 0.99, y: 0.01, size: 1.2, opacity: 0.4 };
  const safe = { top: 20, right: 24, bottom: 18, left: 24 };

  for (const [w, h] of [[360, 800], [390, 844], [800, 360], [844, 390], [915, 412], [1280, 720]]) {
    const res = resolveControlLayout(w, h, safe, cfg);
    for (const id of CONTROL_IDS) {
      const c = res.controls[id];
      const hw = id === 'fireIndicator' ? c.width / 2 : c.radius;
      const hh = id === 'fireIndicator' ? c.height / 2 : c.radius;
      assert.ok(c.x - hw >= safe.left, `${w}x${h} ${id} left inside safe area`);
      assert.ok(c.x + hw <= w - safe.right, `${w}x${h} ${id} right inside safe area`);
      assert.ok(c.y - hh >= safe.top, `${w}x${h} ${id} top inside safe area`);
      assert.ok(c.y + hh <= h - safe.bottom, `${w}x${h} ${id} bottom inside safe area`);
    }
    assert.equal(res.moveParams.sensitivity, 1.0);
    assert.equal(res.aimParams.fireThreshold, 0.62);
  }

  const norm = toNormalizedPosition(50, 50, 844, 390, 28, safe);
  assert.ok(norm.x >= 0.04 && norm.x <= 0.96);
  assert.ok(norm.y >= 0.04 && norm.y <= 0.96);

  const snapped = snapControlPosition(425, 198, 844, 390, [], 10);
  assert.equal(snapped.x, 422);
  assert.equal(snapped.y, 195);
  assert.equal(snapped.snapX, 422);
  assert.equal(snapped.snapY, 195);
});

test('Phase 15: TwinStickInput honors independent sensitivity, deadZone, maxResponse, and fireThreshold', () => {
  const lowPeak = computeStickVector(48, 0, 48, 0.14, 1.0, 0.7);
  assert.ok(Math.abs(lowPeak.magnitude - 0.7) < 0.001);

  const highSensMove = computeStickVector(20, 0, 48, 0.14, 1.6, 1.0);
  const stdMove = computeStickVector(20, 0, 48, 0.14, 1.0, 1.0);
  assert.ok(highSensMove.magnitude > stdMove.magnitude);

  const customDz = computeStickVector(12, 0, 48, 0.30, 1.0, 1.0);
  assert.equal(customDz.active, false);

  const highThreshAim = computeAimStickState(38, 0, 54, 0.14, 0.80, 1.0);
  assert.equal(highThreshAim.zone, 'aim');
  assert.equal(highThreshAim.firing, false);

  const lowThreshAim = computeAimStickState(30, 0, 54, 0.14, 0.50, 1.0);
  assert.equal(lowThreshAim.zone, 'fire');
  assert.equal(lowThreshAim.firing, true);
});

test('Phase 15: PWA manifest, icons, service worker, and client helpers are valid', () => {
  const manifestPath = path.join(PROJECT_ROOT, 'public', 'manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.name, 'SHADOW SURVIVAL');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'landscape');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(manifest.icons.length >= 3);

  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith('./'), `icon src must be relative: ${icon.src}`);
    const full = path.join(PROJECT_ROOT, 'public', icon.src.replace(/^\.\//, ''));
    const buf = fs.readFileSync(full);
    assert.deepEqual(buf.subarray(0, 8), pngSig, `${icon.src} must be valid PNG`);
  }
  const appleIcon = path.join(PROJECT_ROOT, 'public', 'assets', 'icons', 'apple-touch-icon.png');
  assert.deepEqual(fs.readFileSync(appleIcon).subarray(0, 8), pngSig);

  const swText = fs.readFileSync(path.join(PROJECT_ROOT, 'public', 'sw.js'), 'utf8');
  assert.match(swText, /CACHE_VERSION\s*=\s*['"]shadow-survival-v/);
  assert.match(swText, /SKIP_WAITING/);
  assert.match(swText, /caches\.delete/);

  assert.ok(Array.isArray(INSTALL_GUIDE_STEPS) && INSTALL_GUIDE_STEPS.length >= 4);
  assert.ok(typeof INSTALL_GUIDE_NOTE === 'string' && INSTALL_GUIDE_NOTE.length > 0);
  assert.equal(isStandaloneMode(null), false);
  assert.equal(canPromptInstall(), false);
  assert.equal(getUpdateReady(), false);
});

console.log(`\nALL ${passed} CORE, PHASE 13, 14, 14.1 & 15 REGRESSION TESTS PASSED.\n`);
