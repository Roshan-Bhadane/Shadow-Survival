import { SaveManager } from '../systems/SaveManager.js';
import { CosmeticSaveManager } from '../systems/CosmeticSaveManager.js';
import { AchievementManager } from '../systems/AchievementManager.js';
import { AudioManager } from '../systems/AudioManager.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create() {
    // Initialize persistent singletons once in the global Phaser registry
    let saveManager = this.registry.get('saveManager');
    if (!saveManager) {
      saveManager = new SaveManager();
      this.registry.set('saveManager', saveManager);
    }

    let cosmeticSaveManager = this.registry.get('cosmeticSaveManager');
    if (!cosmeticSaveManager) {
      cosmeticSaveManager = new CosmeticSaveManager();
      this.registry.set('cosmeticSaveManager', cosmeticSaveManager);
    }

    let achievementManager = this.registry.get('achievementManager');
    if (!achievementManager) {
      achievementManager = new AchievementManager(saveManager);
      this.registry.set('achievementManager', achievementManager);
    }

    let audioManager = this.registry.get('audioManager');
    if (!audioManager) {
      audioManager = new AudioManager(saveManager);
      this.registry.set('audioManager', audioManager);
    }

    // Unlock Web Audio cleanly on first user gesture
    const unlockOnce = () => {
      try {
        audioManager.unlock();
      } catch {
        // Ignore if browser rejects early unlock
      }
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });

    // Prevent arrow keys / Space from scrolling the page while playing
    if (!window.__shadowSurvivalKeyGuard) {
      window.__shadowSurvivalKeyGuard = true;
      window.addEventListener(
        'keydown',
        (e) => {
          if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
            e.preventDefault();
          }
        },
        { passive: false }
      );
    }

    this.scene.start('PreloadScene');
  }
}

export default BootScene;
