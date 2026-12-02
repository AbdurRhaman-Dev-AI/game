import { Color3, DynamicTexture, PBRMaterial, Scene } from '@babylonjs/core';
import type { CharacterSkinId, GunSkinId } from '../types';

export interface CharacterSkinSpec {
  id: CharacterSkinId;
  label: string;
  baseHex: string;
  accentHex: string;
  gloveHex: string;
  emissiveColor: Color3;
}

export interface GunSkinSpec {
  id: GunSkinId;
  label: string;
  baseHex: string;
  stripeHex: string;
  accentHex: string;
  metallic: number;
  roughness: number;
  emissiveColor: Color3;
}

export const CHARACTER_SKINS: Record<CharacterSkinId, CharacterSkinSpec> = {
  BIG_TIME: {
    id: 'BIG_TIME',
    label: 'Big-Time (Black & Green)',
    baseHex: '#0d1015',
    accentHex: '#22ff55',
    gloveHex: '#151921',
    emissiveColor: new Color3(0.14, 1.0, 0.35),
  },
  CRIMSON: {
    id: 'CRIMSON',
    label: 'Crimson Spider',
    baseHex: '#100e12',
    accentHex: '#ef4444',
    gloveHex: '#18141b',
    emissiveColor: new Color3(0.95, 0.22, 0.22),
  },
  ARCTIC: {
    id: 'ARCTIC',
    label: 'Arctic Stealth',
    baseHex: '#cbd5e1',
    accentHex: '#38bdf8',
    gloveHex: '#1e293b',
    emissiveColor: new Color3(0.22, 0.74, 0.98),
  },
  OPERATOR: {
    id: 'OPERATOR',
    label: 'Classic Operator',
    baseHex: '#d8b49a',
    accentHex: '#3b4a33',
    gloveHex: '#2f3828',
    emissiveColor: Color3.Black(),
  },
};

export const GUN_SKINS: Record<GunSkinId, GunSkinSpec> = {
  HK416_CUSTOM: {
    id: 'HK416_CUSTOM',
    label: 'HK416 White/Red (Custom)',
    baseHex: '#e2e8f0',
    stripeHex: '#111827',
    accentHex: '#ef4444',
    metallic: 0.45,
    roughness: 0.38,
    emissiveColor: new Color3(0.2, 0.02, 0.02),
  },
  BIG_TIME_GREEN: {
    id: 'BIG_TIME_GREEN',
    label: 'Big-Time Neon Green',
    baseHex: '#11161d',
    stripeHex: '#1c2430',
    accentHex: '#22ff55',
    metallic: 0.65,
    roughness: 0.32,
    emissiveColor: new Color3(0.14, 1.0, 0.35),
  },
  CRIMSON_CYBER: {
    id: 'CRIMSON_CYBER',
    label: 'Crimson Cyber',
    baseHex: '#181116',
    stripeHex: '#2d141d',
    accentHex: '#ef4444',
    metallic: 0.72,
    roughness: 0.3,
    emissiveColor: new Color3(0.9, 0.16, 0.18),
  },
  CARBON_GOLD: {
    id: 'CARBON_GOLD',
    label: 'Carbon & Gold Elite',
    baseHex: '#14161a',
    stripeHex: '#252932',
    accentHex: '#f59e0b',
    metallic: 0.85,
    roughness: 0.26,
    emissiveColor: new Color3(0.42, 0.26, 0.04),
  },
  ARCTIC_TITANIUM: {
    id: 'ARCTIC_TITANIUM',
    label: 'Arctic Titanium',
    baseHex: '#dbe4ef',
    stripeHex: '#64748b',
    accentHex: '#38bdf8',
    metallic: 0.55,
    roughness: 0.34,
    emissiveColor: new Color3(0.12, 0.48, 0.72),
  },
};

export function createHandSuitMaterial(
  scene: Scene,
  skinId: CharacterSkinId,
  isGlove: boolean
): PBRMaterial {
  const spec = CHARACTER_SKINS[skinId];
  const mat = new PBRMaterial(`fpp_hand_${skinId}_${isGlove ? 'glove' : 'sleeve'}`, scene);
  mat.environmentIntensity = 1.05;
  mat.metallic = isGlove ? 0.25 : 0.15;
  mat.roughness = isGlove ? 0.55 : 0.62;

  const size = 256;
  const albedo = new DynamicTexture(
    `tex_hand_albedo_${skinId}_${isGlove}`,
    size,
    scene,
    true
  );
  const ctx = albedo.getContext();

  // Suit base fill
  ctx.fillStyle = isGlove ? spec.gloveHex : spec.baseHex;
  ctx.fillRect(0, 0, size, size);

  // Carbon/hex mesh pattern
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 16) {
    for (let x = 0; x < size; x += 16) {
      ctx.strokeRect(x, y, 16, 16);
    }
  }

  // Glowing Spider-Man Big-Time tactical stripes & chevrons (high coverage across UVs)
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = isGlove ? 7 : 9;
  for (let y = 24; y < size; y += 52) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size * 0.5, y + 18);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  albedo.update();
  mat.albedoTexture = albedo;

  if (!spec.emissiveColor.equals(Color3.Black())) {
    const emTex = new DynamicTexture(
      `tex_hand_em_${skinId}_${isGlove}`,
      size,
      scene,
      true
    );
    const ectx = emTex.getContext();
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);
    ectx.strokeStyle = spec.accentHex;
    ectx.lineWidth = isGlove ? 6 : 8;
    for (let y = 24; y < size; y += 52) {
      ectx.beginPath();
      ectx.moveTo(0, y);
      ectx.lineTo(size * 0.5, y + 18);
      ectx.lineTo(size, y);
      ectx.stroke();
    }
    emTex.update();

    mat.emissiveTexture = emTex;
    mat.emissiveColor = new Color3(1, 1, 1);
  }

  return mat;
}

export function createGunSkinMaterial(scene: Scene, skinId: GunSkinId): PBRMaterial {
  const spec = GUN_SKINS[skinId];
  const mat = new PBRMaterial(`fpp_gun_${skinId}`, scene);
  mat.environmentIntensity = 1.15;
  mat.metallic = spec.metallic;
  mat.roughness = spec.roughness;

  const size = 256;
  const albedo = new DynamicTexture(`tex_gun_albedo_${skinId}`, size, scene, true);
  const ctx = albedo.getContext();

  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(0, 0, size, size);

  // Diagonal tactical camo/racing stripes
  ctx.fillStyle = spec.stripeHex;
  for (let i = -size; i < size * 2; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 20, 0);
    ctx.lineTo(i - 64 + 20, size);
    ctx.lineTo(i - 64, size);
    ctx.closePath();
    ctx.fill();
  }

  // Accent tactical pin-stripes (bold & repeated so pistols and rifles both pop)
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 7;
  for (let y = 32; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  albedo.update();
  mat.albedoTexture = albedo;

  if (!spec.emissiveColor.equals(Color3.Black())) {
    const emTex = new DynamicTexture(`tex_gun_em_${skinId}`, size, scene, true);
    const ectx = emTex.getContext();
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, size, size);
    ectx.strokeStyle = spec.accentHex;
    ectx.lineWidth = 6;
    for (let y = 32; y < size; y += 64) {
      ectx.beginPath();
      ectx.moveTo(0, y);
      ectx.lineTo(size, y);
      ectx.stroke();
    }
    emTex.update();
    mat.emissiveTexture = emTex;
    mat.emissiveColor = new Color3(0.95, 0.95, 0.95);
  }

  return mat;
}
