/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, Camera, RotateCcw } from 'lucide-react';
import {
  BottomDock,
  GroundedColorwayResult,
} from './components/BottomDock';
import { BuildsDrawer } from './components/BuildsDrawer';
import { createSneakerStudio, StudioController } from './three/studioScene';
import {
  CameraPresetId,
  ColorwayPreset,
  DEFAULT_SNEAKER_CONFIG,
  DockTabId,
  HdriPresetId,
  MaterialFinishId,
  SavedBuild,
  SHOE_SILHOUETTES,
  SilhouetteId,
  SNEAKER_PANELS,
  SneakerConfig,
  SneakerPanelId,
  StageEnvironmentId,
  TurntableSpeed,
} from './types/sneaker';
import {
  cloneSneakerConfig,
  decodeBuildFromUrl,
  encodeBuildToShareUrl,
  loadSavedBuilds,
  persistSavedBuilds,
} from './utils/persistence';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const studioRef = useRef<StudioController | null>(null);

  const [config, setConfig] = useState<SneakerConfig>(() => {
    const fromUrl = decodeBuildFromUrl();
    return fromUrl ?? cloneSneakerConfig(DEFAULT_SNEAKER_CONFIG);
  });

  const [selectedPanel, setSelectedPanel] = useState<SneakerPanelId>('quarter');
  const [activeTab, setActiveTab] = useState<DockTabId>('customize');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [recentColors, setRecentColors] = useState<string[]>([
    '#EDEBE4',
    '#2E4F43',
    '#D97706',
    '#254E8A',
    '#A87644',
    '#1B1D21',
  ]);

  const [activeCameraPreset, setActiveCameraPreset] =
    useState<CameraPresetId | null>('hero');
  const [turntableActive, setTurntableActive] = useState(true);
  const [turntableSpeed, setTurntableSpeed] =
    useState<TurntableSpeed>('slow');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [hdriEnabled, setHdriEnabled] = useState(true);
  const [hdriPreset, setHdriPreset] = useState<HdriPresetId>('loft');
  const [stageEnvironment, setStageEnvironment] =
    useState<StageEnvironmentId>('loft');

  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [groundedMeta, setGroundedMeta] =
    useState<GroundedColorwayResult | null>(null);

  const [buildsDrawerOpen, setBuildsDrawerOpen] = useState(false);
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>(() =>
    loadSavedBuilds(),
  );
  const [shareCopied, setShareCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const pushRecentColor = useCallback((hex: string) => {
    const upper = hex.toUpperCase();
    setRecentColors((prev) => [
      upper,
      ...prev.filter((c) => c.toUpperCase() !== upper),
    ].slice(0, 8));
  }, []);

  const onPanelPickedRef = useRef<(panelId: SneakerPanelId) => void>(() => {});
  onPanelPickedRef.current = (panelId: SneakerPanelId) => {
    setSelectedPanel(panelId);
    setActiveTab('customize');
    setDockCollapsed(false);
  };

  const onCameraClearedRef = useRef<() => void>(() => {});
  onCameraClearedRef.current = () => {
    setActiveCameraPreset(null);
  };

  const initialConfigRef = useRef(config);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = createSneakerStudio(mount, initialConfigRef.current, {
      onPanelPicked: (id) => onPanelPickedRef.current(id),
      onCameraPresetCleared: () => onCameraClearedRef.current(),
      onContextLost: (lost) => setContextLost(lost),
    });

    controller.setTurntable(true, 'slow');
    studioRef.current = controller;

    return () => {
      controller.dispose();
      studioRef.current = null;
    };
  }, []);

  useEffect(() => {
    studioRef.current?.updateConfig(config);
  }, [config]);

  useEffect(() => {
    studioRef.current?.setTurntable(turntableActive, turntableSpeed);
  }, [turntableActive, turntableSpeed]);

  useEffect(() => {
    studioRef.current?.setExplodeAmount(explodeAmount);
  }, [explodeAmount]);

  useEffect(() => {
    studioRef.current?.setEnvironmentMap(hdriEnabled, hdriPreset);
  }, [hdriEnabled, hdriPreset]);

  useEffect(() => {
    studioRef.current?.setStageEnvironment(stageEnvironment);
  }, [stageEnvironment]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape' && buildsDrawerOpen) {
        setBuildsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [buildsDrawerOpen]);

  const handleSelectPanel = useCallback((panelId: SneakerPanelId) => {
    setSelectedPanel(panelId);
    studioRef.current?.highlightPanel(panelId);
  }, []);

  const handleUpdatePanelColor = useCallback(
    (panelId: SneakerPanelId, color: string) => {
      setConfig((prev) => ({
        ...prev,
        name: prev.name.endsWith('Custom') ? prev.name : `${prev.name} Custom`,
        panels: {
          ...prev.panels,
          [panelId]: {
            ...prev.panels[panelId],
            color,
          },
        },
      }));
      pushRecentColor(color);
      studioRef.current?.highlightPanel(panelId);
    },
    [pushRecentColor],
  );

  const handleCopyColorToPanel = useCallback(
    (targetPanel: SneakerPanelId, color: string) => {
      setConfig((prev) => ({
        ...prev,
        name: prev.name.endsWith('Custom') ? prev.name : `${prev.name} Custom`,
        panels: {
          ...prev.panels,
          [targetPanel]: {
            ...prev.panels[targetPanel],
            color,
          },
        },
      }));
      studioRef.current?.highlightPanel(targetPanel);
      const label =
        SNEAKER_PANELS.find((p) => p.id === targetPanel)?.label ?? targetPanel;
      showToast(`Matched ${label} to ${color.toUpperCase()}`);
    },
    [showToast],
  );

  const handleUpdatePanelFinish = useCallback(
    (panelId: SneakerPanelId, finish: MaterialFinishId) => {
      setConfig((prev) => ({
        ...prev,
        name: prev.name.endsWith('Custom') ? prev.name : `${prev.name} Custom`,
        panels: {
          ...prev.panels,
          [panelId]: {
            ...prev.panels[panelId],
            finish,
          },
        },
      }));
      studioRef.current?.highlightPanel(panelId);
    },
    [],
  );

  const handleChangeSilhouette = useCallback(
    (silhouette: SilhouetteId) => {
      setConfig((prev) => {
        if (prev.silhouette === silhouette) return prev;
        return { ...prev, silhouette };
      });
      const meta = SHOE_SILHOUETTES.find((s) => s.id === silhouette);
      if (meta) {
        showToast(`Switched to ${meta.label}`);
      }
    },
    [showToast],
  );

  const handleApplyColorway = useCallback(
    (preset: ColorwayPreset) => {
      setConfig(cloneSneakerConfig(preset.config));
      setGroundedMeta(null);
      setSearchError(null);
      showToast(`Applied ${preset.name}`);
    },
    [showToast],
  );

  const handleSearchColorway = useCallback(
    async (query: string) => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const res = await fetch('/api/inspire-colorway', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, silhouette: config.silhouette }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(
            (data && typeof data.error === 'string' && data.error) ||
              `Could not retrieve palette from Search (HTTP ${res.status}).`,
          );
        }
        const nextConfig = cloneSneakerConfig(data.colorway as SneakerConfig);
        setConfig(nextConfig);
        setGroundedMeta({
          rationale: data.rationale ?? '',
          sources: Array.isArray(data.sources) ? data.sources : [],
        });
        showToast(`Applied "${nextConfig.name}"`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Search failed.';
        setSearchError(msg);
      } finally {
        setSearchLoading(false);
      }
    },
    [config.silhouette, showToast],
  );

  const handleSelectCameraPreset = useCallback((presetId: CameraPresetId) => {
    setActiveCameraPreset(presetId);
    studioRef.current?.setCameraPreset(presetId);
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    if (!studioRef.current) return;
    const dataUrl = studioRef.current.captureSnapshot();
    if (!dataUrl) {
      showToast('Snapshot unavailable while WebGL is paused');
      return;
    }
    const slug = config.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `kinetix-studio-${slug || 'custom'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Studio PNG snapshot downloaded');
  }, [config.name, showToast]);

  const handleReset = useCallback(() => {
    setConfig(cloneSneakerConfig(DEFAULT_SNEAKER_CONFIG));
    setExplodeAmount(0);
    setGroundedMeta(null);
    setSearchError(null);
    setActiveCameraPreset('hero');
    studioRef.current?.setCameraPreset('hero');
    showToast('Reset to Concrete Chalk');
  }, [showToast]);

  const handleSaveBuild = useCallback(
    (name: string) => {
      const entry: SavedBuild = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        savedAt: new Date().toISOString(),
        config: cloneSneakerConfig({ ...config, name }),
      };
      setSavedBuilds((prev) => {
        const next = [entry, ...prev];
        persistSavedBuilds(next);
        return next;
      });
      setConfig((prev) => ({ ...prev, name }));
      showToast(`Saved "${name}"`);
    },
    [config, showToast],
  );

  const handleLoadBuild = useCallback(
    (build: SavedBuild) => {
      setConfig(cloneSneakerConfig(build.config));
      setBuildsDrawerOpen(false);
      showToast(`Loaded "${build.name}"`);
    },
    [showToast],
  );

  const handleDeleteBuild = useCallback((id: string) => {
    setSavedBuilds((prev) => {
      const next = prev.filter((b) => b.id !== id);
      persistSavedBuilds(next);
      return next;
    });
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    const shareUrl = encodeBuildToShareUrl(config);
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      window.history.replaceState(null, '', shareUrl);
    }
    setShareCopied(true);
    showToast('Shareable build link copied');
    if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    shareTimerRef.current = window.setTimeout(() => setShareCopied(false), 2200);
  }, [config, showToast]);

  const selectedPanelMeta =
    SNEAKER_PANELS.find((p) => p.id === selectedPanel) ?? SNEAKER_PANELS[0];
  const activeSilhouetteMeta =
    SHOE_SILHOUETTES.find((s) => s.id === config.silhouette) ?? SHOE_SILHOUETTES[0];

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#181a1e] select-none">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label={`Interactive 3D ${activeSilhouetteMeta.label} Sneaker Viewport`}
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#181a1e] p-6 text-center">
          <div className="max-w-sm border border-white/10 rounded-xl bg-[#1c1f25] p-6">
            <h2 className="font-display text-lg font-semibold text-[#f4f4f0]">
              3D Studio Context Paused
            </h2>
            <p className="text-xs text-[#9aa1ad] mt-2">
              Your browser temporarily suspended WebGL rendering. Reload the page to restore the concrete loft studio.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Responsive Studio Top Bar */}
      <div className="fixed top-0 inset-x-0 z-10 flex items-start justify-between gap-2.5 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pointer-events-none">
        <header className="min-w-0 flex-1 pointer-events-none">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#f4f4f0] leading-tight whitespace-nowrap">
              Kinetix Studio
            </h1>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[#9aa1ad] min-w-0">
              <span className="hidden sm:inline whitespace-nowrap shrink-0">3D Footwear Lab</span>
              <span aria-hidden="true" className="hidden sm:inline shrink-0">
                ·
              </span>
              <span className="whitespace-nowrap shrink-0">{activeSilhouetteMeta.label}</span>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="truncate">{config.name}</span>
              <span aria-hidden="true" className="hidden md:inline shrink-0">
                ·
              </span>
              <span className="hidden md:inline text-[#d97706] whitespace-nowrap shrink-0">
                {selectedPanelMeta.label}
              </span>
            </div>
          </div>
        </header>

        {/* Compact Studio Utility Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 pointer-events-auto">
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset build and camera"
            title="Reset build and camera"
            className="flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium bg-[#16181c]/95 text-[#c8ccd4] hover:text-[#f4f4f0] border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setBuildsDrawerOpen(true)}
            aria-label="Saved builds"
            className="flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium bg-[#16181c]/95 text-[#c8ccd4] hover:text-[#f4f4f0] border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bookmark className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Builds</span>
            {savedBuilds.length > 0 && (
              <span className="font-mono-tabular text-[11px] text-[#d97706]">
                {savedBuilds.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleCaptureSnapshot}
            aria-label="Download studio snapshot"
            className="flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#f4f4f0] text-[#16181c] hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Snapshot</span>
          </button>
        </div>
      </div>

      {/* Transient Studio Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)] left-1/2 -translate-x-1/2 z-30 max-w-[90vw] truncate px-3.5 py-1.5 rounded-md bg-[#16181c]/95 border border-white/12 text-xs font-medium text-[#f4f4f0] shadow-lg pointer-events-none"
        >
          {toastMessage}
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <BottomDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        config={config}
        selectedPanel={selectedPanel}
        recentColors={recentColors}
        onSelectPanel={handleSelectPanel}
        onUpdatePanelColor={handleUpdatePanelColor}
        onCopyColorToPanel={handleCopyColorToPanel}
        onUpdatePanelFinish={handleUpdatePanelFinish}
        onChangeSilhouette={handleChangeSilhouette}
        onApplyColorway={handleApplyColorway}
        onSearchColorway={handleSearchColorway}
        searchLoading={searchLoading}
        searchError={searchError}
        groundedMeta={groundedMeta}
        activeCameraPreset={activeCameraPreset}
        onSelectCameraPreset={handleSelectCameraPreset}
        turntableActive={turntableActive}
        onToggleTurntable={() => setTurntableActive((prev) => !prev)}
        turntableSpeed={turntableSpeed}
        onChangeTurntableSpeed={setTurntableSpeed}
        explodeAmount={explodeAmount}
        onChangeExplodeAmount={setExplodeAmount}
        hdriEnabled={hdriEnabled}
        onToggleHdri={() => {
          setHdriEnabled((prev) => {
            const next = !prev;
            showToast(next ? 'HDRI reflections enabled' : 'HDRI reflections disabled');
            return next;
          });
        }}
        hdriPreset={hdriPreset}
        onChangeHdriPreset={(preset) => {
          setHdriPreset(preset);
          showToast(
            preset === 'chrome'
              ? 'Showroom Strip HDRI reflections active'
              : 'Concrete Loft HDRI reflections active',
          );
        }}
        stageEnvironment={stageEnvironment}
        onChangeStageEnvironment={(mode) => {
          setStageEnvironment(mode);
          showToast(
            mode === 'solid'
              ? 'Minimal solid studio background active'
              : 'Brushed concrete loft environment active',
          );
        }}
      />

      {/* Saved Builds & Share Drawer */}
      <BuildsDrawer
        open={buildsDrawerOpen}
        onClose={() => setBuildsDrawerOpen(false)}
        currentConfig={config}
        savedBuilds={savedBuilds}
        onSaveBuild={handleSaveBuild}
        onLoadBuild={handleLoadBuild}
        onDeleteBuild={handleDeleteBuild}
        onCopyShareLink={handleCopyShareLink}
        shareCopied={shareCopied}
      />
    </div>
  );
}
