// Wave progression, zombie composition, intermission timing, and boss wave orchestration.

const INTERMISSION_MS = 4500;
const BOSS_ROTATION = ['butcher', 'plague', 'juggernaut'];

export class WaveManager {
  constructor() {
    this.mode = 'survival';
    this.mission = null;
    this.difficultyMult = 1.0;

    this.wave = 0;
    this.phase = 'intermission'; // 'fighting' | 'intermission' | 'boss' | 'victory'
    this.totalInWave = 0;
    this.zombiesToSpawn = 0;
    this.killsInWave = 0;

    this.spawnTimerMs = 0;
    this.spawnIntervalMs = 1100;
    this.maxConcurrent = 16;

    this.intermissionTimerMs = 0;
    this.bossId = null;
    this.bossPending = false;
    this.bossActive = false;
    this.bossDefeated = false;
    this.activeSummons = 0;
  }

  start({ mode = 'survival', mission = null, difficultyMult = 1.0 } = {}) {
    this.mode = mode === 'campaign' ? 'campaign' : 'survival';
    this.mission = mission || null;
    this.difficultyMult = Number.isFinite(difficultyMult) && difficultyMult > 0 ? difficultyMult : 1.0;

    this.wave = 0;
    this.intermissionTimerMs = 0;
    this.bossId = null;
    this.bossPending = false;
    this.bossActive = false;
    this.bossDefeated = false;
    this.activeSummons = 0;

    this._beginNextWave();
    return {
      wave: this.wave,
      phase: this.phase,
      totalInWave: this.totalInWave,
      shouldSpawnBoss: false,
      bossId: this.bossId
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
    const idx = Math.max(0, Math.floor(waveNum / 5) - 1) % BOSS_ROTATION.length;
    return BOSS_ROTATION[idx];
  }

  _computeWaveSize(waveNum) {
    const base = 6 + Math.round(waveNum * 3.8);
    return Math.max(5, Math.round(base * (0.85 + this.difficultyMult * 0.15)));
  }

  _beginNextWave() {
    this.wave += 1;
    this.phase = 'fighting';
    this.totalInWave = this._computeWaveSize(this.wave);
    this.zombiesToSpawn = this.totalInWave;
    this.killsInWave = 0;

    this.spawnIntervalMs = Math.max(360, 1220 - this.wave * 85 - (this.difficultyMult - 1) * 140);
    this.maxConcurrent = Math.min(34, 12 + this.wave * 2);
    this.spawnTimerMs = 350; // brisk first spawn

    const isBoss = this._isBossWave(this.wave);
    this.bossPending = isBoss;
    this.bossActive = false;
    this.bossDefeated = false;
    this.activeSummons = 0;
    this.bossId = isBoss ? this._resolveBossId(this.wave) : null;
  }

  pickEnemyType(waveNum = this.wave) {
    const r = Math.random();
    if (waveNum <= 1) {
      return r < 0.8 ? 'walker' : 'runner';
    }
    if (waveNum === 2) {
      if (r < 0.6) return 'walker';
      if (r < 0.92) return 'runner';
      return 'toxic';
    }
    if (waveNum === 3) {
      if (r < 0.45) return 'walker';
      if (r < 0.72) return 'runner';
      if (r < 0.88) return 'toxic';
      return 'tank';
    }
    if (waveNum === 4) {
      if (r < 0.34) return 'walker';
      if (r < 0.58) return 'runner';
      if (r < 0.76) return 'toxic';
      if (r < 0.9) return 'tank';
      return 'elite';
    }
    // Wave 5+
    if (r < 0.26) return 'walker';
    if (r < 0.48) return 'runner';
    if (r < 0.66) return 'toxic';
    if (r < 0.84) return 'tank';
    return 'elite';
  }

  _computeWaveReward(waveNum) {
    return Math.round((30 + waveNum * 18) * this.difficultyMult);
  }

  update(dtMs, activeEnemiesCount = 0) {
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    const active = Math.max(0, Math.floor(Number.isFinite(activeEnemiesCount) ? activeEnemiesCount : 0));

    const result = {
      spawnQueue: [],
      shouldSpawnBoss: false,
      bossId: null,
      waveStarted: false,
      waveCleared: false,
      waveReward: 0,
      victory: false,
      wave: this.wave
    };

    if (this.phase === 'victory') {
      return result;
    }

    if (this.phase === 'intermission') {
      this.intermissionTimerMs -= dt;
      if (this.intermissionTimerMs <= 0) {
        this._beginNextWave();
        result.waveStarted = true;
        result.wave = this.wave;
      }
      return result;
    }

    // Regular wave spawning
    if (this.phase === 'fighting' && this.zombiesToSpawn > 0) {
      this.spawnTimerMs -= dt;
      if (this.spawnTimerMs <= 0 && active < this.maxConcurrent) {
        const batchSize =
          this.wave >= 4 && this.zombiesToSpawn >= 2 && active + 2 <= this.maxConcurrent ? 2 : 1;
        for (let i = 0; i < batchSize; i += 1) {
          result.spawnQueue.push(this.pickEnemyType(this.wave));
          this.zombiesToSpawn -= 1;
        }
        this.spawnTimerMs = this.spawnIntervalMs;
      }
      return result;
    }

    // Wait for spawned enemies to finish clearing before boss trigger / wave clear.
    if (this.phase === 'fighting' && this.zombiesToSpawn === 0 && active === 0) {
      if (this.bossPending && this.bossId) {
        this.bossPending = false;
        this.bossActive = true;
        this.phase = 'boss';
        result.shouldSpawnBoss = true;
        result.bossId = this.bossId;
        return result;
      }

      return this._completeCurrentWave(result);
    }

    // Boss phase ends when boss is defeated (and ideally minions cleared).
    if (this.phase === 'boss' && !this.bossActive && this.bossDefeated) {
      return this._completeCurrentWave(result);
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
      zombiesRemaining = Math.max(this.zombiesToSpawn, remainingFromKills) + this.activeSummons;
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

    return {
      wave: this.wave,
      phase: this.phase,
      zombiesToSpawn: this.zombiesToSpawn,
      zombiesRemaining,
      activeSummons: this.activeSummons,
      hasRemainingSummons: this.activeSummons > 0,
      totalInWave: this.totalInWave,
      intermissionSec:
        this.phase === 'intermission'
          ? Math.max(0, Math.ceil(this.intermissionTimerMs / 1000))
          : 0,
      progress,
      bossId: this.bossId,
      bossActive: this.bossActive,
      mode: this.mode,
      targetWaves: this.mode === 'campaign' ? this.mission?.wavesToClear || 3 : null
    };
  }
}

export default WaveManager;
