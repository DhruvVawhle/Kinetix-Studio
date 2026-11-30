import * as THREE from 'three';
import {
  MATERIAL_FINISHES,
  MaterialFinishId,
  PanelConfig,
  SNEAKER_PANELS,
  SneakerConfig,
  SneakerPanelId,
} from '../types/sneaker';
import { ProceduralTextureSet } from './proceduralTextures';

const _tempColor = new THREE.Color();
const _whiteColor = new THREE.Color('#ffffff');

function safeHex(color: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#EDEBE4';
}

export class SneakerMaterialManager {
  private materials = new Map<SneakerPanelId, THREE.MeshPhysicalMaterial>();
  private textures: ProceduralTextureSet;
  private highlightAmounts = new Map<SneakerPanelId, number>();

  constructor(textures: ProceduralTextureSet, initialConfig: SneakerConfig) {
    this.textures = textures;
    for (const meta of SNEAKER_PANELS) {
      const cfg = initialConfig.panels[meta.id];
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(safeHex(cfg.color)),
        envMapIntensity: 1.05,
      });
      this.applyFinishToMaterial(mat, cfg);
      this.materials.set(meta.id, mat);
      this.highlightAmounts.set(meta.id, 0);
    }
  }

  public getMaterial(panelId: SneakerPanelId): THREE.MeshPhysicalMaterial {
    return this.materials.get(panelId)!;
  }

  public applyConfig(config: SneakerConfig): void {
    for (const meta of SNEAKER_PANELS) {
      const mat = this.materials.get(meta.id);
      const panelCfg = config.panels[meta.id];
      if (!mat || !panelCfg) continue;
      this.applyFinishToMaterial(mat, panelCfg);
    }
  }

  public triggerHighlight(panelId: SneakerPanelId): void {
    this.highlightAmounts.set(panelId, 1.0);
  }

  public stepHighlights(dt: number): boolean {
    let anyActive = false;
    const decay = Math.exp(-5.5 * dt);
    for (const meta of SNEAKER_PANELS) {
      const curr = this.highlightAmounts.get(meta.id) ?? 0;
      if (curr > 0.005) {
        const next = curr * decay;
        this.highlightAmounts.set(meta.id, next);
        const mat = this.materials.get(meta.id);
        if (mat) {
          mat.emissive.set('#D97706');
          mat.emissiveIntensity = next * 0.28;
        }
        anyActive = true;
      } else if (curr > 0) {
        this.highlightAmounts.set(meta.id, 0);
        const mat = this.materials.get(meta.id);
        if (mat) {
          mat.emissiveIntensity = 0;
        }
      }
    }
    return anyActive;
  }

  private getNormalForFinish(finish: MaterialFinishId): {
    normalMap: THREE.Texture;
    scale: number;
  } {
    switch (finish) {
      case 'leather':
        return { normalMap: this.textures.leatherNormal, scale: 0.42 };
      case 'suede':
        return { normalMap: this.textures.suedeNormal, scale: 0.72 };
      case 'mesh':
        return { normalMap: this.textures.meshNormal, scale: 0.85 };
      case 'rubber':
        return { normalMap: this.textures.rubberNormal, scale: 0.32 };
      case 'metal':
        return { normalMap: this.textures.metalNormal, scale: 0.24 };
      case 'patent':
      default:
        return { normalMap: this.textures.leatherNormal, scale: 0.08 };
    }
  }

  private applyFinishToMaterial(
    mat: THREE.MeshPhysicalMaterial,
    cfg: PanelConfig,
  ): void {
    const spec = MATERIAL_FINISHES[cfg.finish];
    _tempColor.set(safeHex(cfg.color));

    const { normalMap, scale } = this.getNormalForFinish(cfg.finish);
    const mapChanged = mat.normalMap !== normalMap;

    mat.color.copy(_tempColor);
    mat.roughness = spec.roughness;
    mat.metalness = spec.metalness;
    mat.clearcoat = spec.clearcoat;
    mat.clearcoatRoughness = spec.clearcoatRoughness;
    mat.sheen = spec.sheen;
    mat.sheenRoughness = spec.sheenRoughness;

    // Subtle warm/brightened sheen tint for suede & mesh realism
    mat.sheenColor.copy(_tempColor).lerp(_whiteColor, 0.35);

    mat.anisotropy = spec.anisotropy;
    mat.bumpMap = null;
    mat.normalMap = normalMap;
    mat.normalScale.set(scale, scale);
    mat.envMapIntensity = cfg.finish === 'metal' || cfg.finish === 'patent' ? 1.48 : 1.08;
    if (mapChanged) {
      mat.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.materials.forEach((m) => m.dispose());
    this.materials.clear();
  }
}
