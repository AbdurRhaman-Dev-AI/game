import {
  AbstractMesh,
  Color3,
  DirectionalLight,
  DynamicTexture,
  Engine,
  HemisphericLight,
  ImageProcessingConfiguration,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  RawCubeTexture,
  Ray,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Texture,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { CustomModelsConfig, QualityPreset } from '../types';
import { tryLoadCustomModel } from './ModelLoader';

export interface ArenaData {
  halfExtent: number;
  allySpawns: Vector3[];
  enemySpawns: Vector3[];
  waypoints: Vector3[];
  shadowGenerator: ShadowGenerator | null;
}

export class ArenaBuilder {
  private readonly scene: Scene;
  private readonly world: RAPIER.World;
  private readonly rapier: typeof RAPIER;

  constructor(scene: Scene, world: RAPIER.World, rapier: typeof RAPIER) {
    this.scene = scene;
    this.world = world;
    this.rapier = rapier;
  }

  public async build(
    quality: QualityPreset,
    modelsConfig: CustomModelsConfig
  ): Promise<ArenaData> {
    this.setupEnvironmentAndLighting(quality);
    const shadowGenerator = this.createShadowGenerator(quality);

    // Load user's lowpoly_fps_tdm_game_map.glb (copied to public/assets/models/map.glb)
    const customMap = await tryLoadCustomModel(this.scene, modelsConfig.map, 'custom_map');
    if (customMap) {
      return this.setupCustomMap(customMap.root, customMap.meshes, shadowGenerator);
    }

    return this.buildProceduralWarehouseArena(shadowGenerator);
  }

  private setupEnvironmentAndLighting(quality: QualityPreset): void {
    // Crisp daytime sky & light atmospheric depth
    this.scene.clearColor = new Color3(0.45, 0.64, 0.86).toColor4(1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogColor = new Color3(0.56, 0.71, 0.86);
    this.scene.fogDensity = quality === 'LOW' ? 0.002 : 0.0032;

    // ACES Filmic Tone Mapping for vibrant, crisp highlights & shadows without blowing out bright colors
    const img = this.scene.imageProcessingConfiguration;
    img.toneMappingEnabled = true;
    img.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    img.exposure = 1.08;
    img.contrast = 1.18;

    // Procedural Gradient Sky Dome
    this.createSkyDome();

    // Procedural IBL CubeTexture so PBR .glb metals/plastics/weapons reflect & illuminate properly
    const envTex = this.createProceduralEnvCube();
    this.scene.environmentTexture = envTex;
    this.scene.environmentIntensity = 0.92;

    // 3-Point Tactical Lighting
    const hemi = new HemisphericLight('hemi_light', new Vector3(0, 1, 0), this.scene);
    hemi.intensity = 0.85;
    hemi.diffuse = new Color3(0.88, 0.94, 1.0);
    hemi.groundColor = new Color3(0.26, 0.28, 0.34);

    const sun = new DirectionalLight('sun_light', new Vector3(-0.48, -0.82, 0.32), this.scene);
    sun.position = new Vector3(24, 38, -16);
    sun.intensity = 1.85;
    sun.diffuse = new Color3(1.0, 0.96, 0.89);
    sun.shadowOrthoScale = 0.25;
    sun.autoCalcShadowZBounds = true;

    const fill = new DirectionalLight('fill_light', new Vector3(0.5, -0.45, -0.55), this.scene);
    fill.intensity = 0.65;
    fill.diffuse = new Color3(0.72, 0.84, 1.0);
  }

  private createSkyDome(): void {
    const sky = MeshBuilder.CreateSphere(
      'sky_dome',
      { diameter: 220, segments: 16, sideOrientation: Mesh.BACKSIDE },
      this.scene
    );
    sky.isPickable = false;

    const tex = new DynamicTexture('sky_grad_tex', { width: 16, height: 256 }, this.scene, false);
    const ctx = tex.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#1e4b85');
    grad.addColorStop(0.42, '#4f8ac8');
    grad.addColorStop(0.54, '#a6cce8');
    grad.addColorStop(0.62, '#d8d5ca');
    grad.addColorStop(1.0, '#364152');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    tex.update();
    tex.wrapU = Texture.CLAMP_ADDRESSMODE;
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;

    const skyMat = new StandardMaterial('sky_dome_mat', this.scene);
    skyMat.emissiveTexture = tex;
    skyMat.disableLighting = true;
    skyMat.fogEnabled = false;
    sky.material = skyMat;
  }

  private createProceduralEnvCube(): RawCubeTexture {
    const size = 16;
    const makeFace = (topRgb: [number, number, number], botRgb: [number, number, number]) => {
      const data = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        const t = y / (size - 1);
        const r = Math.round(topRgb[0] * (1 - t) + botRgb[0] * t);
        const g = Math.round(topRgb[1] * (1 - t) + botRgb[1] * t);
        const b = Math.round(topRgb[2] * (1 - t) + botRgb[2] * t);
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = 255;
        }
      }
      return data;
    };

    const skyTop: [number, number, number] = [145, 195, 245];
    const horizon: [number, number, number] = [215, 225, 235];
    const ground: [number, number, number] = [85, 82, 78];

    const faces = [
      makeFace(skyTop, horizon), // +X
      makeFace(skyTop, horizon), // -X
      makeFace(skyTop, skyTop),  // +Y (up)
      makeFace(ground, ground),  // -Y (down)
      makeFace(skyTop, horizon), // +Z
      makeFace(skyTop, horizon), // -Z
    ];

    return new RawCubeTexture(
      this.scene,
      faces,
      size,
      Engine.TEXTUREFORMAT_RGBA,
      Engine.TEXTURETYPE_UNSIGNED_INT,
      false
    );
  }

  private createShadowGenerator(quality: QualityPreset): ShadowGenerator | null {
    if (quality === 'LOW') return null;
    const sun = this.scene.getLightByName('sun_light') as DirectionalLight | null;
    if (!sun) return null;
    const size = quality === 'HIGH' ? 2048 : 1024;
    const gen = new ShadowGenerator(size, sun);
    gen.usePercentageCloserFiltering = true;
    gen.bias = 0.0008;
    return gen;
  }

  private setupCustomMap(
    root: { computeWorldMatrix: (force?: boolean) => unknown; getHierarchyBoundingVectors: (includeDescendants?: boolean) => { min: Vector3; max: Vector3 }; position: Vector3 },
    meshes: AbstractMesh[],
    shadowGenerator: ShadowGenerator | null
  ): ArenaData {
    // Center map at X=0, Z=0 and rest floor at Y=0
    root.computeWorldMatrix(true);
    const bounds = root.getHierarchyBoundingVectors(true);
    const cx = (bounds.min.x + bounds.max.x) * 0.5;
    const cz = (bounds.min.z + bounds.max.z) * 0.5;
    root.position.x -= cx;
    root.position.z -= cz;
    root.position.y -= bounds.min.y;
    root.computeWorldMatrix(true);

    const aligned = root.getHierarchyBoundingVectors(true);
    const halfX = Math.max(8, (aligned.max.x - aligned.min.x) * 0.5 - 1.5);
    const halfZ = Math.max(12, (aligned.max.z - aligned.min.z) * 0.5 - 1.5);
    const halfExtent = Math.max(halfX, halfZ);

    // Safety floor slab at y=-0.25 so nobody ever falls through a seam
    const safetyFloor = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0)
    );
    this.world.createCollider(
      this.rapier.ColliderDesc.cuboid(halfX + 8, 0.25, halfZ + 8),
      safetyFloor
    );

    // Build exact Rapier3D trimesh colliders & brighten PBR materials
    for (const m of meshes) {
      if (m.getTotalVertices() === 0) continue;
      m.isPickable = true;
      m.receiveShadows = true;
      m.computeWorldMatrix(true);

      if (m.material instanceof PBRMaterial) {
        m.material.environmentIntensity = 1.15;
      }
      if (shadowGenerator && m instanceof Mesh) {
        shadowGenerator.addShadowCaster(m);
      }

      const positions = m.getVerticesData(VertexBuffer.PositionKind);
      const indices = m.getIndices();
      if (positions && indices && indices.length >= 3) {
        const worldMat = m.getWorldMatrix();
        const worldVerts = new Float32Array(positions.length);
        const tmp = Vector3.Zero();
        const out = Vector3.Zero();

        for (let i = 0; i < positions.length; i += 3) {
          tmp.set(positions[i], positions[i + 1], positions[i + 2]);
          Vector3.TransformCoordinatesToRef(tmp, worldMat, out);
          worldVerts[i] = out.x;
          worldVerts[i + 1] = out.y;
          worldVerts[i + 2] = out.z;
        }

        const idxArr = new Uint32Array(indices);
        const body = this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed());
        this.world.createCollider(
          this.rapier.ColliderDesc.trimesh(worldVerts, idxArr),
          body
        );
      }
    }

    // Probe open floor locations for spawns & bot waypoints
    const allySpawns = this.probeSpawns(halfX, -halfZ * 0.78, -halfZ * 0.55, [
      new Vector3(-halfX * 0.5, 1.3, -halfZ * 0.7),
      new Vector3(0, 1.3, -halfZ * 0.7),
      new Vector3(halfX * 0.5, 1.3, -halfZ * 0.7),
      new Vector3(-halfX * 0.25, 1.3, -halfZ * 0.62),
    ]);

    const enemySpawns = this.probeSpawns(halfX, halfZ * 0.55, halfZ * 0.78, [
      new Vector3(-halfX * 0.5, 1.3, halfZ * 0.7),
      new Vector3(0, 1.3, halfZ * 0.7),
      new Vector3(halfX * 0.5, 1.3, halfZ * 0.7),
      new Vector3(halfX * 0.25, 1.3, halfZ * 0.62),
    ]);

    const waypoints = this.probeWaypoints(halfX, halfZ);

    return {
      halfExtent,
      allySpawns,
      enemySpawns,
      waypoints,
      shadowGenerator,
    };
  }

  private probeFloorY(x: number, z: number): number | null {
    const ray = new Ray(new Vector3(x, 12, z), new Vector3(0, -1, 0), 20);
    const pick = this.scene.pickWithRay(ray, (m) => m.isPickable);
    if (!pick || !pick.hit || !pick.pickedPoint) return null;
    const y = pick.pickedPoint.y;
    if (y < -0.2 || y > 0.45) return null;

    // Ensure 1.0m horizontal clearance around spawn so players/bots don't spawn inside props
    const dirs = [
      new Vector3(1, 0, 0),
      new Vector3(-1, 0, 0),
      new Vector3(0, 0, 1),
      new Vector3(0, 0, -1),
    ];
    for (const d of dirs) {
      const check = new Ray(new Vector3(x, y + 0.85, z), d, 1.05);
      const hit = this.scene.pickWithRay(check, (m) => m.isPickable);
      if (hit && hit.hit) return null;
    }
    return y;
  }

  private probeSpawns(
    halfX: number,
    zMin: number,
    zMax: number,
    fallback: Vector3[]
  ): Vector3[] {
    const found: Vector3[] = [];
    for (let xi = -3; xi <= 3; xi++) {
      for (let zi = 0; zi <= 2; zi++) {
        const x = (xi / 3.5) * halfX * 0.75;
        const z = zMin + (zi / 2) * (zMax - zMin);
        const y = this.probeFloorY(x, z);
        if (y !== null && y >= -0.2 && y <= 0.45) {
          found.push(new Vector3(x, y + 1.15, z));
        }
      }
    }
    if (found.length >= 4) {
      return [
        found[0],
        found[Math.floor(found.length * 0.33)],
        found[Math.floor(found.length * 0.66)],
        found[found.length - 1],
      ];
    }
    return fallback;
  }

  private probeWaypoints(halfX: number, halfZ: number): Vector3[] {
    const pts: Vector3[] = [];
    for (let xi = -2; xi <= 2; xi++) {
      for (let zi = -3; zi <= 3; zi++) {
        const x = (xi / 2.5) * halfX * 0.75;
        const z = (zi / 3.5) * halfZ * 0.75;
        const y = this.probeFloorY(x, z);
        if (y !== null && y >= -0.2 && y <= 1.5) {
          pts.push(new Vector3(x, y + 0.1, z));
        }
      }
    }
    return pts.length > 0 ? pts : [new Vector3(0, 0.1, 0)];
  }

  private buildProceduralWarehouseArena(
    shadowGenerator: ShadowGenerator | null
  ): ArenaData {
    const halfExtent = 28;

    const floorMat = this.makeMat('mat_floor', new Color3(0.32, 0.35, 0.4), 0.85);
    const wallMat = this.makeMat('mat_wall', new Color3(0.42, 0.46, 0.52), 0.8);
    const containerBlue = this.makeMat('mat_cont_blue', new Color3(0.18, 0.44, 0.68), 0.7);
    const containerRed = this.makeMat('mat_cont_red', new Color3(0.68, 0.22, 0.22), 0.7);
    const containerAmber = this.makeMat('mat_cont_amber', new Color3(0.74, 0.52, 0.18), 0.7);
    const crateMat = this.makeMat('mat_crate', new Color3(0.56, 0.42, 0.26), 0.85);
    const steelMat = this.makeMat('mat_steel', new Color3(0.46, 0.5, 0.56), 0.55);

    this.addStaticBox('floor', 0, -0.5, 0, halfExtent * 2, 1, halfExtent * 2, floorMat, shadowGenerator, false);
    this.addStaticBox('wall_n', 0, 3.5, halfExtent + 0.5, halfExtent * 2 + 2, 7, 1, wallMat, shadowGenerator);
    this.addStaticBox('wall_s', 0, 3.5, -halfExtent - 0.5, halfExtent * 2 + 2, 7, 1, wallMat, shadowGenerator);
    this.addStaticBox('wall_e', halfExtent + 0.5, 3.5, 0, 1, 7, halfExtent * 2, wallMat, shadowGenerator);
    this.addStaticBox('wall_w', -halfExtent - 0.5, 3.5, 0, 1, 7, halfExtent * 2, wallMat, shadowGenerator);

    this.addStaticBox('ally_baffle_l', -11, 1.6, -18, 6, 3.2, 1.2, containerBlue, shadowGenerator);
    this.addStaticBox('ally_baffle_r', 11, 1.6, -18, 6, 3.2, 1.2, containerBlue, shadowGenerator);
    this.addStaticBox('enemy_baffle_l', -11, 1.6, 18, 6, 3.2, 1.2, containerRed, shadowGenerator);
    this.addStaticBox('enemy_baffle_r', 11, 1.6, 18, 6, 3.2, 1.2, containerRed, shadowGenerator);

    this.addStaticBox('lane_w_cont1', -18, 1.65, -7, 3.2, 3.3, 8.5, containerBlue, shadowGenerator);
    this.addStaticBox('lane_w_cont2', -18, 1.65, 7, 3.2, 3.3, 8.5, containerRed, shadowGenerator);
    this.addStaticBox('lane_e_cont1', 18, 1.65, -7, 3.2, 3.3, 8.5, containerAmber, shadowGenerator);
    this.addStaticBox('lane_e_cont2', 18, 1.65, 7, 3.2, 3.3, 8.5, containerBlue, shadowGenerator);

    this.addStaticBox('mid_deck', 0, 1.35, 0, 7.5, 0.5, 7.5, steelMat, shadowGenerator);
    this.addStaticBox('mid_step_s', 0, 0.45, -5.0, 2.4, 0.9, 2.2, crateMat, shadowGenerator);
    this.addStaticBox('mid_step_n', 0, 0.45, 5.0, 2.4, 0.9, 2.2, crateMat, shadowGenerator);

    const crates: Array<[number, number, number, number, number, number]> = [
      [-9, 0.75, -10, 2.2, 1.5, 2.2],
      [9, 0.75, -10, 2.2, 1.5, 2.2],
      [-9, 0.75, 10, 2.2, 1.5, 2.2],
      [9, 0.75, 10, 2.2, 1.5, 2.2],
      [-10, 0.65, 0, 2.0, 1.3, 3.4],
      [10, 0.65, 0, 2.0, 1.3, 3.4],
    ];
    crates.forEach(([x, y, z, w, h, d], idx) => {
      this.addStaticBox(`crate_${idx}`, x, y, z, w, h, d, crateMat, shadowGenerator);
    });

    return {
      halfExtent,
      allySpawns: [
        new Vector3(-16, 1.2, -23),
        new Vector3(-5, 1.2, -24),
        new Vector3(5, 1.2, -24),
        new Vector3(16, 1.2, -23),
      ],
      enemySpawns: [
        new Vector3(-16, 1.2, 23),
        new Vector3(-5, 1.2, 24),
        new Vector3(5, 1.2, 24),
        new Vector3(16, 1.2, 23),
      ],
      waypoints: [
        new Vector3(-13, 0.1, -13),
        new Vector3(13, 0.1, -13),
        new Vector3(-13, 0.1, 13),
        new Vector3(13, 0.1, 13),
        new Vector3(0, 0.1, -9),
        new Vector3(0, 0.1, 9),
      ],
      shadowGenerator,
    };
  }

  private makeMat(name: string, color: Color3, roughness: number): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = color;
    mat.specularColor = new Color3(1 - roughness, 1 - roughness, 1 - roughness).scale(0.35);
    return mat;
  }

  private addStaticBox(
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: StandardMaterial,
    shadowGenerator: ShadowGenerator | null,
    castShadow = true
  ): Mesh {
    const box = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
    box.position.set(x, y, z);
    box.material = mat;
    box.isPickable = true;
    box.receiveShadows = true;
    box.freezeWorldMatrix();

    if (castShadow && shadowGenerator) {
      shadowGenerator.addShadowCaster(box);
    }

    const body = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.fixed().setTranslation(x, y, z)
    );
    this.world.createCollider(this.rapier.ColliderDesc.cuboid(w * 0.5, h * 0.5, d * 0.5), body);
    return box;
  }
}
