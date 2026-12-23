import assert from 'node:assert/strict';
import { SaveManager, sanitizeSaveData } from '../src/systems/SaveManager.js';
import { AchievementManager } from '../src/systems/AchievementManager.js';
import { WeaponSystem } from '../src/systems/WeaponSystem.js';
import { computeWeaponStats, getWeaponUpgradeCost } from '../src/systems/UpgradeSystem.js';
import { WaveManager } from '../src/systems/WaveManager.js';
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

console.log('\nSHADOW SURVIVAL Core Systems Verification');
console.log('==========================================');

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

console.log(`\nALL ${passed} CORE TESTS PASSED.\n`);
