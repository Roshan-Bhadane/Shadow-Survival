import Phaser from 'phaser';
import './styles/main.css';
import { COLORS } from './config.js';
import { BootScene } from './scenes/BootScene.js';
import { PreloadScene } from './scenes/PreloadScene.js';
import { MainMenuScene } from './scenes/MainMenuScene.js';
import { GameScene } from './scenes/GameScene.js';
import { PauseScene } from './scenes/PauseScene.js';
import { GameOverScene } from './scenes/GameOverScene.js';
import { CampaignScene } from './scenes/CampaignScene.js';
import { ShopScene } from './scenes/ShopScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { AchievementsScene } from './scenes/AchievementsScene.js';
import { ControlCustomizerScene } from './scenes/ControlCustomizerScene.js';
import { SurvivorCustomizationScene } from './scenes/SurvivorCustomizationScene.js';
import { installOrientationGuard } from './utils/mobileViewport.js';
import { registerServiceWorker } from './utils/pwa.js';
import {
  DEFAULT_MAX_DPR,
  getEffectiveDpr,
  installHighDpiCanvas,
  installTextDprDefault
} from './utils/displayDpi.js';

// Ensure Phaser Text objects rasterize crisply at capped DPR without per-object config
installTextDprDefault(Phaser, () => getEffectiveDpr(window.devicePixelRatio || 1, DEFAULT_MAX_DPR));

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: COLORS.bgVoid,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight
  },
  render: {
    antialias: true,
    pixelArt: false,
    powerPreference: 'high-performance'
  },
  input: {
    activePointers: 3
  },
  scene: [
    BootScene,
    PreloadScene,
    MainMenuScene,
    GameScene,
    PauseScene,
    GameOverScene,
    CampaignScene,
    ShopScene,
    SettingsScene,
    AchievementsScene,
    ControlCustomizerScene,
    SurvivorCustomizationScene
  ]
};

const game = new Phaser.Game(config);
installHighDpiCanvas(game, DEFAULT_MAX_DPR);

let pausedByOrientation = false;
installOrientationGuard({
  game,
  onBlockedChange(blocked) {
    try {
      const gs = game.scene?.keys?.GameScene;
      if (blocked) {
        if (gs) {
          gs.mouseDown = false;
          if (gs.joystick && typeof gs.joystick.resetAll === 'function') {
            gs.joystick.resetAll();
          }
          if (gs.sys?.isActive?.() && !game.scene.isPaused('GameScene')) {
            game.scene.pause('GameScene');
            pausedByOrientation = true;
          }
        }
      } else {
        if (pausedByOrientation && gs && game.scene.isPaused('GameScene')) {
          game.scene.resume('GameScene');
        }
        pausedByOrientation = false;
        if (game.scale && typeof game.scale.refresh === 'function') {
          game.scale.refresh();
        }
      }
    } catch {
      // Safe guard during initial boot transitions
    }
  }
});

registerServiceWorker();
