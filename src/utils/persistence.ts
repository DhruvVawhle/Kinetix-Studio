import {
  COLORWAY_PRESETS,
  MaterialFinishId,
  SavedBuild,
  SilhouetteId,
  SNEAKER_PANELS,
  SneakerConfig,
  SneakerPanelId,
} from '../types/sneaker';

const STORAGE_KEY = 'atelier_v01_saved_builds_v1';

const VALID_FINISHES = new Set<MaterialFinishId>([
  'leather',
  'suede',
  'mesh',
  'patent',
  'rubber',
  'metal',
]);

const VALID_SILHOUETTES = new Set<SilhouetteId>([
  'court-low',
  'high-top',
  'runner',
  'skate',
]);

export function normalizeSilhouette(val: unknown): SilhouetteId {
  if (typeof val === 'string' && VALID_SILHOUETTES.has(val as SilhouetteId)) {
    return val as SilhouetteId;
  }
  return 'court-low';
}

export function cloneSneakerConfig(config: SneakerConfig): SneakerConfig {
  const panels = {} as SneakerConfig['panels'];
  for (const meta of SNEAKER_PANELS) {
    const src = config.panels[meta.id];
    panels[meta.id] = {
      color: src?.color ?? '#EDEBE4',
      finish: src?.finish ?? meta.allowedFinishes[0],
    };
  }
  return {
    name: config.name,
    silhouette: normalizeSilhouette(config.silhouette),
    panels,
  };
}

export function loadSavedBuilds(): SavedBuild[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedBuild =>
          Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.config?.panels),
      )
      .map((item) => ({
        ...item,
        config: cloneSneakerConfig(item.config),
      }));
  } catch {
    return [];
  }
}

export function persistSavedBuilds(builds: SavedBuild[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(builds));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function encodeBuildToShareUrl(config: SneakerConfig): string {
  const compact: Record<string, string | Record<string, [string, MaterialFinishId]>> = {
    n: config.name,
    s: normalizeSilhouette(config.silhouette),
    p: {},
  };
  const panelMap = compact.p as Record<string, [string, MaterialFinishId]>;
  for (const meta of SNEAKER_PANELS) {
    const entry = config.panels[meta.id];
    panelMap[meta.id] = [entry.color, entry.finish];
  }
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL(window.location.href);
  url.searchParams.set('build', base64);
  return url.toString();
}

export function decodeBuildFromUrl(): SneakerConfig | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('build');
    if (!encoded) return null;
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      n?: unknown;
      s?: unknown;
      p?: Record<string, [string, string]>;
    };
    if (!parsed || typeof parsed.p !== 'object' || !parsed.p) return null;

    const base = cloneSneakerConfig(COLORWAY_PRESETS[0].config);
    if (typeof parsed.n === 'string' && parsed.n.trim().length > 0) {
      base.name = parsed.n.trim().slice(0, 48);
    }
    base.silhouette = normalizeSilhouette(parsed.s);

    for (const meta of SNEAKER_PANELS) {
      const pair = parsed.p[meta.id as SneakerPanelId];
      if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') {
        const hex = /^#[0-9a-fA-F]{6}$/.test(pair[0]) ? pair[0] : base.panels[meta.id].color;
        const finish = VALID_FINISHES.has(pair[1] as MaterialFinishId)
          ? (pair[1] as MaterialFinishId)
          : base.panels[meta.id].finish;
        base.panels[meta.id] = { color: hex, finish };
      }
    }
    return base;
  } catch {
    return null;
  }
}
