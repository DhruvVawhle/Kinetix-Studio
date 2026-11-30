export type SilhouetteId = 'court-low' | 'high-top' | 'runner' | 'skate';

export type SneakerPanelId =
  | 'vamp'
  | 'mudguard'
  | 'quarter'
  | 'emblem'
  | 'eyestay'
  | 'heelTab'
  | 'collar'
  | 'tongue'
  | 'laces'
  | 'midsole'
  | 'outsole'
  | 'hardware';

export type MaterialFinishId =
  | 'leather'
  | 'suede'
  | 'mesh'
  | 'patent'
  | 'rubber'
  | 'metal';

export type CameraPresetId = 'hero' | 'profile' | 'top' | 'heel' | 'toe';

export type DockTabId = 'colorways' | 'customize' | 'studio';

export type TurntableSpeed = 'slow' | 'standard' | 'fast';

export type HdriPresetId = 'loft' | 'chrome';

export type StageEnvironmentId = 'loft' | 'solid';

export interface SilhouetteMeta {
  id: SilhouetteId;
  label: string;
  shortLabel: string;
  tagline: string;
}

export interface PanelConfig {
  color: string;
  finish: MaterialFinishId;
}

export interface SneakerConfig {
  name: string;
  silhouette: SilhouetteId;
  panels: Record<SneakerPanelId, PanelConfig>;
}

export interface SavedBuild {
  id: string;
  name: string;
  savedAt: string;
  config: SneakerConfig;
}

export interface PanelMetadata {
  id: SneakerPanelId;
  label: string;
  zone: string;
  allowedFinishes: MaterialFinishId[];
  explodeOffset: [number, number, number];
}

export interface MaterialFinishMeta {
  id: MaterialFinishId;
  label: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  anisotropy: number;
  bumpScale: number;
}

export interface ColorSwatch {
  name: string;
  hex: string;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface ColorwayPreset {
  id: string;
  name: string;
  subtitle: string;
  config: SneakerConfig;
}

export const SHOE_SILHOUETTES: SilhouetteMeta[] = [
  {
    id: 'court-low',
    label: 'Low-Top Court',
    shortLabel: 'Court Low',
    tagline: 'Heritage cupsole · Perforated vamp',
  },
  {
    id: 'high-top',
    label: 'High-Top Heritage',
    shortLabel: 'High-Top',
    tagline: 'Extended ankle shaft · Lockdown strap',
  },
  {
    id: 'runner',
    label: 'Aero Runner',
    shortLabel: 'Runner',
    tagline: 'Sculpted foam wedge · Speed profile',
  },
  {
    id: 'skate',
    label: 'Vulcanized Skate',
    shortLabel: 'Skate Low',
    tagline: 'Wrapped foxing tape · Board-feel sole',
  },
];

export const SNEAKER_PANELS: PanelMetadata[] = [
  {
    id: 'vamp',
    label: 'Toe Box',
    zone: 'Forefoot',
    allowedFinishes: ['leather', 'suede', 'mesh', 'patent'],
    explodeOffset: [0.16, 0.24, 0],
  },
  {
    id: 'mudguard',
    label: 'Mudguard',
    zone: 'Forefoot',
    allowedFinishes: ['leather', 'suede', 'patent', 'rubber'],
    explodeOffset: [0.34, 0.14, 0],
  },
  {
    id: 'quarter',
    label: 'Quarter',
    zone: 'Midfoot',
    allowedFinishes: ['leather', 'suede', 'mesh', 'patent'],
    explodeOffset: [0, 0.28, 0],
  },
  {
    id: 'emblem',
    label: 'Side Emblem',
    zone: 'Midfoot',
    allowedFinishes: ['leather', 'suede', 'patent', 'metal'],
    explodeOffset: [0, 0.32, 0.36],
  },
  {
    id: 'eyestay',
    label: 'Eyestay',
    zone: 'Throat',
    allowedFinishes: ['leather', 'suede', 'patent'],
    explodeOffset: [0.05, 0.48, 0],
  },
  {
    id: 'tongue',
    label: 'Tongue',
    zone: 'Throat',
    allowedFinishes: ['mesh', 'leather', 'suede'],
    explodeOffset: [0.08, 0.66, 0],
  },
  {
    id: 'laces',
    label: 'Laces',
    zone: 'Throat',
    allowedFinishes: ['mesh', 'leather', 'patent'],
    explodeOffset: [0.12, 0.84, 0],
  },
  {
    id: 'hardware',
    label: 'Eyelets & Aglets',
    zone: 'Hardware',
    allowedFinishes: ['metal', 'patent', 'rubber'],
    explodeOffset: [0.09, 0.72, 0.16],
  },
  {
    id: 'collar',
    label: 'Collar Lining',
    zone: 'Heel',
    allowedFinishes: ['mesh', 'leather', 'suede'],
    explodeOffset: [-0.22, 0.44, 0],
  },
  {
    id: 'heelTab',
    label: 'Heel Counter',
    zone: 'Heel',
    allowedFinishes: ['leather', 'suede', 'patent'],
    explodeOffset: [-0.42, 0.28, 0],
  },
  {
    id: 'midsole',
    label: 'Midsole',
    zone: 'Tooling',
    allowedFinishes: ['rubber', 'leather', 'patent'],
    explodeOffset: [0, -0.24, 0],
  },
  {
    id: 'outsole',
    label: 'Outsole',
    zone: 'Tooling',
    allowedFinishes: ['rubber', 'patent'],
    explodeOffset: [0, -0.48, 0],
  },
];

export const MATERIAL_FINISHES: Record<MaterialFinishId, MaterialFinishMeta> = {
  leather: {
    id: 'leather',
    label: 'Tumbled Leather',
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.45,
    sheen: 0.05,
    sheenRoughness: 0.6,
    anisotropy: 0,
    bumpScale: 0.012,
  },
  suede: {
    id: 'suede',
    label: 'Brushed Suede',
    roughness: 0.92,
    metalness: 0.0,
    clearcoat: 0.0,
    clearcoatRoughness: 0.9,
    sheen: 0.88,
    sheenRoughness: 0.72,
    anisotropy: 0,
    bumpScale: 0.022,
  },
  mesh: {
    id: 'mesh',
    label: 'Ripstop Mesh',
    roughness: 0.78,
    metalness: 0.04,
    clearcoat: 0.0,
    clearcoatRoughness: 0.8,
    sheen: 0.35,
    sheenRoughness: 0.65,
    anisotropy: 0,
    bumpScale: 0.018,
  },
  patent: {
    id: 'patent',
    label: 'Patent Gloss',
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    sheen: 0.0,
    sheenRoughness: 0.2,
    anisotropy: 0,
    bumpScale: 0.002,
  },
  rubber: {
    id: 'rubber',
    label: 'Vulcanized Rubber',
    roughness: 0.74,
    metalness: 0.0,
    clearcoat: 0.04,
    clearcoatRoughness: 0.6,
    sheen: 0.0,
    sheenRoughness: 0.7,
    anisotropy: 0,
    bumpScale: 0.009,
  },
  metal: {
    id: 'metal',
    label: 'Anodized Metal',
    roughness: 0.18,
    metalness: 0.94,
    clearcoat: 0.22,
    clearcoatRoughness: 0.12,
    sheen: 0.0,
    sheenRoughness: 0.2,
    anisotropy: 0.85,
    bumpScale: 0.003,
  },
};

export const STUDIO_SWATCHES: ColorSwatch[] = [
  { name: 'Chalk White', hex: '#EDEBE4' },
  { name: 'Limestone', hex: '#D6D2C6' },
  { name: 'Warm Sail', hex: '#E6DEC8' },
  { name: 'Concrete Mist', hex: '#9A9EA4' },
  { name: 'Slate Graphite', hex: '#4B515A' },
  { name: 'Obsidian Black', hex: '#1B1D21' },
  { name: 'Gum Amber', hex: '#A87644' },
  { name: 'Espresso Bark', hex: '#4E3629' },
  { name: 'Terracotta Clay', hex: '#B45339' },
  { name: 'Ochre Gold', hex: '#D97706' },
  { name: 'Forest Pine', hex: '#2E4F43' },
  { name: 'Sage Olive', hex: '#6F7B64' },
  { name: 'Cobalt Court', hex: '#254E8A' },
  { name: 'Crimson Studio', hex: '#A82A2A' },
];

export interface ColorCollection {
  id: string;
  label: string;
  swatches: ColorSwatch[];
}

export const ADVANCED_COLOR_COLLECTIONS: ColorCollection[] = [
  {
    id: 'neutrals',
    label: 'Studio Neutrals',
    swatches: [
      { name: 'Pure Plaster', hex: '#F6F5F0' },
      { name: 'Chalk White', hex: '#EDEBE4' },
      { name: 'Warm Sail', hex: '#E6DEC8' },
      { name: 'Limestone', hex: '#D6D2C6' },
      { name: 'Putty Grey', hex: '#B7B5AD' },
      { name: 'Concrete Mist', hex: '#9A9EA4' },
      { name: 'Slate Graphite', hex: '#4B515A' },
      { name: 'Charcoal Iron', hex: '#2B2F36' },
      { name: 'Obsidian Black', hex: '#1B1D21' },
    ],
  },
  {
    id: 'earth',
    label: 'Earth & Gum',
    swatches: [
      { name: 'Oatmeal Sand', hex: '#D8C8AE' },
      { name: 'Raw Camel', hex: '#C69C6D' },
      { name: 'Gum Amber', hex: '#A87644' },
      { name: 'Saddle Cognac', hex: '#8A4F2B' },
      { name: 'Espresso Bark', hex: '#4E3629' },
      { name: 'Terracotta Clay', hex: '#B45339' },
      { name: 'Rust Sienna', hex: '#983B28' },
      { name: 'Moss Sage', hex: '#6F7B64' },
      { name: 'Forest Pine', hex: '#2E4F43' },
    ],
  },
  {
    id: 'sport',
    label: 'Sport & Neon',
    swatches: [
      { name: 'Volt Lime', hex: '#C4E538' },
      { name: 'Solar Flare', hex: '#FF6B2B' },
      { name: 'Ochre Gold', hex: '#D97706' },
      { name: 'Crimson Studio', hex: '#A82A2A' },
      { name: 'Infrared Coral', hex: '#E84142' },
      { name: 'Electric Cyan', hex: '#189AB4' },
      { name: 'Cobalt Court', hex: '#254E8A' },
      { name: 'Midnight Navy', hex: '#1B2845' },
      { name: 'Ultraviolet', hex: '#5B3E96' },
    ],
  },
  {
    id: 'archive',
    label: 'Archive Pastels',
    swatches: [
      { name: 'Blush Chalk', hex: '#E7C6C2' },
      { name: 'Dusty Rose', hex: '#C88D8D' },
      { name: 'Butter Cream', hex: '#EFE0A9' },
      { name: 'Pistachio Haze', hex: '#B8CCB4' },
      { name: 'Glacier Mist', hex: '#BDD1DE' },
      { name: 'Carolina Blue', hex: '#7BA4CC' },
      { name: 'Lavender Ash', hex: '#B5AEC9' },
      { name: 'Lilac Concrete', hex: '#8E83A8' },
      { name: 'Teal Slate', hex: '#486F74' },
    ],
  },
];

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero',
    label: '3/4 Hero',
    position: [2.52, 1.28, 2.72],
    target: [0, 0.36, 0],
  },
  {
    id: 'profile',
    label: 'Profile',
    position: [0.04, 0.64, 3.42],
    target: [0, 0.36, 0],
  },
  {
    id: 'top',
    label: 'Top-Down',
    position: [0.16, 3.36, 0.66],
    target: [0, 0.34, 0],
  },
  {
    id: 'heel',
    label: 'Heel Detail',
    position: [-2.52, 1.04, 1.48],
    target: [-0.36, 0.45, 0],
  },
  {
    id: 'toe',
    label: 'Toe Box',
    position: [2.62, 0.88, 1.32],
    target: [0.42, 0.32, 0],
  },
];

export const COLORWAY_PRESETS: ColorwayPreset[] = [
  {
    id: 'concrete-chalk',
    name: 'Concrete Chalk',
    subtitle: 'Chalk leather · Limestone suede · Gum',
    config: {
      name: 'Concrete Chalk',
      silhouette: 'court-low',
      panels: {
        vamp: { color: '#EDEBE4', finish: 'leather' },
        mudguard: { color: '#D6D2C6', finish: 'suede' },
        quarter: { color: '#EDEBE4', finish: 'leather' },
        emblem: { color: '#4B515A', finish: 'suede' },
        eyestay: { color: '#D6D2C6', finish: 'suede' },
        heelTab: { color: '#2E4F43', finish: 'leather' },
        collar: { color: '#E6DEC8', finish: 'mesh' },
        tongue: { color: '#EDEBE4', finish: 'mesh' },
        laces: { color: '#E6DEC8', finish: 'mesh' },
        midsole: { color: '#E6DEC8', finish: 'rubber' },
        outsole: { color: '#A87644', finish: 'rubber' },
        hardware: { color: '#D6D2C6', finish: 'metal' },
      },
    },
  },
  {
    id: 'carbon-atelier',
    name: 'Carbon Atelier',
    subtitle: 'Obsidian suede · Patent · Anodized ochre',
    config: {
      name: 'Carbon Atelier',
      silhouette: 'court-low',
      panels: {
        vamp: { color: '#24272D', finish: 'mesh' },
        mudguard: { color: '#1B1D21', finish: 'suede' },
        quarter: { color: '#2B2F37', finish: 'leather' },
        emblem: { color: '#D97706', finish: 'patent' },
        eyestay: { color: '#1B1D21', finish: 'suede' },
        heelTab: { color: '#D97706', finish: 'leather' },
        collar: { color: '#1B1D21', finish: 'mesh' },
        tongue: { color: '#24272D', finish: 'mesh' },
        laces: { color: '#1B1D21', finish: 'mesh' },
        midsole: { color: '#333740', finish: 'rubber' },
        outsole: { color: '#1B1D21', finish: 'rubber' },
        hardware: { color: '#D97706', finish: 'metal' },
      },
    },
  },
  {
    id: 'cobalt-court',
    name: 'Cobalt Court',
    subtitle: 'Court white · Cobalt suede · Sail sole',
    config: {
      name: 'Cobalt Court',
      silhouette: 'high-top',
      panels: {
        vamp: { color: '#EDEBE4', finish: 'leather' },
        mudguard: { color: '#254E8A', finish: 'suede' },
        quarter: { color: '#EDEBE4', finish: 'leather' },
        emblem: { color: '#254E8A', finish: 'leather' },
        eyestay: { color: '#254E8A', finish: 'suede' },
        heelTab: { color: '#A82A2A', finish: 'patent' },
        collar: { color: '#254E8A', finish: 'mesh' },
        tongue: { color: '#EDEBE4', finish: 'mesh' },
        laces: { color: '#EDEBE4', finish: 'mesh' },
        midsole: { color: '#E6DEC8', finish: 'rubber' },
        outsole: { color: '#254E8A', finish: 'rubber' },
        hardware: { color: '#9A9EA4', finish: 'metal' },
      },
    },
  },
  {
    id: 'espresso-suede',
    name: 'Espresso Suede',
    subtitle: 'Warm sail · Espresso bark · Raw gum',
    config: {
      name: 'Espresso Suede',
      silhouette: 'skate',
      panels: {
        vamp: { color: '#E6DEC8', finish: 'suede' },
        mudguard: { color: '#4E3629', finish: 'suede' },
        quarter: { color: '#D6D2C6', finish: 'leather' },
        emblem: { color: '#4E3629', finish: 'leather' },
        eyestay: { color: '#4E3629', finish: 'suede' },
        heelTab: { color: '#A87644', finish: 'suede' },
        collar: { color: '#4E3629', finish: 'mesh' },
        tongue: { color: '#E6DEC8', finish: 'mesh' },
        laces: { color: '#E6DEC8', finish: 'mesh' },
        midsole: { color: '#E6DEC8', finish: 'rubber' },
        outsole: { color: '#A87644', finish: 'rubber' },
        hardware: { color: '#A87644', finish: 'metal' },
      },
    },
  },
  {
    id: 'clay-studio',
    name: 'Clay Studio',
    subtitle: 'Terracotta · Concrete mist · Chalk',
    config: {
      name: 'Clay Studio',
      silhouette: 'runner',
      panels: {
        vamp: { color: '#D6D2C6', finish: 'mesh' },
        mudguard: { color: '#B45339', finish: 'suede' },
        quarter: { color: '#EDEBE4', finish: 'leather' },
        emblem: { color: '#B45339', finish: 'leather' },
        eyestay: { color: '#9A9EA4', finish: 'suede' },
        heelTab: { color: '#1B1D21', finish: 'leather' },
        collar: { color: '#9A9EA4', finish: 'mesh' },
        tongue: { color: '#D6D2C6', finish: 'mesh' },
        laces: { color: '#B45339', finish: 'mesh' },
        midsole: { color: '#EDEBE4', finish: 'rubber' },
        outsole: { color: '#4B515A', finish: 'rubber' },
        hardware: { color: '#1B1D21', finish: 'metal' },
      },
    },
  },
  {
    id: 'olive-monolith',
    name: 'Olive Monolith',
    subtitle: 'Sage ripstop · Pine suede · Obsidian',
    config: {
      name: 'Olive Monolith',
      silhouette: 'runner',
      panels: {
        vamp: { color: '#6F7B64', finish: 'mesh' },
        mudguard: { color: '#2E4F43', finish: 'suede' },
        quarter: { color: '#6F7B64', finish: 'leather' },
        emblem: { color: '#1B1D21', finish: 'patent' },
        eyestay: { color: '#2E4F43', finish: 'suede' },
        heelTab: { color: '#D97706', finish: 'suede' },
        collar: { color: '#1B1D21', finish: 'mesh' },
        tongue: { color: '#6F7B64', finish: 'mesh' },
        laces: { color: '#D6D2C6', finish: 'mesh' },
        midsole: { color: '#D6D2C6', finish: 'rubber' },
        outsole: { color: '#1B1D21', finish: 'rubber' },
        hardware: { color: '#4B515A', finish: 'metal' },
      },
    },
  },
];

export const DEFAULT_SNEAKER_CONFIG: SneakerConfig = COLORWAY_PRESETS[0].config;
