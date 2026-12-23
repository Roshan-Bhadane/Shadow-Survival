import { COLORS, FONTS, GAME_INFO } from '../config.js';
import { registerEntityAnimations } from '../entities/Player.js';

const SHEET_DEFS = [
  { key: 'player_sheet', rawKey: 'player_sheet_raw', url: './assets/player/player_sheet.svg', frameWidth: 96, frameHeight: 96 },
  { key: 'zombie_walker_sheet', rawKey: 'zombie_walker_raw', url: './assets/zombies/zombie_walker_sheet.svg', frameWidth: 96, frameHeight: 96 },
  { key: 'zombie_runner_sheet', rawKey: 'zombie_runner_raw', url: './assets/zombies/zombie_runner_sheet.svg', frameWidth: 96, frameHeight: 96 },
  { key: 'zombie_tank_sheet', rawKey: 'zombie_tank_raw', url: './assets/zombies/zombie_tank_sheet.svg', frameWidth: 96, frameHeight: 96 },
  { key: 'zombie_toxic_sheet', rawKey: 'zombie_toxic_raw', url: './assets/zombies/zombie_toxic_sheet.svg', frameWidth: 96, frameHeight: 96 },
  { key: 'zombie_elite_sheet', rawKey: 'zombie_elite_raw', url: './assets/zombies/zombie_elite_sheet.svg', frameWidth: 96, frameHeight: 96 },
  { key: 'boss_butcher_sheet', rawKey: 'boss_butcher_raw', url: './assets/bosses/boss_butcher_sheet.svg', frameWidth: 144, frameHeight: 144 },
  { key: 'boss_plague_sheet', rawKey: 'boss_plague_raw', url: './assets/bosses/boss_plague_sheet.svg', frameWidth: 144, frameHeight: 144 },
  { key: 'boss_juggernaut_sheet', rawKey: 'boss_juggernaut_raw', url: './assets/bosses/boss_juggernaut_sheet.svg', frameWidth: 144, frameHeight: 144 }
];

const STATIC_ASSETS = [
  // Ground tiles (256x256)
  { key: 'ground_city', url: './assets/maps/ground_city.svg' },
  { key: 'ground_forest', url: './assets/maps/ground_forest.svg' },
  { key: 'ground_military', url: './assets/maps/ground_military.svg' },

  // Weapons (120x48)
  { key: 'weapon_pistol', url: './assets/weapons/weapon_pistol.svg' },
  { key: 'weapon_shotgun', url: './assets/weapons/weapon_shotgun.svg' },
  { key: 'weapon_rifle', url: './assets/weapons/weapon_rifle.svg' },
  { key: 'weapon_sniper', url: './assets/weapons/weapon_sniper.svg' },
  { key: 'weapon_hmg', url: './assets/weapons/weapon_hmg.svg' },

  // Projectiles & FX
  { key: 'proj_bullet', url: './assets/projectiles/proj_bullet.svg' },
  { key: 'proj_toxic', url: './assets/projectiles/proj_toxic.svg' },
  { key: 'fx_muzzle', url: './assets/effects/fx_muzzle.svg' },
  { key: 'fx_blood', url: './assets/effects/fx_blood.svg' },

  // Environment props (8)
  { key: 'prop_car', url: './assets/environments/prop_car.svg' },
  { key: 'prop_barricade', url: './assets/environments/prop_barricade.svg' },
  { key: 'prop_building', url: './assets/environments/prop_building.svg' },
  { key: 'prop_tree', url: './assets/environments/prop_tree.svg' },
  { key: 'prop_rock', url: './assets/environments/prop_rock.svg' },
  { key: 'prop_container', url: './assets/environments/prop_container.svg' },
  { key: 'prop_sandbag', url: './assets/environments/prop_sandbag.svg' },
  { key: 'prop_bunker', url: './assets/environments/prop_bunker.svg' },

  // Pickups (6)
  { key: 'pickup_health', url: './assets/pickups/pickup_health.svg' },
  { key: 'pickup_ammo', url: './assets/pickups/pickup_ammo.svg' },
  { key: 'pickup_damage', url: './assets/pickups/pickup_damage.svg' },
  { key: 'pickup_speed', url: './assets/pickups/pickup_speed.svg' },
  { key: 'pickup_shield', url: './assets/pickups/pickup_shield.svg' },
  { key: 'pickup_coin', url: './assets/pickups/pickup_coin.svg' },

  // UI icons (19 including favicon)
  { key: 'icon_play', url: './assets/ui/icon_play.svg' },
  { key: 'icon_pause', url: './assets/ui/icon_pause.svg' },
  { key: 'icon_sound_on', url: './assets/ui/icon_sound_on.svg' },
  { key: 'icon_sound_off', url: './assets/ui/icon_sound_off.svg' },
  { key: 'icon_settings', url: './assets/ui/icon_settings.svg' },
  { key: 'icon_trophy', url: './assets/ui/icon_trophy.svg' },
  { key: 'icon_skull', url: './assets/ui/icon_skull.svg' },
  { key: 'icon_wave', url: './assets/ui/icon_wave.svg' },
  { key: 'icon_boss', url: './assets/ui/icon_boss.svg' },
  { key: 'icon_gun', url: './assets/ui/icon_gun.svg' },
  { key: 'icon_shop', url: './assets/ui/icon_shop.svg' },
  { key: 'icon_campaign', url: './assets/ui/icon_campaign.svg' },
  { key: 'icon_home', url: './assets/ui/icon_home.svg' },
  { key: 'icon_restart', url: './assets/ui/icon_restart.svg' },
  { key: 'icon_arrow_left', url: './assets/ui/icon_arrow_left.svg' },
  { key: 'icon_lock', url: './assets/ui/icon_lock.svg' },
  { key: 'icon_check', url: './assets/ui/icon_check.svg' },
  { key: 'icon_reload', url: './assets/ui/icon_reload.svg' },
  { key: 'icon_favicon', url: './assets/ui/favicon.svg' }
];

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('PreloadScene');
  }

  preload() {
    const width = this.scale.width;
    const height = this.scale.height;
    const barW = Math.min(width - 56, 380);
    const barH = 14;
    const barX = width / 2 - barW / 2;
    const barY = height / 2 + 28;

    // Dark crimson loading background
    const bg = this.add.graphics();
    bg.fillStyle(COLORS.bgVoid, 1);
    bg.fillRect(0, 0, width, height);
    bg.fillStyle(COLORS.blood, 0.14);
    bg.fillCircle(width / 2, height / 2 - 20, Math.min(width, height) * 0.38);

    const title = this.add.text(width / 2, height / 2 - 36, GAME_INFO.title, {
      fontFamily: FONTS.display,
      fontSize: width < 500 ? '34px' : '48px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 4
    }).setOrigin(0.5);

    const status = this.add.text(width / 2, height / 2 + 6, 'PREPARING CONTAINMENT ZONE...', {
      fontFamily: FONTS.body,
      fontSize: '12px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 2
    }).setOrigin(0.5);

    const frame = this.add.graphics();
    frame.fillStyle(0x111419, 0.95);
    frame.fillRoundedRect(barX - 3, barY - 3, barW + 6, barH + 6, 5);
    frame.lineStyle(1.5, COLORS.blood, 0.85);
    frame.strokeRoundedRect(barX - 3, barY - 3, barW + 6, barH + 6, 5);

    const fill = this.add.graphics();
    const pctText = this.add.text(width / 2, barY + barH + 18, '0%', {
      fontFamily: FONTS.display,
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#ced4da'
    }).setOrigin(0.5);

    this.load.on('progress', (val) => {
      fill.clear();
      fill.fillStyle(COLORS.blood, 0.95);
      fill.fillRoundedRect(barX, barY, Math.max(6, barW * val), barH, 3);
      fill.fillStyle(0xff6b6b, 0.45);
      fill.fillRect(barX + 2, barY + 2, Math.max(2, (barW - 4) * val), 4);
      pctText.setText(`${Math.round(val * 100)}%`);
    });

    this.load.on('complete', () => {
      status.setText('DEPLOYING...');
      title.setAlpha(1);
    });

    // Load SVG sprite sheets as raw images so we can slice them cleanly with addSpriteSheet
    for (const sheet of SHEET_DEFS) {
      this.load.image(sheet.rawKey, sheet.url);
    }

    // Load all static SVG assets
    for (const asset of STATIC_ASSETS) {
      this.load.image(asset.key, asset.url);
    }
  }

  create() {
    // Slice raw SVG sheets into uniform sprite sheets matching Player/Zombie/Boss expectations
    for (const sheet of SHEET_DEFS) {
      if (this.textures.exists(sheet.key)) continue;
      if (!this.textures.exists(sheet.rawKey)) continue;
      const source = this.textures.get(sheet.rawKey).getSourceImage();
      if (source) {
        this.textures.addSpriteSheet(sheet.key, source, {
          frameWidth: sheet.frameWidth,
          frameHeight: sheet.frameHeight
        });
      }
    }

    // Generate soft circular particle texture `fx_dot`
    if (!this.textures.exists('fx_dot')) {
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(0xffffff, 0.25);
      g.fillCircle(8, 8, 8);
      g.fillStyle(0xffffff, 0.55);
      g.fillCircle(8, 8, 5);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(8, 8, 2.6);
      g.generateTexture('fx_dot', 16, 16);
      g.destroy();
    }

    // Register all player, zombie, and boss sprite sheet animations once
    registerEntityAnimations(this);

    this.scene.start('MainMenuScene');
  }
}

export default PreloadScene;
