export type Team = 'ALLY' | 'ENEMY';
export type Stance = 'STAND' | 'CROUCH' | 'SLIDE';
export type WeaponId = 'm416' | 'pistol';
export type FireMode = 'AUTO' | 'SINGLE';
export type OpticMode =
  | 'IRON'
  | 'RED_DOT'
  | 'SCOPE_2X'
  | 'SCOPE_3X'
  | 'SCOPE_4X'
  | 'SCOPE_6X';
export type Difficulty = 'EASY' | 'NORMAL' | 'PRO';
export type QualityPreset = 'LOW' | 'MEDIUM' | 'HIGH';
export type CharacterSkinId = 'BIG_TIME' | 'CRIMSON' | 'ARCTIC' | 'OPERATOR';
export type GunSkinId =
  | 'HK416_CUSTOM'
  | 'BIG_TIME_GREEN'
  | 'CRIMSON_CYBER'
  | 'CARBON_GOLD'
  | 'ARCTIC_TITANIUM';

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  slotLabel: string;
  fireModes: FireMode[];
  rpm: number;
  damage: {
    head: number;
    chest: number;
    limb: number;
  };
  armorPenetration: number;
  magSize: number;
  reserveAmmo: number;
  reloadSec: number;
  swapSec: number;
  adsTimeMs: number;
  adsFov: number;
  hipSpreadDeg: number;
  adsSpreadDeg: number;
  moveSpeedMultiplier: number;
  recoil: {
    pitchUp: number;
    yawJitter: number;
    recoverySpeed: number;
  };
}

export interface WeaponRuntimeState {
  id: WeaponId;
  mag: number;
  reserve: number;
  fireMode: FireMode;
}

export interface MatchConfig {
  teamSize: 1 | 2 | 4;
  killLimit: 15 | 20 | 30 | 50;
  difficulty: Difficulty;
  quality: QualityPreset;
  callsign: string;
  characterSkin: CharacterSkinId;
  gunSkin: GunSkinId;
}

export interface GameSettings {
  fov: number;
  sensitivity: number;
  adsSensitivityMultiplier: number;
  masterVolume: number;
  toggleCrouch: boolean;
  quality: QualityPreset;
  characterSkin: CharacterSkinId;
  gunSkin: GunSkinId;
}

export interface ParticipantStats {
  id: string;
  name: string;
  team: Team;
  isPlayer: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  alive: boolean;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponName: string;
  isHeadshot: boolean;
  timestamp: number;
}

export interface MinimapUnit {
  x: number;
  z: number;
  yaw: number;
  team: Team;
  isPlayer: boolean;
  alive: boolean;
}

export interface HudSnapshot {
  hp: number;
  armor: number;
  stance: Stance;
  allyScore: number;
  enemyScore: number;
  killLimit: number;
  timeRemainingSec: number;
  fps: number;
  activeWeapon: WeaponDefinition;
  activeState: WeaponRuntimeState;
  allStates: Record<WeaponId, WeaponRuntimeState>;
  isAds: boolean;
  adsAlpha: number;
  opticMode: OpticMode;
  isReloading: boolean;
  reloadProgress: number;
  isSwapping: boolean;
  spreadPx: number;
  pointerLocked: boolean;
  respawnSec: number;
  spawnShieldSec: number;
  matchEnded: boolean;
  winner: Team | 'DRAW' | null;
  participants: ParticipantStats[];
  killFeed: KillFeedEntry[];
  minimapUnits: MinimapUnit[];
  arenaHalfExtent: number;
}

export interface ModelTransformConfig {
  file: string;
  scale: number;
  position?: [number, number, number];
  adsPosition?: [number, number, number];
  rotationYDeg?: number;
  rotationDeg?: [number, number, number];
}

export interface CustomModelsConfig {
  map: ModelTransformConfig;
  character: ModelTransformConfig;
  m416Fpp: ModelTransformConfig;
  pistolFpp: ModelTransformConfig;
}
