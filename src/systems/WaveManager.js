// Wave progression, zombie composition, intermission timing, and boss wave orchestration.
import { SpawnManager } from './SpawnManager.js';
import {
  getWaveDescriptor,
  getBossRotationForMap,
  pickEventEnemyType,
  computeZombieHpMult,
  computeEnemyDamageMult,
  computeZombieSpeedMult,
  computeBossHpMult,
  computeBossSpeedMult,
  computeRewardMult
} from './WaveDirector.js';

const INTERMISSION_MS = 4500;
const MAX_CONCURRENT_CAP = 34;
const MAX_SUMMONS_CAP = 6;
const MAX_BOSS_ESCORT_CAP = 10;

export class WaveManager {
  constructor() {
    this.mode = 'survival';
    this.mission = null;
    this.mapId = 'city';
    this.mapBossId = null;
    this.difficultyMult = 1.0;

    this.spawnManager = new SpawnManager();
    this.descriptor = null;
    this.prevModifier = null;

    this.wave = 0;
    this.phase = 'intermission'; // 'fighting' | 'intermission' | 'boss' | 'victory'
    this.totalInWave = 0;
    this.zombiesToSpawn = 0;
    this.killsInWave = 0;

    this.spawnTimerMs = 0;
    this.spawnIntervalMs = 1100;
    this.maxConcurrent = 16;

    this.miniBossQueue = [];
    this.miniBossTimerMs = 0;
    this.waveClearedRecoveryDrop = 0;

    this.intermissionTimerMs = 0;
    this.bossId = null;
    this.bossPending = false;
    this.bossActive = false;
    this.bossDefeated = false;
    this.activeSummons = 0;

    this.bossEscortCap = 0;
    this.bossEscortRemaining = 0;
    this.bossEscortIntervalMs = 4800;
    this.bossEscortTimerMs = 0;
  }

  start({
    mode = 'survival',
    mission = null,
    difficultyMult = 1.0,
    mapId = 'city',
    mapBossId = null
  } = {}) {
    this.mode = mode === 'campaign' ? 'campaign' : 'survival';
    this.mission = mission || null;
    this.mapId = this.mission?.mapId || mapId || 'city';
    this.mapBossId = mapBossId || null;
    this.difficultyMult = Number.isFinite(difficultyMult) && difficultyMult > 0 ? difficultyMult : 1.0;

    this.descriptor = null;
    this.prevModifier = null;
    this.wave = 0;
    this.intermissionTimerMs = 0;
    this.miniBossQueue = [];
    this.miniBossTimerMs = 0;
    this.waveClearedRecoveryDrop = 0;
    this.bossId = null;
    this.bossPending = false;
    this.bossActive = false;
    this.bossDefeated = false;
    this.activeSummons = 0;
    this.bossEscortCap = 0;
    this.bossEscortRemaining = 0;
    this.bossEscortTimerMs = 0;

    this._beginNextWave();
    const desc = this.descriptor;
    return {
      wave: this.wave,
      phase: this.phase,
      totalInWave: this.totalInWave,
      shouldSpawnBoss: false,
      bossId: this.bossId,
      tier: desc?.tier || null,
      tierLabel: desc?.tierLabel || '',
      eventType: desc?.eventType || 'standard',
      eventLabel: desc?.eventLabel || '',
      eventColorHex: desc?.eventColorHex || '#ffb347',
      modifier: desc?.modifier || null,
      modifierLabel: desc?.modifierLabel || null,
      isRecovery: Boolean(desc?.isRecovery),
      isBossWave: Boolean(desc?.isBossWave)
    };
  }

  _isBossWave(waveNum) {
    if (this.mode === 'campaign') {
      return Boolean(
        this.mission &&
          this.mission.bossWave &&
          waveNum === this.mission.wavesToClear
      );
    }
    return waveNum > 0 && waveNum % 5 === 0;
  }

  _resolveBossId(waveNum) {
    if (this.mode === 'campaign' && this.mission?.bossId) {
      return this.mission.bossId;
    }
    const rotation = getBossRotationForMap(this.mapId, this.mapBossId);
    const idx = Math.max(0, Math.floor(waveNum / 5) - 1) % rotation.length;
    return rotation[idx];
  }

  _computeWaveSize(waveNum, descriptor = null) {
    if (descriptor?.explicitWaveSize > 0) {
      return Math.max(5, Math.round(descriptor.explicitWaveSize * (0.85 + this.difficultyMult * 0.15)));
    }
    const effectiveWave = waveNum <= 15 ? waveNum : 15 + (waveNum - 15) * 0.55;
    const base = 6 + Math.round(effectiveWave * 3.8);
    const sizeMult = descriptor?.waveSizeMult ?? 1.0;
    return Math.max(5, Math.round(base * sizeMult * (0.85 + this.difficultyMult * 0.15)));
  }

  _beginNextWave() {
    this.wave += 1;
    this.phase = 'fighting';

    const desc = getWaveDescriptor(
      this.wave,
      this.mapId,
      this.mode,
      this.mission,
      this.prevModifier,
      this.mapBossId
    );
    this.descriptor = desc;
    if (desc.modifier) {
      this.prevModifier = desc.modifier;
    }

    this.miniBossQueue = Array.isArray(desc.miniBosses) ? [...desc.miniBosses] : [];
    this.miniBossTimerMs = 1600;

    this.zombiesToSpawn = this._computeWaveSize(this.wave, desc);
    this.totalInWave = this.zombiesToSpawn + this.miniBossQueue.length;
    this.killsInWave = 0;

    const baseInterval = Math.max(360, 1220 - Math.min(this.wave, 15) * 85 - (this.difficultyMult - 1) * 140);
    this.spawnIntervalMs = Math.max(300, Math.round(baseInterval * (desc.spawnIntervalMult || 1)));
    this.maxConcurrent = Math.min(MAX_CONCURRENT_CAP, 12 + this.wave * 2);
    this.spawnTimerMs = 350; // brisk first spawn

    const isBoss = Boolean(desc.isBossWave || this._isBossWave(this.wave));
    this.bossPending = isBoss;
    this.bossActive = false;
    this.bossDefeated = false;
    this.activeSummons = 0;
    this.bossId = isBoss ? (desc.bossId || this._resolveBossId(this.wave)) : null;

    this.bossEscortCap = isBoss
      ? Math.min(MAX_BOSS_ESCORT_CAP, Math.max(0, desc.escortCap || 6))
      : 0;
    this.bossEscortRemaining = this.bossEscortCap;
    this.bossEscortIntervalMs = desc.escortIntervalMs || 4800;
    this.bossEscortTimerMs = 2600;

    this.waveClearedRecoveryDrop = desc.isRecovery
      ? Math.max(1, desc.recoveryDrops || 2)
      : 0;
  }

  pickEnemyType(waveNum = this.wave) {
    return pickEventEnemyType(
      waveNum,
      this.mapId,
      this.descriptor,
      (w, m) => this.spawnManager.pickZombieType(w, m)
    );
  }

  getScalingForWave(waveNum = this.wave) {
    const desc = this.descriptor;
    const speedExtra = waveNum === this.wave ? (desc?.speedMultExtra || 1.0) : 1.0;
    return {
      zombieHpMult: computeZombieHpMult(waveNum, this.difficultyMult),
      enemyDamageMult: computeEnemyDamageMult(waveNum),
      zombieSpeedMult: Math.min(1.55, computeZombieSpeedMult(waveNum) * speedExtra),
      bossHpMult: computeBossHpMult(waveNum, this.difficultyMult),
      bossSpeedMult: computeBossSpeedMult(waveNum),
      rewardMult: Math.min(2.4, computeRewardMult(waveNum) * (desc?.coinMultExtra || 1.0)),
      enrageEnabled: desc?.enrageEnabled !== undefined ? Boolean(desc.enrageEnabled) : true
    };
  }

  _computeWaveReward(waveNum) {
    const coinExtra = this.descriptor?.coinMultExtra || 1.0;
    const base = 30 + Math.min(waveNum, 25) * 18;
    return Math.round(base * this.difficultyMult * computeRewardMult(waveNum) * coinExtra);
  }

  update(dtMs, activeEnemiesCount = 0) {
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    const active = Math.max(0, Math.floor(Number.isFinite(activeEnemiesCount) ? activeEnemiesCount : 0));
    const desc = this.descriptor;

    const result = {
      spawnQueue: [],
      miniBossQueue: [],
      shouldSpawnBoss: false,
      bossId: null,
      bossEscortSpawn: [],
      recoveryDrops: 0,
      waveStarted: false,
      waveCleared: false,
      waveReward: 0,
      victory: false,
      wave: this.wave,
      tier: desc?.tier || null,
      eventType: desc?.eventType || 'standard',
      eventLabel: desc?.eventLabel || '',
      modifier: desc?.modifier || null
    };

    if (this.phase === 'victory') {
      return result;
    }

    if (this.phase === 'intermission') {
      this.intermissionTimerMs -= dt;
      if (this.intermissionTimerMs <= 0) {
        this._beginNextWave();
        const nextDesc = this.descriptor;
        result.waveStarted = true;
        result.wave = this.wave;
        result.tier = nextDesc?.tier || null;
        result.eventType = nextDesc?.eventType || 'standard';
        result.eventLabel = nextDesc?.eventLabel || '';
        result.modifier = nextDesc?.modifier || null;
        if (this.waveClearedRecoveryDrop > 0) {
          result.recoveryDrops = this.waveClearedRecoveryDrop;
          this.waveClearedRecoveryDrop = 0;
        }
      }
      return result;
    }

    // Regular wave spawning + scheduled mini-boss entries
    if (this.phase === 'fighting' && (this.zombiesToSpawn > 0 || this.miniBossQueue.length > 0)) {
      let projectedActive = active;

      if (this.miniBossQueue.length > 0) {
        this.miniBossTimerMs -= dt;
        if (this.miniBossTimerMs <= 0 && projectedActive < this.maxConcurrent && projectedActive < MAX_CONCURRENT_CAP) {
          const kind = this.miniBossQueue.shift();
          result.miniBossQueue.push(kind);
          projectedActive += 1;
          this.miniBossTimerMs = 4500;
        }
      }

      if (this.zombiesToSpawn > 0) {
        this.spawnTimerMs -= dt;
        if (this.spawnTimerMs <= 0 && projectedActive < this.maxConcurrent && projectedActive < MAX_CONCURRENT_CAP) {
          const cap = Math.min(this.maxConcurrent, MAX_CONCURRENT_CAP);
          const batchSize =
            this.wave >= 4 && this.zombiesToSpawn >= 2 && projectedActive + 2 <= cap ? 2 : 1;
          for (let i = 0; i < batchSize; i += 1) {
            result.spawnQueue.push(this.pickEnemyType(this.wave));
            this.zombiesToSpawn -= 1;
          }
          this.spawnTimerMs = this.spawnIntervalMs;
        }
      }
      return result;
    }

    // Wait for spawned enemies to finish clearing before boss trigger / wave clear.
    if (
      this.phase === 'fighting' &&
      this.zombiesToSpawn === 0 &&
      this.miniBossQueue.length === 0 &&
      active === 0
    ) {
      if (this.bossPending && this.bossId) {
        this.bossPending = false;
        this.bossActive = true;
        this.phase = 'boss';
        this.bossEscortTimerMs = 2600;
        result.shouldSpawnBoss = true;
        result.bossId = this.bossId;
        return result;
      }

      return this._completeCurrentWave(result);
    }

    // Boss phase: controlled escort spawns + ends when boss is defeated.
    if (this.phase === 'boss') {
      if (!this.bossActive && this.bossDefeated) {
        return this._completeCurrentWave(result);
      }

      if (
        this.bossActive &&
        !this.bossDefeated &&
        this.bossEscortCap > 0 &&
        this.bossEscortRemaining > 0 &&
        this.activeSummons < MAX_SUMMONS_CAP
      ) {
        this.bossEscortTimerMs -= dt;
        const cap = Math.min(this.maxConcurrent, MAX_CONCURRENT_CAP);
        const escortLimit = Math.min(this.bossEscortCap, MAX_SUMMONS_CAP);
        if (this.bossEscortTimerMs <= 0 && active < cap && this.activeSummons < escortLimit) {
          const escortType =
            this.wave >= 10 ? (Math.random() < 0.45 ? 'runner' : Math.random() < 0.35 ? 'toxic' : 'walker') :
            (Math.random() < 0.35 ? 'runner' : 'walker');
          result.bossEscortSpawn.push(escortType);
          this.bossEscortRemaining -= 1;
          this.bossEscortTimerMs = this.bossEscortIntervalMs;
        }
      }
      return result;
    }

    return result;
  }

  _completeCurrentWave(result) {
    result.waveCleared = true;
    result.waveReward = this._computeWaveReward(this.wave);

    const targetWaves = this.mode === 'campaign' ? this.mission?.wavesToClear || 3 : null;
    if (targetWaves !== null && this.wave >= targetWaves) {
      this.phase = 'victory';
      result.victory = true;
    } else {
      this.phase = 'intermission';
      this.intermissionTimerMs = INTERMISSION_MS;
    }

    return result;
  }

  onSummonSpawned(count = 1) {
    const safeCount =
      typeof count === 'number' && Number.isFinite(count) && count > 0
        ? Math.floor(count)
        : 0;
    this.activeSummons += safeCount;
  }

  onSummonKilled() {
    this.activeSummons = Math.max(0, this.activeSummons - 1);
  }

  onZombieKilled(isSummon = false) {
    if (isSummon) {
      this.onSummonKilled();
      return;
    }
    this.killsInWave += 1;
  }

  onBossKilled() {
    this.bossActive = false;
    this.bossDefeated = true;
  }

  getState() {
    const remainingFromKills = Math.max(0, this.totalInWave - this.killsInWave);
    let zombiesRemaining = 0;
    if (this.phase === 'boss') {
      zombiesRemaining = (this.bossActive ? 1 : 0) + this.activeSummons;
    } else if (this.phase === 'fighting') {
      zombiesRemaining =
        Math.max(this.zombiesToSpawn + this.miniBossQueue.length, remainingFromKills) +
        this.activeSummons;
    }

    let progress = 0;
    if (this.phase === 'victory') {
      progress = 1;
    } else if (this.phase === 'intermission') {
      progress = 1;
    } else if (this.phase === 'boss') {
      progress = this.bossDefeated ? 1 : 0.85;
    } else if (this.totalInWave > 0) {
      progress = Math.min(1, Math.max(0, this.killsInWave / this.totalInWave));
    }

    const desc = this.descriptor;
    const intermissionMs =
      this.phase === 'intermission' ? Math.max(0, this.intermissionTimerMs) : 0;

    return {
      wave: this.wave,
      phase: this.phase,
      zombiesToSpawn: this.zombiesToSpawn,
      zombiesRemaining,
      activeSummons: this.activeSummons,
      hasRemainingSummons: this.activeSummons > 0,
      totalInWave: this.totalInWave,
      intermissionMs,
      intermissionSec:
        this.phase === 'intermission'
          ? Math.max(0, Math.ceil(intermissionMs / 1000))
          : 0,
      progress,
      bossId: this.bossId,
      bossActive: this.bossActive,
      mode: this.mode,
      targetWaves: this.mode === 'campaign' ? this.mission?.wavesToClear || 3 : null,
      tier: desc?.tier?.id || 1,
      tierLabel: desc?.tierLabel || 'TIER I — OUTBREAK',
      tierColorHex: desc?.tierColorHex || '#ffb347',
      eventType: desc?.eventType || 'standard',
      eventLabel: desc?.eventLabel || '',
      eventColorHex: desc?.eventColorHex || '#ffb347',
      modifier: desc?.modifier || null,
      modifierLabel: desc?.modifierLabel || null,
      isRecovery: Boolean(desc?.isRecovery),
      isBossWave: Boolean(desc?.isBossWave),
      miniBossesRemaining: this.miniBossQueue.length,
      bossEscortRemaining: this.bossEscortRemaining
    };
  }
}

export default WaveManager;
