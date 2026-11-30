import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Frame,
  Layers,
  Loader2,
  Palette,
  Pause,
  Pipette,
  Play,
  RotateCw,
  Search,
  Sliders,
  Sun,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  COLORWAY_PRESETS,
  ColorwayPreset,
  DockTabId,
  HdriPresetId,
  MATERIAL_FINISHES,
  MaterialFinishId,
  SHOE_SILHOUETTES,
  SilhouetteId,
  SNEAKER_PANELS,
  SneakerConfig,
  SneakerPanelId,
  StageEnvironmentId,
  STUDIO_SWATCHES,
  TurntableSpeed,
} from '../types/sneaker';
import { AdvancedColorStudio } from './AdvancedColorStudio';

export interface GroundedSource {
  uri: string;
  title: string;
}

export interface GroundedColorwayResult {
  rationale: string;
  sources: GroundedSource[];
}

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTabId;
  onSelectTab: (tab: DockTabId) => void;
  config: SneakerConfig;
  selectedPanel: SneakerPanelId;
  recentColors: string[];
  onSelectPanel: (panelId: SneakerPanelId) => void;
  onUpdatePanelColor: (panelId: SneakerPanelId, color: string) => void;
  onCopyColorToPanel: (targetPanel: SneakerPanelId, color: string) => void;
  onUpdatePanelFinish: (panelId: SneakerPanelId, finish: MaterialFinishId) => void;
  onChangeSilhouette: (silhouette: SilhouetteId) => void;
  onApplyColorway: (preset: ColorwayPreset) => void;
  onSearchColorway: (query: string) => Promise<void>;
  searchLoading: boolean;
  searchError: string | null;
  groundedMeta: GroundedColorwayResult | null;
  activeCameraPreset: CameraPresetId | null;
  onSelectCameraPreset: (presetId: CameraPresetId) => void;
  turntableActive: boolean;
  onToggleTurntable: () => void;
  turntableSpeed: TurntableSpeed;
  onChangeTurntableSpeed: (speed: TurntableSpeed) => void;
  explodeAmount: number;
  onChangeExplodeAmount: (val: number) => void;
  hdriEnabled: boolean;
  onToggleHdri: () => void;
  hdriPreset: HdriPresetId;
  onChangeHdriPreset: (preset: HdriPresetId) => void;
  stageEnvironment: StageEnvironmentId;
  onChangeStageEnvironment: (mode: StageEnvironmentId) => void;
}

const TURNTABLE_SPEEDS: { id: TurntableSpeed; label: string }[] = [
  { id: 'slow', label: '0.5×' },
  { id: 'standard', label: '1.0×' },
  { id: 'fast', label: '1.8×' },
];

export const BottomDock: React.FC<BottomDockProps> = ({
  collapsed,
  onToggleCollapse,
  activeTab,
  onSelectTab,
  config,
  selectedPanel,
  recentColors,
  onSelectPanel,
  onUpdatePanelColor,
  onCopyColorToPanel,
  onUpdatePanelFinish,
  onChangeSilhouette,
  onApplyColorway,
  onSearchColorway,
  searchLoading,
  searchError,
  groundedMeta,
  activeCameraPreset,
  onSelectCameraPreset,
  turntableActive,
  onToggleTurntable,
  turntableSpeed,
  onChangeTurntableSpeed,
  explodeAmount,
  onChangeExplodeAmount,
  hdriEnabled,
  onToggleHdri,
  hdriPreset,
  onChangeHdriPreset,
  stageEnvironment,
  onChangeStageEnvironment,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [advancedPaletteOpen, setAdvancedPaletteOpen] = useState(false);
  const panelStripRef = useRef<HTMLDivElement | null>(null);
  const [panelCanScrollLeft, setPanelCanScrollLeft] = useState(false);
  const [panelCanScrollRight, setPanelCanScrollRight] = useState(false);

  const updatePanelScrollState = useCallback(() => {
    const el = panelStripRef.current;
    if (!el) return;
    setPanelCanScrollLeft(el.scrollLeft > 4);
    setPanelCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    if (collapsed || activeTab !== 'customize') return;
    updatePanelScrollState();
    const el = panelStripRef.current;
    const ro =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => updatePanelScrollState())
        : null;
    if (el && ro) ro.observe(el);
    window.addEventListener('resize', updatePanelScrollState);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updatePanelScrollState);
    };
  }, [collapsed, activeTab, updatePanelScrollState]);

  const scrollPanelStrip = (dir: -1 | 1) => {
    const el = panelStripRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 180, behavior: 'smooth' });
  };

  const activePanelMeta =
    SNEAKER_PANELS.find((p) => p.id === selectedPanel) ?? SNEAKER_PANELS[0];
  const activePanelCfg = config.panels[selectedPanel];

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed || searchLoading) return;
    await onSearchColorway(trimmed);
  };

  return (
    <div
      className={`fixed bottom-[max(0.65rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-20 w-[min(1140px,calc(100vw-1rem))] sm:w-[min(1140px,96vw)] transition-transform duration-300 ease-out pointer-events-none ${
        collapsed ? 'translate-y-[calc(100%+20px)]' : 'translate-y-0'
      }`}
    >
      {/* Expandable Advanced Color Palette Studio (sits cleanly above dock) */}
      {!collapsed && activeTab === 'customize' && (
        <AdvancedColorStudio
          open={advancedPaletteOpen}
          onClose={() => setAdvancedPaletteOpen(false)}
          activePanel={selectedPanel}
          activePanelLabel={activePanelMeta.label}
          color={activePanelCfg.color}
          recentColors={recentColors}
          onChangeColor={(hex) => onUpdatePanelColor(selectedPanel, hex)}
          onCopyColorToPanel={onCopyColorToPanel}
        />
      )}

      {/* Collapse / Expand Handle */}
      <div className="flex justify-center mb-1.5 pointer-events-auto">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Show studio controls' : 'Hide studio controls'}
          className={`flex items-center gap-1.5 min-h-[38px] sm:min-h-[30px] px-3.5 py-1 rounded-t-md text-xs font-medium bg-[#16181c]/95 text-[#c8ccd4] hover:text-[#f4f4f0] border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            collapsed ? '-translate-y-12 rounded-md shadow-lg' : 'border-b-0'
          }`}
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#d97706]" />
              <span>Show Controls</span>
              <span className="hidden md:inline font-mono-tabular text-[11px] text-[#7a808a] ml-0.5">
                H
              </span>
            </>
          ) : (
            <>
              <ChevronDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span>Hide Controls</span>
              <span className="hidden md:inline font-mono-tabular text-[11px] text-[#7a808a] ml-0.5">
                H
              </span>
            </>
          )}
        </button>
      </div>

      {/* Main Dock Container */}
      <div className="pointer-events-auto bg-[#16181c]/95 border border-white/10 rounded-xl shadow-2xl overflow-hidden">
        {/* Top Dock Bar: Two tidy rows below xl, single spacious row on xl+ */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2 px-3 sm:px-3.5 py-2 border-b border-white/8">
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
            {/* Mode Tabs (shrink-0 prevents Stage label clipping on any viewport) */}
            <div className="flex items-center gap-0.5 sm:gap-1 bg-[#1e2127] p-0.5 rounded-lg border border-white/6 shrink-0">
              <button
                type="button"
                onClick={() => onSelectTab('customize')}
                className={`flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[30px] px-2 sm:px-2.5 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'customize'
                    ? 'bg-[#2a2e36] text-[#f4f4f0]'
                    : 'text-[#8e95a2] hover:text-[#f4f4f0]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Customize</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('colorways')}
                className={`flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[30px] px-2 sm:px-2.5 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'colorways'
                    ? 'bg-[#2a2e36] text-[#f4f4f0]'
                    : 'text-[#8e95a2] hover:text-[#f4f4f0]'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Colorways</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('studio')}
                className={`flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[30px] px-2 sm:px-2.5 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'studio'
                    ? 'bg-[#2a2e36] text-[#f4f4f0]'
                    : 'text-[#8e95a2] hover:text-[#f4f4f0]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Stage</span>
              </button>
            </div>

            {/* Mobile/Tablet/Compact Laptop Quick Backdrop, HDRI & Turntable Shortcuts */}
            <div className="flex xl:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onChangeStageEnvironment(stageEnvironment === 'loft' ? 'solid' : 'loft')
                }
                aria-label={
                  stageEnvironment === 'solid'
                    ? 'Switch to concrete loft environment'
                    : 'Switch to clean solid studio background'
                }
                title={
                  stageEnvironment === 'solid'
                    ? 'Switch to Concrete Loft'
                    : 'Switch to Solid Studio'
                }
                className={`hidden sm:flex items-center justify-center gap-1.5 min-h-[34px] sm:min-h-[30px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageEnvironment === 'solid'
                    ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                    : 'bg-[#1e2127] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0]'
                }`}
              >
                <Frame
                  className={`w-3.5 h-3.5 ${stageEnvironment === 'solid' ? 'text-[#d97706]' : ''}`}
                />
                <span>{stageEnvironment === 'solid' ? 'Solid' : 'Loft'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleHdri}
                aria-label={hdriEnabled ? 'Disable HDRI environment reflections' : 'Enable HDRI environment reflections'}
                title={hdriEnabled ? 'Disable HDRI environment reflections' : 'Enable HDRI environment reflections'}
                className={`flex items-center justify-center gap-1.5 min-h-[34px] min-w-[34px] sm:min-h-[30px] px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hdriEnabled
                    ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                    : 'bg-[#1e2127] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0]'
                }`}
              >
                <Sun className={`w-3.5 h-3.5 ${hdriEnabled ? 'text-[#d97706]' : ''}`} />
                <span className="hidden sm:inline">HDRI</span>
              </button>

              <button
                type="button"
                onClick={onToggleTurntable}
                aria-label={turntableActive ? 'Pause turntable' : 'Start turntable'}
                className={`flex items-center justify-center gap-1.5 min-h-[34px] min-w-[34px] sm:min-h-[30px] px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  turntableActive
                    ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                    : 'bg-[#1e2127] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0]'
                }`}
              >
                {turntableActive ? (
                  <Pause className="w-3.5 h-3.5 text-[#d97706]" />
                ) : (
                  <RotateCw className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Turntable</span>
              </button>
            </div>
          </div>

          {/* Shoe Silhouette Type Switcher */}
          <div
            role="group"
            aria-label="Shoe silhouette model"
            className="grid grid-cols-4 xl:flex items-center gap-1 bg-[#1e2127] p-0.5 rounded-lg border border-white/6 shrink-0"
          >
            {SHOE_SILHOUETTES.map((sil) => {
              const isSelected = config.silhouette === sil.id;
              return (
                <button
                  key={sil.id}
                  type="button"
                  title={sil.tagline}
                  onClick={() => onChangeSilhouette(sil.id)}
                  className={`min-h-[34px] xl:min-h-[30px] px-2 xl:px-2.5 py-1.5 rounded-md text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                    isSelected
                      ? 'bg-[#d97706] text-[#16181c] font-semibold'
                      : 'text-[#9aa1ad] hover:text-[#f4f4f0]'
                  }`}
                >
                  {sil.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Desktop Quick Inline Backdrop, HDRI, Turntable & Explode Shortcuts */}
          <div className="hidden xl:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangeStageEnvironment(stageEnvironment === 'loft' ? 'solid' : 'loft')
              }
              title={
                stageEnvironment === 'solid'
                  ? 'Switch to Brushed Concrete Loft'
                  : 'Switch to Clean Solid Studio'
              }
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageEnvironment === 'solid'
                  ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                  : 'bg-[#1e2127] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0]'
              }`}
            >
              <Frame
                className={`w-3.5 h-3.5 ${stageEnvironment === 'solid' ? 'text-[#d97706]' : ''}`}
              />
              <span>{stageEnvironment === 'solid' ? 'Solid' : 'Loft'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleHdri}
              title={hdriEnabled ? 'Disable HDRI environment reflections' : 'Enable HDRI environment reflections'}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hdriEnabled
                  ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                  : 'bg-[#1e2127] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0]'
              }`}
            >
              <Sun className={`w-3.5 h-3.5 ${hdriEnabled ? 'text-[#d97706]' : ''}`} />
              <span>HDRI</span>
            </button>

            <button
              type="button"
              onClick={onToggleTurntable}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                turntableActive
                  ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                  : 'bg-[#1e2127] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0]'
              }`}
            >
              {turntableActive ? (
                <Pause className="w-3.5 h-3.5 text-[#d97706]" />
              ) : (
                <RotateCw className="w-3.5 h-3.5" />
              )}
              <span>Turntable</span>
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-white/10">
              <Layers className="w-3.5 h-3.5 text-[#8e95a2]" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explodeAmount * 100)}
                onChange={(e) => onChangeExplodeAmount(Number(e.target.value) / 100)}
                aria-label="Exploded view separation"
                className="studio-slider w-16"
              />
              <span className="font-mono-tabular text-[11px] text-[#9aa1ad] w-8 text-right">
                {Math.round(explodeAmount * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* Tab Body (scroll-bounded on short viewports so 3D sneaker stays visible above) */}
        <div className="px-3 sm:px-3.5 py-2.5 max-h-[44dvh] sm:max-h-[48dvh] xl:max-h-none overflow-y-auto overscroll-contain">
          {activeTab === 'customize' && (
            <div className="flex flex-col gap-2">
              {/* Row 1: Full wrapped grid on md+ (zero clipping), scrollable with chevrons on mobile */}
              <div className="relative flex items-center gap-1">
                {panelCanScrollLeft && (
                  <button
                    type="button"
                    onClick={() => scrollPanelStrip(-1)}
                    aria-label="Scroll panels left"
                    className="md:hidden flex items-center justify-center w-8 h-9 rounded-md bg-[#1e2127] border border-white/10 text-[#c8ccd4] hover:text-[#f4f4f0] shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}

                <div
                  ref={panelStripRef}
                  onScroll={updatePanelScrollState}
                  className="flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-visible no-scrollbar touch-pan-x flex-1 min-w-0"
                >
                  {SNEAKER_PANELS.map((panel) => {
                    const cfg = config.panels[panel.id];
                    const isActive = panel.id === selectedPanel;
                    return (
                      <button
                        key={panel.id}
                        type="button"
                        onClick={() => onSelectPanel(panel.id)}
                        className={`flex items-center gap-2 min-h-[36px] sm:min-h-[31px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#2a2e36] border-[#d97706] text-[#f4f4f0]'
                            : 'bg-[#1b1e24] border-white/8 text-[#9aa1ad] hover:text-[#f4f4f0] hover:border-white/20'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-white/25 shrink-0"
                          style={{ backgroundColor: cfg.color }}
                        />
                        <span>{panel.label}</span>
                      </button>
                    );
                  })}
                </div>

                {panelCanScrollRight && (
                  <button
                    type="button"
                    onClick={() => scrollPanelStrip(1)}
                    aria-label="Scroll panels right"
                    className="md:hidden flex items-center justify-center w-8 h-9 rounded-md bg-[#1e2127] border border-white/10 text-[#c8ccd4] hover:text-[#f4f4f0] shrink-0 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Row 2: Active Panel Material Finishes */}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/6">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x">
                  <span className="text-[11px] font-medium text-[#d97706] mr-0.5 whitespace-nowrap shrink-0">
                    {activePanelMeta.label}
                  </span>
                  <span aria-hidden="true" className="text-[#5c626e] text-xs mr-0.5">
                    ·
                  </span>
                  {activePanelMeta.allowedFinishes.map((finishId) => {
                    const meta = MATERIAL_FINISHES[finishId];
                    const isSelected = activePanelCfg.finish === finishId;
                    return (
                      <button
                        key={finishId}
                        type="button"
                        onClick={() => onUpdatePanelFinish(selectedPanel, finishId)}
                        className={`min-h-[34px] sm:min-h-[28px] px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-[#f4f4f0] text-[#16181c] border-[#f4f4f0]'
                            : 'bg-[#1e2127] text-[#a5acb8] border-white/8 hover:text-[#f4f4f0]'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                <div className="hidden md:flex items-center gap-2 shrink-0 text-[11px] text-[#8e95a2]">
                  <span>{MATERIAL_FINISHES[activePanelCfg.finish].label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular uppercase text-[#c8ccd4]">
                    {activePanelCfg.color}
                  </span>
                </div>
              </div>

              {/* Row 3: 14 Quick Studio Swatches + Advanced Palette Studio Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1.5 border-t border-white/6">
                <div className="grid grid-cols-7 sm:flex sm:flex-wrap items-center gap-1.5">
                  {STUDIO_SWATCHES.map((swatch) => {
                    const isColorActive =
                      activePanelCfg.color.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.name}
                        aria-label={`Set ${activePanelMeta.label} color to ${swatch.name}`}
                        onClick={() => onUpdatePanelColor(selectedPanel, swatch.hex)}
                        className={`w-full sm:w-7 h-8 sm:h-7 rounded-md border transition-transform shrink-0 cursor-pointer ${
                          isColorActive
                            ? 'border-[#d97706] ring-2 ring-[#d97706]/60 scale-105 sm:scale-110'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setAdvancedPaletteOpen((prev) => !prev)}
                  className={`flex items-center justify-center gap-2 min-h-[38px] sm:min-h-[30px] px-3 py-1 rounded-md border transition-colors shrink-0 cursor-pointer ${
                    advancedPaletteOpen
                      ? 'bg-[#2a2e36] border-[#d97706] text-[#f4f4f0]'
                      : 'bg-[#1e2127] border-white/12 text-[#c8ccd4] hover:border-white/25 hover:text-[#f4f4f0]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-sm border border-white/25 shrink-0"
                    style={{ backgroundColor: activePanelCfg.color }}
                  />
                  <Pipette className="w-3.5 h-3.5 text-[#d97706]" />
                  <span className="text-xs font-medium whitespace-nowrap">
                    Advanced Palette
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#9aa1ad] uppercase">
                    {activePanelCfg.color}
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'colorways' && (
            <div className="flex flex-col gap-2.5">
              {/* Curated Colorway Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {COLORWAY_PRESETS.map((preset) => {
                  const isActive = config.name === preset.name;
                  const silLabel =
                    SHOE_SILHOUETTES.find((s) => s.id === preset.config.silhouette)
                      ?.shortLabel ?? 'Court Low';
                  const previewColors = [
                    preset.config.panels.quarter.color,
                    preset.config.panels.mudguard.color,
                    preset.config.panels.emblem.color,
                    preset.config.panels.outsole.color,
                  ];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.subtitle}
                      onClick={() => onApplyColorway(preset)}
                      className={`flex flex-col items-start gap-1 min-h-[54px] p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#2a2e36] border-[#d97706] text-[#f4f4f0]'
                          : 'bg-[#1b1e24] border-white/8 text-[#c8ccd4] hover:border-white/20 hover:text-[#f4f4f0]'
                      }`}
                    >
                      <div className="flex items-center w-full h-2.5 rounded-sm overflow-hidden border border-white/10">
                        {previewColors.map((hex, i) => (
                          <span
                            key={i}
                            className="h-full flex-1"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-medium truncate w-full">{preset.name}</span>
                      <span className="text-[10px] text-[#7a808a] truncate w-full">{silLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Google Search Grounded Colorway Inspiration Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1.5 border-t border-white/6"
              >
                <div className="relative flex-1 flex items-center">
                  <Search className="w-3.5 h-3.5 text-[#7a808a] absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Generate colorway from live web trends (e.g. Tokyo streetwear)..."
                    maxLength={140}
                    className="w-full min-h-[38px] sm:min-h-[32px] bg-[#1b1e24] border border-white/10 rounded-md pl-8 pr-3 py-1.5 text-xs text-[#f4f4f0] placeholder:text-[#6c7380] focus:outline-none focus:border-[#d97706]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchLoading || !searchQuery.trim()}
                  className="flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[32px] px-3.5 py-1.5 rounded-md text-xs font-medium bg-[#f4f4f0] text-[#16181c] hover:bg-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {searchLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Searching...</span>
                    </>
                  ) : (
                    <span>Search Palette</span>
                  )}
                </button>
              </form>

              {searchError && (
                <p className="text-[11px] text-[#f87171]">{searchError}</p>
              )}

              {groundedMeta && !searchError && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9aa1ad] pt-0.5">
                  <span className="truncate max-w-full sm:max-w-[540px]">{groundedMeta.rationale}</span>
                  {groundedMeta.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {groundedMeta.sources
                        .filter((src) => /^https?:\/\//i.test(src.uri))
                        .map((src, idx) => (
                          <a
                            key={`${src.uri}-${idx}`}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#c8ccd4] hover:text-[#d97706] underline underline-offset-2 whitespace-nowrap"
                          >
                            <span className="max-w-[120px] truncate">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'studio' && (
            <div className="flex flex-col gap-2.5">
              {/* Camera Orbit Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#7a808a] mr-1 whitespace-nowrap shrink-0">
                  Camera
                </span>
                {CAMERA_PRESETS.map((preset) => {
                  const isActive = activeCameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectCameraPreset(preset.id)}
                      className={`min-h-[36px] sm:min-h-[30px] px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[#f4f4f0] text-[#16181c] border-[#f4f4f0]'
                          : 'bg-[#1e2127] text-[#a5acb8] border-white/8 hover:text-[#f4f4f0]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Turntable Speed, Stage Backdrop, HDRI & Exploded Inspection */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-2 border-t border-white/6">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleTurntable}
                    className={`flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      turntableActive
                        ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                        : 'bg-[#1e2127] border-white/8 text-[#a5acb8] hover:text-[#f4f4f0]'
                    }`}
                  >
                    {turntableActive ? (
                      <Pause className="w-3.5 h-3.5 text-[#d97706]" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>Turntable</span>
                  </button>
                  <div className="flex items-center bg-[#1e2127] rounded-md border border-white/8 p-0.5">
                    {TURNTABLE_SPEEDS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onChangeTurntableSpeed(s.id)}
                        className={`min-h-[30px] sm:min-h-[24px] px-2 py-1 rounded text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                          turntableSpeed === s.id
                            ? 'bg-[#2a2e36] text-[#f4f4f0]'
                            : 'text-[#7a808a] hover:text-[#c8ccd4]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:pl-2 sm:border-l sm:border-white/10">
                  <span className="text-[11px] text-[#7a808a] whitespace-nowrap">Stage</span>
                  <div className="flex items-center bg-[#1e2127] rounded-md border border-white/8 p-0.5">
                    {(
                      [
                        { id: 'loft', label: 'Concrete Loft' },
                        { id: 'solid', label: 'Solid Studio' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeStageEnvironment(opt.id)}
                        className={`min-h-[30px] sm:min-h-[24px] px-2.5 py-1 rounded text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                          stageEnvironment === opt.id
                            ? 'bg-[#2a2e36] text-[#f4f4f0]'
                            : 'text-[#7a808a] hover:text-[#c8ccd4]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:pl-2 sm:border-l sm:border-white/10">
                  <button
                    type="button"
                    onClick={onToggleHdri}
                    className={`flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      hdriEnabled
                        ? 'bg-[#d97706]/15 border-[#d97706]/60 text-[#f4f4f0]'
                        : 'bg-[#1e2127] border-white/8 text-[#a5acb8] hover:text-[#f4f4f0]'
                    }`}
                  >
                    <Sun className={`w-3.5 h-3.5 ${hdriEnabled ? 'text-[#d97706]' : ''}`} />
                    <span>HDRI</span>
                  </button>
                  {hdriEnabled && (
                    <div className="flex items-center bg-[#1e2127] rounded-md border border-white/8 p-0.5">
                      {(
                        [
                          { id: 'loft', label: 'Loft' },
                          { id: 'chrome', label: 'Showroom' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeHdriPreset(opt.id)}
                          className={`min-h-[30px] sm:min-h-[24px] px-2 py-1 rounded text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                            hdriPreset === opt.id
                              ? 'bg-[#2a2e36] text-[#f4f4f0]'
                              : 'text-[#7a808a] hover:text-[#c8ccd4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto sm:pl-2 sm:border-l sm:border-white/10">
                  <span className="text-[11px] text-[#7a808a] whitespace-nowrap">Explode</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(explodeAmount * 100)}
                    onChange={(e) => onChangeExplodeAmount(Number(e.target.value) / 100)}
                    aria-label="Exploded view separation"
                    className="studio-slider flex-1 sm:w-20"
                  />
                  <span className="font-mono-tabular text-[11px] text-[#c8ccd4] w-9 text-right">
                    {Math.round(explodeAmount * 100)}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
