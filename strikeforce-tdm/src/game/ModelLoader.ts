import '@babylonjs/loaders/glTF';
import '@babylonjs/loaders/OBJ';
import {
  AbstractMesh,
  AnimationGroup,
  AssetContainer,
  Scene,
  SceneLoader,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { CustomModelsConfig, ModelTransformConfig } from '../types';

export interface LoadedAssetResult {
  root: TransformNode;
  meshes: AbstractMesh[];
  animationGroups: AnimationGroup[];
  transformNodes: TransformNode[];
  magNode: AbstractMesh | null;
}

const DEFAULT_CONFIG: CustomModelsConfig = {
  map: { file: 'map.glb', scale: 3.4, position: [0, 0, 0], rotationYDeg: 0 },
  character: { file: 'character.glb', scale: 1, rotationYDeg: 0 },
  m416Fpp: {
    file: 'm416_fpp.glb',
    scale: 1,
    position: [0, 0, 0],
    adsPosition: [-0.055, 0.025, 0.06],
    rotationDeg: [0, 0, 0],
  },
  pistolFpp: {
    file: 'pistol_fpp.glb',
    scale: 0.01,
    position: [0.02, -1.48, 0.65],
    adsPosition: [-0.04, -1.43, 0.72],
    rotationDeg: [0, 0, 0],
  },
};

const containerCache = new Map<string, AssetContainer>();

export function clearModelCache(): void {
  for (const c of containerCache.values()) {
    c.dispose();
  }
  containerCache.clear();
}

export async function fetchCustomModelsConfig(): Promise<CustomModelsConfig> {
  try {
    const res = await fetch('/assets/models/models.json', { cache: 'no-store' });
    if (!res.ok) return DEFAULT_CONFIG;
    const json = (await res.json()) as Partial<CustomModelsConfig>;
    return {
      map: { ...DEFAULT_CONFIG.map, ...json.map },
      character: { ...DEFAULT_CONFIG.character, ...json.character },
      m416Fpp: { ...DEFAULT_CONFIG.m416Fpp, ...json.m416Fpp },
      pistolFpp: { ...DEFAULT_CONFIG.pistolFpp, ...json.pistolFpp },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function tryLoadCustomModel(
  scene: Scene,
  cfg: ModelTransformConfig,
  namePrefix: string
): Promise<LoadedAssetResult | null> {
  if (!cfg.file) return null;
  const url = `/assets/models/${cfg.file}`;

  try {
    let container = containerCache.get(url);
    if (!container || container.scene !== scene) {
      const head = await fetch(url, { method: 'HEAD' });
      if (!head.ok) return null;
      container = await SceneLoader.LoadAssetContainerAsync('/assets/models/', cfg.file, scene);
      containerCache.set(url, container);
    }

    const instantiated = container.instantiateModelsToScene(
      (name) => `${namePrefix}_${name}`,
      false,
      { doNotInstantiate: true }
    );

    const root = new TransformNode(`${namePrefix}_root`, scene);
    const allMeshes: AbstractMesh[] = [];
    const allTransformNodes: TransformNode[] = [];

    const collectMeshes = (node: TransformNode) => {
      allTransformNodes.push(node);
      if (node instanceof AbstractMesh) {
        node.isPickable = false;
        allMeshes.push(node);
      }
      for (const child of node.getChildren()) {
        if (child instanceof TransformNode) {
          collectMeshes(child);
        }
      }
    };

    for (const rNode of instantiated.rootNodes) {
      rNode.parent = root;
      if (rNode instanceof TransformNode) {
        collectMeshes(rNode);
      }
    }

    // Stop any auto-playing animation groups on instantiation
    for (const ag of instantiated.animationGroups) {
      ag.stop();
    }

    const scale = cfg.scale ?? 1;
    root.scaling = new Vector3(scale, scale, scale);

    if (cfg.position) {
      root.position = new Vector3(cfg.position[0], cfg.position[1], cfg.position[2]);
    }
    if (cfg.rotationDeg) {
      root.rotation = new Vector3(
        (cfg.rotationDeg[0] * Math.PI) / 180,
        (cfg.rotationDeg[1] * Math.PI) / 180,
        (cfg.rotationDeg[2] * Math.PI) / 180
      );
    } else if (cfg.rotationYDeg) {
      root.rotation.y = (cfg.rotationYDeg * Math.PI) / 180;
    }

    const magNode = allMeshes.find((m) => /mag|magazine/i.test(m.name)) ?? null;

    return {
      root,
      meshes: allMeshes,
      animationGroups: instantiated.animationGroups,
      transformNodes: allTransformNodes,
      magNode,
    };
  } catch {
    return null;
  }
}
