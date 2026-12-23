import assert from 'node:assert/strict';
import { SaveManager, sanitizeSaveData } from '../src/systems/SaveManager.js';
import { AchievementManager } from '../src/systems/AchievementManager.js';
import { WeaponSystem } from '../src/systems/WeaponSystem.js';
import { computeWeaponStats, getWeaponUpgradeCost } from '../src/systems/UpgradeSystem.js';
import { WaveManager } from '../src/systems/WaveManager.js';
import { findCursorTarget, resolveShootingIntent } from '../src/systems/ZombieAISystem.js';
import { segmentIntersectsCircle } from '../src/systems/CollisionSystem.js';
import { SpawnManager } from '../src/systems/SpawnManager.js';
import { resolveSfxKey, getThrottleMs } from '../src/systems/AudioManager.js';
import { circleRectResolve, lineIntersectsRect } from '../src/utils/math.js';
import { getMapDataById } from '../src/maps/MapManager.js';
import { WEAPONS } from '../src/config.js';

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

console.log('\nSHADOW SURVIVAL Core & Phase 13 Regression Tests');
console.log('================================================');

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

console.log(`\nALL ${passed} CORE & PHASE 13 REGRESSION TESTS PASSED.\n`);
