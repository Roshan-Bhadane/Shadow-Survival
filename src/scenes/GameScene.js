import Phaser from 'phaser';
import { COLORS, FONTS, MAPS, PICKUPS, WEAPONS, WORLD } from '../config.js';
import { Player, registerEntityAnimations } from '../entities/Player.js';
import { Zombie } from '../entities/Zombie.js';
import { Projectile } from '../entities/Projectile.js';
import { Pickup } from '../entities/Pickup.js';
import { WeaponSystem } from '../systems/WeaponSystem.js';
import { WaveManager } from '../systems/WaveManager.js';
import { SpawnManager } from '../systems/SpawnManager.js';
import { BossManager } from '../systems/BossManager.js';
import { updateZombiesAI, resolveShootingIntent } from '../systems/ZombieAISystem.js';
import { circlesOverlap, segmentIntersectsCircle, hasLineOfSight } from '../systems/CollisionSystem.js';
import { getPlayerBonusStats } from '../systems/UpgradeSystem.js';
import { CameraZoomController } from '../systems/CameraZoomSystem.js';
import { MapManager } from '../maps/MapManager.js';
import { HUD } from '../ui/HUD.js';
import { VirtualJoystick } from '../ui/VirtualJoystick.js';
import { lineIntersectsRect } from '../utils/math.js';

const MAX_BLOOD_DECALS = 36;

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  init(data = {}) {
    this.mode = data.mode === 'campaign' ? 'campaign' : 'survival';
    this.mission = data.mission || null;
    this.mapId = this.mission?.mapId || data.mapId || 'city';
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
    this.achievementManager = this.registry.get('achievementManager');
    this.audio = this.registry.get('audioManager');

    const saveData = this.saveManager.getData();
    const settings = this.saveManager.getSettings();
    this.reducedEffects = Boolean(settings.reducedEffects);

    this.audio.unlock();
    this.audio.playMusic('game');

    // Ensure animations exist even if entering directly
    registerEntityAnimations(this);

    // 1. Load chosen map environment
    this.mapDef = MAPS.find((m) => m.id === this.mapId) || MAPS[0];
    this.mapManager = new MapManager(this);
    this.mapData = this.mapManager.load(this.mapDef.id);
    this.obstacles = this.mapManager.getObstacles();

    // 2. Camera bounds & tactical zoom controller
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.cameras.main.setBackgroundColor(COLORS.bgVoid);
    this.zoomCtrl = new CameraZoomController({
      vpW: this.scale.width,
      vpH: this.scale.height,
      worldW: WORLD.width,
      worldH: WORLD.height
    });
    this.cameras.main.setZoom(1);

    // 3. Player with saved upgrades
    const bonuses = getPlayerBonusStats(saveData.playerUpgrades);
    const cosmeticManager = this.registry.get('cosmeticSaveManager');
    const equippedAppearance = cosmeticManager?.getEquippedAppearance?.() || null;
    const spawn = this.mapManager.getPlayerSpawn();
    this.player = new Player(this, spawn.x, spawn.y, {
      maxHealth: bonuses.maxHealth,
      moveSpeedBonus: bonuses.moveSpeedMult - 1,
      baseSpeed: 250,
      radius: 18,
      appearance: equippedAppearance
    });
    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);

    // 4. Core gameplay systems
    this.weaponSys = new WeaponSystem();
    this.weaponSys.init(this.saveManager);

    this.waveMgr = new WaveManager();
    this.waveMgr.start({
      mode: this.mode,
      mission: this.mission,
      difficultyMult: this.mapDef.difficultyMult || 1.0
    });

    this.spawnMgr = new SpawnManager(WORLD);
    this.bossMgr = new BossManager(this, this.spawnMgr);

    // 5. Object pools (zero GC stalls during big hordes)
    this.zombies = Array.from({ length: 48 }, () => new Zombie(this));
    this.playerBullets = Array.from({ length: 72 }, () => new Projectile(this));
    this.enemyBullets = Array.from({ length: 40 }, () => new Projectile(this));
    this.pickups = Array.from({ length: 22 }, () => new Pickup(this));
    this.bloodDecals = [];

    // FX layers
    this.muzzleSprite = null;
    if (this.textures.exists('fx_muzzle')) {
      this.muzzleSprite = this.add.image(-500, -500, 'fx_muzzle').setDepth(24).setVisible(false);
    }
    this.aimGfx = this.add.graphics().setDepth(17);

    this.burstEmitter = this.add.particles(0, 0, 'fx_dot', {
      emitting: false,
      lifespan: { min: 180, max: 380 },
      speed: { min: 65, max: 220 },
      scale: { start: 0.42, end: 0 },
      alpha: { start: 0.95, end: 0 }
    }).setDepth(30);

    // 6. Run statistics
    this.isEnded = false;
    this.runCommitted = false;
    this.survivalSec = 0;
    this.runCoins = 0;
    this.runKills = 0;
    this.runBossesKilled = 0;
    this.runScore = 0;
    this.lastWaveAnnounced = 0;
    this.mouseDown = false;
    this._lastModeToggle = 0;
    this._lastEmptySfxAt = 0;
    this.autoTarget = null;
    this.pickupDropCounter = 0;

    // 7. HUD + Mobile Virtual Joystick
    this.hud = new HUD(this, {
      onPause: () => this.openPause(),
      onToggleMute: () => {
        const cur = this.saveManager.getSettings();
        const next = !(cur.musicEnabled || cur.sfxEnabled);
        this.saveManager.updateSettings({ musicEnabled: next, sfxEnabled: next });
        this.audio.refreshMusicState();
      },
      onToggleShootingMode: () => this._toggleShootingMode(),
      onSelectWeapon: (weaponId) => {
        if (this.weaponSys.switchWeapon(weaponId)) {
          this.audio.playSfx('button_click');
        }
      }
    });

    this.joystick = new VirtualJoystick(this, {
      isBlockedPoint: (x, y) => this.hud.isPointOverControls(x, y)
    });
    this.joystick.setFireButtonMode(settings.shootingMode === 'auto');
    this.joystick.setZoomLevel?.(1);

    // Dedicated screen-space UI camera so HUD & mobile controls never shrink on zoom-out
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height)
      .setScroll(0, 0)
      .setZoom(1)
      .setName('uiCamera');
    this._uiRoots = new Set([this.hud.vignetteGfx, this.hud.root, this.joystick.root]);
    this.cameras.main.ignore([this.hud.vignetteGfx, this.hud.root, this.joystick.root]);
    this._syncUiCameraFilter = () => {
      if (!this.uiCamera) return;
      const uiId = this.uiCamera.id;
      const list = this.children.list;
      for (let i = 0; i < list.length; i++) {
        const child = list[i];
        if (this._uiRoots.has(child)) {
          child.cameraFilter &= ~uiId;
        } else {
          child.cameraFilter |= uiId;
        }
      }
    };
    this._syncUiCameraFilter();
    this.events.on('prerender', this._syncUiCameraFilter);

    // Wave 1 banner
    this.lastWaveAnnounced = 1;
    this.hud.showBanner(
      this.mission ? `MISSION ${this.mission.index}` : this.mapDef.name,
      this.mission ? this.mission.title : 'WAVE 01 — SURVIVE',
      COLORS.amberHex,
      2000
    );

    // 8. Input bindings
    this._bindInputs();

    // 9. Resize & clean shutdown
    this.onResize = (gameSize) => {
      if (this.uiCamera) {
        this.uiCamera.setSize(gameSize.width, gameSize.height);
      }
      if (this.zoomCtrl) {
        this.zoomCtrl.setViewport(gameSize.width, gameSize.height, WORLD.width, WORLD.height);
        this.cameras.main.setZoom(this.zoomCtrl.currentZoom);
      }
      this.hud.resize(gameSize.width, gameSize.height);
      this.joystick.resize(gameSize.width, gameSize.height);
      this.joystick.resetAll();
      this.mouseDown = false;
    };
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', this._cleanup, this);
    this.events.on('resume', this._onResume, this);
  }

  _onResume() {
    const s = this.saveManager.getSettings();
    this.reducedEffects = Boolean(s.reducedEffects);
    this.joystick.setFireButtonMode(s.shootingMode === 'auto');
    this.joystick.applyControlsConfig();
    this.mouseDown = false;
  }

  applySettings(s = {}) {
    if (typeof s.reducedEffects === 'boolean') {
      this.reducedEffects = s.reducedEffects;
    }
    if (typeof s.shootingMode === 'string') {
      this.joystick.setFireButtonMode(s.shootingMode === 'auto');
    }
    this.mouseDown = false;
  }

  applyMobileControlsConfig(cfg = null) {
    if (this.joystick && typeof this.joystick.applyControlsConfig === 'function') {
      this.joystick.applyControlsConfig(cfg);
      this.joystick.resetAll();
    }
  }

  applyAppearance(appearance = null) {
    if (!this.player || typeof this.player.setAppearance !== 'function') return;
    const resolved =
      appearance || this.registry.get('cosmeticSaveManager')?.getEquippedAppearance?.() || null;
    if (resolved) {
      this.player.setAppearance(resolved);
    }
  }

  _bindInputs() {
    this.keys = this.input.keyboard.addKeys({
      up: 'W',
      down: 'S',
      left: 'A',
      right: 'D',
      arrowUp: 'UP',
      arrowDown: 'DOWN',
      arrowLeft: 'LEFT',
      arrowRight: 'RIGHT'
    });

    this.onKeyDown = (e) => {
      if (this.isEnded) return;
      this.audio.unlock();
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.openPause();
      } else if (e.code === 'KeyR') {
        if (this.weaponSys.startReload()) {
          this.player.setReloading(true);
          this.audio.playSfx('reload');
        }
      } else if (e.code === 'Digit1') {
        this.weaponSys.switchWeapon('pistol');
      } else if (e.code === 'Digit2') {
        this.weaponSys.switchWeapon('shotgun');
      } else if (e.code === 'Digit3') {
        this.weaponSys.switchWeapon('rifle');
      } else if (e.code === 'Digit4') {
        this.weaponSys.switchWeapon('sniper');
      } else if (e.code === 'Digit5') {
        this.weaponSys.switchWeapon('hmg');
      } else if (e.code === 'KeyQ') {
        this.weaponSys.cycleWeapon(1);
      } else if (e.code === 'KeyT') {
        this._toggleShootingMode();
      }
    };
    window.addEventListener('keydown', this.onKeyDown);

    this.onWindowBlur = () => {
      this.mouseDown = false;
      this.joystick.resetAll();
    };
    window.addEventListener('blur', this.onWindowBlur);

    this.onWheel = (_pointer, _objs, _dx, dy) => {
      if (this.isEnded || this.scene.isPaused('GameScene')) return;
      this.weaponSys.cycleWeapon(dy > 0 ? 1 : -1);
    };
    this.input.on('wheel', this.onWheel);

    this.onPointerDown = (pointer) => {
      if (this.isEnded) return;
      // On mobile twin-stick viewports, aiming & firing belong exclusively to the right joystick
      if (this.joystick.isShown()) return;
      // Do not fire when clicking HUD controls (top-right buttons or weapon quick-slots [1]-[5])
      if (this.hud.isPointOverControls(pointer.x, pointer.y)) return;
      if (pointer.leftButtonDown() || pointer.button === 0) {
        this.audio.unlock();
        this.mouseDown = true;
      }
    };
    this.onPointerUp = () => {
      this.mouseDown = false;
    };
    this.input.on('pointerdown', this.onPointerDown);
    this.input.on('pointerup', this.onPointerUp);
    this.input.on('pointerupoutside', this.onPointerUp);
  }

  _cycleCameraZoom() {
    if (!this.zoomCtrl || this.isEnded) return;
    const nextLevel = this.zoomCtrl.cycleLevel(false);
    this.joystick?.setZoomLevel?.(nextLevel);
    this.audio.playSfx('button_click');
  }

  _toggleShootingMode() {
    const now = this.time.now;
    if (this._lastModeToggle && now - this._lastModeToggle < 180) return;
    this._lastModeToggle = now;
    // Clear stale manual button state when switching modes
    this.mouseDown = false;
    const cur = this.saveManager.getSettings();
    const next = cur.shootingMode === 'auto' ? 'manual' : 'auto';
    this.saveManager.updateSettings({ shootingMode: next });
    this.joystick.setFireButtonMode(next === 'auto');
    this.audio.playSfx('button_click');
    this.hud.showBanner(
      next === 'auto' ? 'AUTO-FIRE: ON' : 'MANUAL AIM',
      next === 'auto' ? 'HOVER ENEMY TO FIRE' : 'CLICK / HOLD TO FIRE',
      next === 'auto' ? COLORS.greenHex : COLORS.amberHex,
      1100
    );
  }

  // Safely commits in-run stats & coins exactly once (called on end-run or Pause abandon/restart)
  commitRunProgress(victory = false) {
    if (this.runCommitted) return null;
    const hasActivity =
      this.runKills > 0 ||
      this.runCoins > 0 ||
      this.runBossesKilled > 0 ||
      this.runScore > 0 ||
      this.survivalSec >= 1;
    if (!hasActivity) {
      this.runCommitted = true;
      return null;
    }

    this.runCommitted = true;
    const waveState = this.waveMgr.getState();
    const wavesSurvived = victory ? waveState.wave : Math.max(0, waveState.wave - 1);

    this.saveManager.recordRun({
      score: this.runScore,
      kills: this.runKills,
      wavesSurvived,
      bossesKilled: this.runBossesKilled,
      survivalSec: Math.floor(this.survivalSec),
      coinsEarned: this.runCoins
    });
    return this.achievementManager.evaluate();
  }

  openPause() {
    if (this.isEnded || this.scene.isPaused('GameScene')) return;
    this.mouseDown = false;
    this.joystick.resetAll();
    this.audio.playSfx('button_click');
    this.scene.pause('GameScene');
    this.scene.launch('PauseScene', {
      mode: this.mode,
      mapId: this.mapId,
      mission: this.mission
    });
  }

  _spawnZombie(typeId, customPos = null, isSummon = false) {
    const slot = this.zombies.find((z) => !z.active);
    if (!slot) return null;
    const pPos = this.player.getPosition();
    const pos = customPos || this.spawnMgr.getSpawnPoint(this.mapData, pPos, 320, this.obstacles, 28);
    const wave = this.waveMgr.getState().wave;
    const hpMult = (1 + (wave - 1) * 0.14) * (this.mapDef.difficultyMult || 1);
    const speedMult = Math.min(1.45, 1 + (wave - 1) * 0.035);
    slot.spawn(typeId, pos.x, pos.y, hpMult, speedMult);
    slot.isSummon = Boolean(isSummon);
    if (slot.isSummon) {
      this.waveMgr.onSummonSpawned(1);
    }
    return slot;
  }

  _spawnEnemyProjectile(opts) {
    const slot = this.enemyBullets.find((b) => !b.active);
    if (!slot) return;
    slot.spawn({ ...opts, isEnemy: true });
  }

  _spawnPickup(x, y, forceType = null) {
    const slot = this.pickups.find((p) => !p.active);
    if (!slot) return;
    let type = forceType;
    if (!type) {
      const r = Math.random();
      if (r < 0.25) type = 'health';
      else if (r < 0.50) type = 'ammo';
      else if (r < 0.68) type = 'coin';
      else if (r < 0.80) type = 'damage';
      else if (r < 0.90) type = 'speed';
      else type = 'shield';
    }
    slot.spawn(type, x, y);
  }

  _addBloodDecal(x, y) {
    if (this.reducedEffects) return;
    if (this.textures.exists('fx_blood')) {
      const img = this.add
        .image(x, y, 'fx_blood')
        .setDepth(-80)
        .setAlpha(0.62)
        .setRotation(Math.random() * Math.PI * 2)
        .setScale(0.65 + Math.random() * 0.55);
      this.bloodDecals.push(img);
    } else {
      const g = this.add.circle(x, y, 10 + Math.random() * 12, COLORS.bloodDark, 0.45).setDepth(-80);
      this.bloodDecals.push(g);
    }
    if (this.bloodDecals.length > MAX_BLOOD_DECALS) {
      const oldest = this.bloodDecals.shift();
      oldest.destroy();
    }
  }

  _emitBurst(x, y, color, count = 8) {
    if (this.reducedEffects) return;
    this.burstEmitter.setParticleTint(color);
    this.burstEmitter.explode(count, x, y);
  }

  _floatingText(x, y, text, colorHex = '#ffffff', size = 14) {
    const txt = this.add
      .text(x, y, text, {
        fontFamily: FONTS.display,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color: colorHex,
        stroke: '#090a0d',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(40);
    this.tweens.add({
      targets: txt,
      y: y - 34,
      alpha: 0,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy()
    });
  }

  _fireActiveWeapon(aimAngle) {
    const stats = this.weaponSys.getActiveStats();
    const def = this.weaponSys.getActiveDef();
    if (!stats || !def) return;

    const shot = this.weaponSys.consumeShot();
    if (shot.empty) {
      this.audio.playSfx('empty');
      if (shot.startedReload) {
        this.player.setReloading(true);
        this.audio.playSfx('reload');
      }
      return;
    }
    if (!shot.fired) return;

    const muzzle = this.player.muzzleWorldPos(30, 5);
    const dmgMult = this.player.getDamageMultiplier();
    const pellets = stats.pellets || 1;
    const baseSpreadRad = ((stats.spreadDeg || 0) * Math.PI) / 180;

    for (let i = 0; i < pellets; i++) {
      const slot = this.playerBullets.find((b) => !b.active);
      if (!slot) break;
      const offset = pellets === 1
        ? (shot.spreadAngleRad || 0)
        : ((i / (pellets - 1)) - 0.5) * baseSpreadRad + (Math.random() - 0.5) * 0.08;
      slot.spawn({
        x: muzzle.x,
        y: muzzle.y,
        angle: aimAngle + offset,
        speed: stats.projectileSpeed,
        damage: Math.round(stats.damage * dmgMult),
        radius: def.id === 'sniper' ? 5 : 4,
        color: def.muzzleColor || COLORS.gold,
        tracerLen: def.tracerLen || 18,
        maxDist: stats.range,
        pierce: stats.pierce || 1,
        isEnemy: false
      });
    }

    this.player.triggerShootAnim();
    this.audio.playSfx(def.sound || 'pistol');
    if (shot.startedReload) {
      this.player.setReloading(true);
      this.audio.playSfx('reload');
    }

    // Muzzle flash
    if (this.muzzleSprite) {
      this.muzzleSprite
        .setPosition(muzzle.x, muzzle.y)
        .setRotation(aimAngle)
        .setScale(def.id === 'shotgun' ? 1.15 : 0.78)
        .setVisible(true);
      this.time.delayedCall(45, () => {
        if (this.muzzleSprite) this.muzzleSprite.setVisible(false);
      });
    }

    if (!this.reducedEffects) {
      this.cameras.main.shake(def.id === 'shotgun' || def.id === 'sniper' ? 95 : 45, def.id === 'sniper' ? 0.006 : 0.0028);
    }
  }

  _handleZombieKilled(z) {
    this.runKills += 1;
    this.runCoins += z.rewardCoins;
    this.runScore += z.scoreValue;
    this.waveMgr.onZombieKilled(Boolean(z.isSummon));
    this.audio.playSfx('zombie_die');
    this._addBloodDecal(z.x, z.y);
    this._emitBurst(z.x, z.y, COLORS.blood, 10);
    this._floatingText(z.x, z.y - 18, `+${z.rewardCoins}`, COLORS.goldHex, 12);

    this.pickupDropCounter += 1;
    if (this.pickupDropCounter >= 7 || z.typeId === 'tank' || z.typeId === 'elite') {
      if (Math.random() < (z.typeId === 'tank' || z.typeId === 'elite' ? 0.65 : 0.42)) {
        this._spawnPickup(z.x, z.y);
        this.pickupDropCounter = 0;
      }
    }
  }

  _handleBossKilled(boss) {
    this.runBossesKilled += 1;
    this.runCoins += boss.rewardCoins;
    this.runScore += boss.scoreValue;
    this.waveMgr.onBossKilled();
    // Cleanly resolve any remaining boss-summoned walkers so they cannot leak into next wave
    for (const z of this.zombies) {
      if (z.active && z.isSummon) {
        this._emitBurst(z.x, z.y, COLORS.blood, 6);
        this.waveMgr.onSummonKilled();
        z.deactivate();
      }
    }
    this.audio.playSfx('boss_die');
    this._addBloodDecal(boss.x, boss.y);
    this._emitBurst(boss.x, boss.y, COLORS.danger, 26);
    this._spawnPickup(boss.x - 24, boss.y, 'health');
    this._spawnPickup(boss.x + 24, boss.y, 'ammo');
    this._spawnPickup(boss.x, boss.y - 24, 'coin');
    this._floatingText(boss.x, boss.y - 44, `BOSS DEFEATED +${boss.rewardCoins}`, COLORS.goldHex, 18);
    if (!this.reducedEffects) {
      this.cameras.main.shake(380, 0.014);
    }
  }

  _endRun(victory = false) {
    if (this.isEnded) return;
    this.isEnded = true;
    this.mouseDown = false;
    this.joystick.resetAll();

    const waveState = this.waveMgr.getState();
    const wavesSurvived = victory ? waveState.wave : Math.max(0, waveState.wave - 1);

    const prev = this.saveManager.getData();
    const prevBestScore = prev.bestScore;
    const prevBestWave = prev.bestWave;
    const prevBestSec = prev.bestSurvivalSec;

    const coinsBeforeBonus = this.runCoins;
    let missionBonus = 0;
    if (victory && this.mission) {
      const mRes = this.saveManager.completeMission(this.mission.id, this.mission.rewardCoins);
      missionBonus = mRes?.reward || 0;
      this.runCoins += missionBonus;
    }

    if (!this.runCommitted) {
      this.runCommitted = true;
      this.saveManager.recordRun({
        score: this.runScore,
        kills: this.runKills,
        wavesSurvived,
        bossesKilled: this.runBossesKilled,
        survivalSec: Math.floor(this.survivalSec),
        coinsEarned: coinsBeforeBonus
      });
    }

    const newlyUnlocked = this.achievementManager.evaluate();
    const saveData = this.saveManager.getData();
    const isNewRecord =
      (this.runScore > prevBestScore && this.runScore > 0) ||
      wavesSurvived > prevBestWave ||
      Math.floor(this.survivalSec) > prevBestSec;

    if (!victory) {
      this.audio.playSfx('gameover');
    } else {
      this.audio.playSfx('victory');
    }

    this.time.delayedCall(victory ? 750 : 650, () => {
      this.scene.start('GameOverScene', {
        victory,
        mode: this.mode,
        mapId: this.mapId,
        mission: this.mission,
        score: this.runScore,
        kills: this.runKills,
        wavesSurvived,
        wave: waveState.wave,
        bossesKilled: this.runBossesKilled,
        survivalSec: Math.floor(this.survivalSec),
        coinsEarned: this.runCoins,
        bestWave: saveData.bestWave,
        bestScore: saveData.bestScore,
        bestSurvivalSec: saveData.bestSurvivalSec,
        isNewRecord,
        isNewBest: isNewRecord,
        newlyUnlocked,
        newAchievements: newlyUnlocked
      });
    });
  }

  update(timeMs, delta) {
    if (this.isEnded) return;
    const dtMs = Math.min(delta, 50);
    const dtSec = dtMs / 1000;
    this.survivalSec += dtSec;

    // Map ambient lamp flicker
    this.mapManager.update(timeMs);

    // 1. Movement input (WASD / Arrows / Virtual Joystick)
    let mx = 0;
    let my = 0;
    if (this.keys.left.isDown || this.keys.arrowLeft.isDown) mx -= 1;
    if (this.keys.right.isDown || this.keys.arrowRight.isDown) mx += 1;
    if (this.keys.up.isDown || this.keys.arrowUp.isDown) my -= 1;
    if (this.keys.down.isDown || this.keys.arrowDown.isDown) my += 1;

    const joyVec = this.joystick.getMoveVector();
    if (Math.hypot(joyVec.x, joyVec.y) > 0.08) {
      mx = joyVec.x;
      my = joyVec.y;
    }

    if (this.joystick.consumeReload()) {
      if (this.weaponSys.startReload()) {
        this.player.setReloading(true);
        this.audio.playSfx('reload');
      }
    }
    if (this.joystick.consumeSwitchWeapon()) {
      this.weaponSys.cycleWeapon(1);
      this.audio.playSfx('button_click');
    }
    if (typeof this.joystick.consumeScopeToggle === 'function' && this.joystick.consumeScopeToggle()) {
      this._cycleCameraZoom();
    }
    if (this.zoomCtrl) {
      const nextZoom = this.zoomCtrl.update(dtMs);
      if (Math.abs(this.cameras.main.zoom - nextZoom) > 0.0001) {
        this.cameras.main.setZoom(nextZoom);
      }
    }

    // 2. Weapon timers
    const wTick = this.weaponSys.update(dtMs);
    if (wTick.finishedReload) {
      this.player.setReloading(false);
    }

    // 3. Aiming & Shooting Intent
    //    - Mobile twin-stick: right joystick inner zone aims only, outer zone aims + fires
    //    - Desktop: cursor-targeted AUTO mode & click-and-hold MANUAL mode
    const settings = this.saveManager.getSettings();
    const pPos = this.player.getPosition();
    const activeBoss = this.bossMgr.getActiveBoss();
    const activeStats = this.weaponSys.getActiveStats();
    const activeAmmo = this.weaponSys.getActiveAmmo();
    const pointer = this.input.activePointer;
    const cursorWorldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const useTwinStick = this.joystick.isShown();
    const twinStickAim = useTwinStick ? this.joystick.getAimState() : null;

    const intent = resolveShootingIntent({
      shootingMode: settings.shootingMode,
      cursorWorldPos: cursorWorldPt,
      playerPos: pPos,
      zombies: this.zombies,
      boss: activeBoss,
      maxRange: activeStats?.range || 760,
      obstacles: this.obstacles,
      mouseDown: useTwinStick ? false : this.mouseDown,
      firePressed: false,
      hasAmmo: activeAmmo.mag > 0,
      isReloading: activeAmmo.reloading,
      hoverPadding: 16,
      twinStick: twinStickAim,
      fallbackAngle: this.player.angle
    });

    const aimAngle = intent.aimAngle;
    this.autoTarget = intent.target;

    this.aimGfx.clear();
    if (intent.target) {
      // Subtle lock ring strictly on the cursor-hovered target (desktop AUTO)
      this.aimGfx.lineStyle(2, COLORS.green, 0.78);
      this.aimGfx.strokeCircle(intent.target.x, intent.target.y, (intent.target.isBoss ? 52 : 28));
    } else if (twinStickAim && twinStickAim.active && twinStickAim.hasAim) {
      // Crisp twin-stick directional laser sightline (amber = aim only, crimson = firing)
      const sightLen = Math.min(220, activeStats?.range || 220);
      const sightColor = twinStickAim.firing ? COLORS.danger : COLORS.amber;
      const sx = pPos.x + Math.cos(aimAngle) * 28;
      const sy = pPos.y + Math.sin(aimAngle) * 28;
      const ex = pPos.x + Math.cos(aimAngle) * sightLen;
      const ey = pPos.y + Math.sin(aimAngle) * sightLen;
      this.aimGfx.lineStyle(twinStickAim.firing ? 2.2 : 1.5, sightColor, twinStickAim.firing ? 0.55 : 0.32);
      this.aimGfx.lineBetween(sx, sy, ex, ey);
    }

    // 4. Update Player
    this.player.update(dtSec, mx, my, aimAngle, this.obstacles, {
      reloading: activeAmmo.reloading
    });

    if (intent.canAttemptFire && this.weaponSys.canFire()) {
      this._fireActiveWeapon(aimAngle);
    } else if (
      intent.wantsFire &&
      !activeAmmo.reloading &&
      activeAmmo.mag <= 0 &&
      this.weaponSys.fireCooldownMs <= 0 &&
      timeMs - this._lastEmptySfxAt >= 260
    ) {
      this._lastEmptySfxAt = timeMs;
      this.audio.playSfx('empty');
    }

    // 5. Wave manager update & enemy spawning
    const aliveZombies = this.zombies.filter((z) => z.active && !z.isSummon).length;
    const waveEvt = this.waveMgr.update(dtMs, aliveZombies + (activeBoss?.active ? 1 : 0));

    if (Array.isArray(waveEvt.spawnQueue) && waveEvt.spawnQueue.length > 0) {
      for (const sType of waveEvt.spawnQueue) {
        this._spawnZombie(sType);
      }
      if (Math.random() < 0.14) this.audio.playSfx('zombie_growl');
    }
    if (waveEvt.shouldSpawnBoss && waveEvt.bossId) {
      const wave = this.waveMgr.getState().wave;
      const bossHpScale = (1 + Math.max(0, wave - 3) * 0.12) * (this.mapDef.difficultyMult || 1);
      const boss = this.bossMgr.spawnBoss(waveEvt.bossId, this.mapData, pPos, bossHpScale, this.obstacles);
      this.audio.playSfx('boss_roar');
      this.hud.showBanner(boss.name, boss.subtitle, boss.colorHex || COLORS.dangerHex, 2600);
    }
    if (waveEvt.waveCleared) {
      const reward = waveEvt.waveReward || 40;
      this.runCoins += reward;
      this.runScore += reward * 2;
      this.audio.playSfx('wave_clear');
      this.hud.showBanner(`WAVE ${waveEvt.wave} CLEARED`, `+${reward} COINS`, COLORS.greenHex, 2000);
    }
    if (waveEvt.waveStarted && waveEvt.wave !== this.lastWaveAnnounced) {
      this.lastWaveAnnounced = waveEvt.wave;
      this.hud.showBanner(`WAVE ${String(waveEvt.wave).padStart(2, '0')}`, 'INCOMING HORDE', COLORS.amberHex, 1800);
    }
    if (waveEvt.victory) {
      this._endRun(true);
      return;
    }

    // 6. Update Zombies AI
    updateZombiesAI(this.zombies, this.player.getPosition(), this.obstacles, dtSec, timeMs, {
      onMeleeHit: (_z, damage) => {
        const res = this.player.takeDamage(damage);
        if (res.applied) {
          this.audio.playSfx('player_hurt');
          this.hud.flashDamage(0.5);
          if (!this.reducedEffects) this.cameras.main.shake(120, 0.007);
          if (res.died) this._endRun(false);
        } else if (res.blocked) {
          this._emitBurst(this.player.x, this.player.y, COLORS.cyan, 8);
        }
      },
      onSpawnEnemyProjectile: (opts) => this._spawnEnemyProjectile(opts)
    });

    // 7. Update active Boss
    this.bossMgr.update(dtSec, this.player.getPosition(), this.obstacles, {
      onMeleeHit: (_b, damage) => {
        const res = this.player.takeDamage(damage);
        if (res.applied) {
          this.audio.playSfx('player_hurt');
          this.hud.flashDamage(0.65);
          if (!this.reducedEffects) this.cameras.main.shake(200, 0.011);
          if (res.died) this._endRun(false);
        }
      },
      onShockwave: (sx, sy, radius, damage) => {
        this._emitBurst(sx, sy, COLORS.danger, 18);
        if (Math.hypot(this.player.x - sx, this.player.y - sy) <= radius + this.player.getRadius()) {
          const res = this.player.takeDamage(damage);
          if (res.applied) {
            this.audio.playSfx('player_hurt');
            this.hud.flashDamage(0.65);
            if (res.died) this._endRun(false);
          }
        }
      },
      onSpawnEnemyProjectile: (opts) => this._spawnEnemyProjectile(opts),
      onSummonWalkers: (bx, by, count) => {
        const MAX_ACTIVE_SUMMONS = 6;
        const curSummons = this.waveMgr.getState().activeSummons || 0;
        const allowed = Math.max(0, Math.min(count, MAX_ACTIVE_SUMMONS - curSummons));
        for (let i = 0; i < allowed; i++) {
          const a = Math.random() * Math.PI * 2;
          const pt = {
            x: Math.max(WORLD.padding + 24, Math.min(WORLD.width - WORLD.padding - 24, bx + Math.cos(a) * 66)),
            y: Math.max(WORLD.padding + 24, Math.min(WORLD.height - WORLD.padding - 24, by + Math.sin(a) * 66))
          };
          this._spawnZombie('walker', pt, true);
        }
      }
    });

    // 8. Update Player Bullets & Swept Segment-Circle Hit Detection (LOS-ordered vs walls)
    for (const b of this.playerBullets) {
      if (!b.active) continue;
      b.update(dtSec);
      if (!b.active) continue;

      const hitWall = this.obstacles.some(
        (o) => o.blocksBullets && lineIntersectsRect(b.prevX, b.prevY, b.x, b.y, o)
      );

      // Collect swept zombie hits that are unobstructed from bullet segment start
      const candidates = [];
      for (const z of this.zombies) {
        if (!z.active || b.hasHit(z.uid)) continue;
        const seg = segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, z.x, z.y, z.radius + b.radius);
        if (seg.hit) {
          const hitX = b.prevX + (b.x - b.prevX) * seg.t;
          const hitY = b.prevY + (b.y - b.prevY) * seg.t;
          if (!hitWall || hasLineOfSight(b.prevX, b.prevY, hitX, hitY, this.obstacles)) {
            candidates.push({ kind: 'zombie', entity: z, t: seg.t, hitX, hitY });
          }
        }
      }

      const boss = this.bossMgr.getActiveBoss();
      if (boss && boss.active && !b.hasHit(boss.uid)) {
        const seg = segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, boss.x, boss.y, boss.radius + b.radius);
        if (seg.hit) {
          const hitX = b.prevX + (b.x - b.prevX) * seg.t;
          const hitY = b.prevY + (b.y - b.prevY) * seg.t;
          if (!hitWall || hasLineOfSight(b.prevX, b.prevY, hitX, hitY, this.obstacles)) {
            candidates.push({ kind: 'boss', entity: boss, t: seg.t, hitX, hitY });
          }
        }
      }

      if (candidates.length > 1) {
        candidates.sort((a, c) => a.t - c.t);
      }

      for (const c of candidates) {
        if (!b.active) break;
        if (c.kind === 'zombie') {
          const z = c.entity;
          if (!z.active) continue;
          const dmgRes = z.takeDamage(b.damage, Math.cos(b.angle) * 140, Math.sin(b.angle) * 140);
          this._emitBurst(c.hitX, c.hitY, COLORS.blood, 5);
          if (dmgRes.killed) {
            this._handleZombieKilled(z);
          } else {
            this.audio.playSfx('zombie_hit');
          }
          if (b.registerHit(z.uid)) break;
        } else {
          const bossEnt = c.entity;
          if (!bossEnt.active) continue;
          const dmgRes = bossEnt.takeDamage(b.damage);
          this._emitBurst(c.hitX, c.hitY, COLORS.blood, 6);
          if (dmgRes.killed) {
            this._handleBossKilled(bossEnt);
          } else {
            this.audio.playSfx('zombie_hit');
          }
          if (b.registerHit(bossEnt.uid)) break;
        }
      }

      if (b.active && hitWall) {
        this._emitBurst(b.x, b.y, COLORS.amber, 4);
        b.deactivate();
      }
    }

    // 9. Update Enemy Projectiles (swept segment-circle vs player, LOS-checked vs walls)
    for (const eb of this.enemyBullets) {
      if (!eb.active) continue;
      eb.update(dtSec);
      if (!eb.active) continue;

      const hitWall = this.obstacles.some(
        (o) => o.blocksBullets && lineIntersectsRect(eb.prevX, eb.prevY, eb.x, eb.y, o)
      );
      const seg = segmentIntersectsCircle(
        eb.prevX,
        eb.prevY,
        eb.x,
        eb.y,
        this.player.x,
        this.player.y,
        this.player.getRadius() + eb.radius
      );
      if (seg.hit) {
        const hitX = eb.prevX + (eb.x - eb.prevX) * seg.t;
        const hitY = eb.prevY + (eb.y - eb.prevY) * seg.t;
        if (!hitWall || hasLineOfSight(eb.prevX, eb.prevY, hitX, hitY, this.obstacles)) {
          eb.deactivate();
          const res = this.player.takeDamage(eb.damage);
          if (res.applied) {
            this.audio.playSfx('player_hurt');
            this.hud.flashDamage(0.45);
            if (res.died) this._endRun(false);
          }
          continue;
        }
      }

      if (hitWall) {
        this._emitBurst(eb.x, eb.y, eb.color || COLORS.toxic, 5);
        eb.deactivate();
      }
    }

    // 10. Update & Collect Pickups
    for (const p of this.pickups) {
      if (!p.active) continue;
      p.update(dtSec, timeMs);
      if (circlesOverlap(p, { x: this.player.x, y: this.player.y, radius: this.player.getRadius() + 8 })) {
        const def = PICKUPS[p.typeId] || PICKUPS.coin;
        if (p.typeId === 'health') {
          this.player.heal(def.healAmount || 35);
          this.audio.playSfx('pickup_health');
          this._floatingText(p.x, p.y - 16, `+${def.healAmount || 35} HP`, COLORS.greenHex, 14);
        } else if (p.typeId === 'ammo') {
          this.weaponSys.addAmmoPercent(0.5);
          this.audio.playSfx('pickup_ammo');
          this._floatingText(p.x, p.y - 16, '+AMMO', COLORS.goldHex, 14);
        } else if (p.typeId === 'coin') {
          this.runCoins += def.value || 25;
          this.audio.playSfx('pickup_generic');
          this._floatingText(p.x, p.y - 16, `+${def.value || 25} COINS`, COLORS.goldHex, 14);
        } else {
          this.player.grantBuff(p.typeId, def.durationMs);
          this.audio.playSfx('pickup_generic');
          this._floatingText(p.x, p.y - 16, def.label, COLORS.cyanHex, 14);
        }
        this._emitBurst(p.x, p.y, def.color || COLORS.gold, 10);
        p.deactivate();
      }
    }

    // 11. Update HUD
    const wState = this.waveMgr.getState();
    const ammo = this.weaponSys.getActiveAmmo();
    const bossNow = this.bossMgr.getActiveBoss();
    const wDef = this.weaponSys.getActiveDef();

    this.hud.update({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      coins: this.runCoins,
      kills: this.runKills,
      wave: wState.wave,
      enemiesRemaining: wState.zombiesRemaining,
      boss: bossNow?.active ? { name: bossNow.name, hp: bossNow.hp, maxHp: bossNow.maxHp, colorHex: bossNow.colorHex } : null,
      shootingMode: settings.shootingMode,
      muted: !(settings.musicEnabled || settings.sfxEnabled),
      weapon: wDef,
      activeWeaponId: wDef?.id,
      ammoInMag: ammo.mag,
      reserveAmmo: ammo.reserve,
      magSize: activeStats?.magSize || wDef?.magSize || 12,
      isReloading: ammo.reloading,
      reloadProgress: ammo.reloadProgress,
      unlockedWeapons: this.saveManager.getData().unlockedWeapons,
      buffs: {
        damage: this.player.getBuffRemaining('damage'),
        speed: this.player.getBuffRemaining('speed'),
        shield: this.player.getBuffRemaining('shield')
      },
      reducedEffects: this.reducedEffects
    });
  }

  _cleanup() {
    this.scale.off('resize', this.onResize);
    this.events.off('resume', this._onResume, this);
    if (this._syncUiCameraFilter) {
      this.events.off('prerender', this._syncUiCameraFilter);
      this._syncUiCameraFilter = null;
    }
    if (this.uiCamera && this.cameras) {
      this.cameras.remove(this.uiCamera, true);
      this.uiCamera = null;
    }
    this._uiRoots = null;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('blur', this.onWindowBlur);
    this.input.off('wheel', this.onWheel);
    this.input.off('pointerdown', this.onPointerDown);
    this.input.off('pointerup', this.onPointerUp);
    this.input.off('pointerupoutside', this.onPointerUp);

    this.player.destroy();
    this.bossMgr.destroy();
    this.mapManager.destroy();
    this.zombies.forEach((z) => z.destroy());
    this.playerBullets.forEach((b) => b.destroy());
    this.enemyBullets.forEach((b) => b.destroy());
    this.pickups.forEach((p) => p.destroy());
    this.bloodDecals.forEach((d) => d.destroy());
    if (this.muzzleSprite) this.muzzleSprite.destroy();
    this.aimGfx.destroy();
    this.hud.destroy();
    this.joystick.destroy();
  }
}
