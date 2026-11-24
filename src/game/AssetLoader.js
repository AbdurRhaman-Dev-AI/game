/**
 * AssetLoader.js — Centralized sprite and image loader
 * Preloads and caches character frames, monster animations, and dungeon environments.
 */

class AssetLoader {
  constructor() {
    this.images = new Map();
    this.loaded = false;
  }

  loadImage(key, src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.images.set(key, img);
        resolve(img);
      };
      img.onerror = () => {
        console.warn(`AssetLoader: failed to load ${src}`);
        resolve(null);
      };
      img.src = src;
    });
  }

  async preloadAll(onProgress) {
    const assetList = [];

    // Seamless Background & Home Screen Assets
    assetList.push({ key: 'bg', src: 'assets/background_seamless.png' });
    assetList.push({ key: 'home_bg', src: 'assets/home_bg_clean.jpg' });
    assetList.push({ key: 'avatar', src: 'assets/avatar.png' });
    assetList.push({ key: 'event_card', src: 'assets/event_card.png' });
    assetList.push({ key: 'start_crest', src: 'assets/start_crest.png' });

    // Player Sprites (from high-res animation GIFs: Running, Jump, Sword Attack, Magic Attack, Lost)
    const playerAnims = {
      idle: 6,
      run: 30,
      walk: 6,
      jump: 30,
      fall: 4,
      crouch: 4,
      die: 30,
      attack: 30,
      hurt: 4,
      special: 30
    };

    for (const [anim, count] of Object.entries(playerAnims)) {
      for (let i = 0; i < count; i++) {
        assetList.push({
          key: `player_${anim}_${i}`,
          src: `assets/sprites/player/${anim}_${i}.png?v=2`
        });
      }
    }
    assetList.push({ key: 'player_showcase', src: 'assets/sprites/player/showcase.png' });

    // Enemy Sprites
    const enemyAnims = {
      slime: 6,
      bat: 5,
      skeleton: 6,
      goblin: 6,
      ghost: 6,
      fireDemon: 5,
      darkKnight: 6,
      necromancer: 6,
      demonLord: 4
    };

    for (const [enemy, count] of Object.entries(enemyAnims)) {
      for (let i = 0; i < count; i++) {
        assetList.push({
          key: `enemy_${enemy}_${i}`,
          src: `assets/sprites/enemies/${enemy}_${i}.png`
        });
      }
    }

    let loadedCount = 0;
    const total = assetList.length;

    await Promise.all(
      assetList.map(async (item) => {
        await this.loadImage(item.key, item.src);
        loadedCount++;
        if (onProgress) {
          onProgress(Math.round((loadedCount / total) * 100));
        }
      })
    );

    this.loaded = true;
    return true;
  }

  get(key) {
    return this.images.get(key) || null;
  }
}

export const assets = new AssetLoader();
export default assets;
