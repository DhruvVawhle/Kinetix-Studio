import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  ADVANCED_COLOR_COLLECTIONS,
  SNEAKER_PANELS,
  SneakerPanelId,
} from '../types/sneaker';

interface AdvancedColorStudioProps {
  open: boolean;
  onClose: () => void;
  activePanel: SneakerPanelId;
  activePanelLabel: string;
  color: string;
  recentColors: string[];
  onChangeColor: (hex: string) => void;
  onCopyColorToPanel: (targetPanel: SneakerPanelId, hex: string) => void;
}

interface HSV {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [237, 235, 228];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsv(r: number, g: number, b: number): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

function hexToHsv(hex: string): HSV {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

export const AdvancedColorStudio: React.FC<AdvancedColorStudioProps> = ({
  open,
  onClose,
  activePanel,
  activePanelLabel,
  color,
  recentColors,
  onChangeColor,
  onCopyColorToPanel,
}) => {
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(color));
  const [hexDraft, setHexDraft] = useState(color.toUpperCase());
  const [activeCollection, setActiveCollection] = useState(
    ADVANCED_COLOR_COLLECTIONS[0].id,
  );
  const [copiedHex, setCopiedHex] = useState(false);

  const svPadRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const normalized = color.toUpperCase();
    setHexDraft(normalized);
    // Preserve hue if saturation/value drops to neutral black/white during drag
    const next = hexToHsv(normalized);
    setHsv((prev) => ({
      h: next.s < 1 || next.v < 1 ? prev.h : next.h,
      s: next.s,
      v: next.v,
    }));
  }, [color]);

  if (!open) return null;

  const updateFromHsv = (next: HSV) => {
    setHsv(next);
    const nextHex = hsvToHex(next.h, next.s, next.v);
    setHexDraft(nextHex);
    onChangeColor(nextHex);
  };

  const handleSvPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = svPadRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    updateFromHsv({
      h: hsv.h,
      s: x * 100,
      v: (1 - y) * 100,
    });
  };

  const handleHuePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = hueBarRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    updateFromHsv({
      h: x * 360,
      s: hsv.s,
      v: hsv.v,
    });
  };

  const handleHexInputChange = (val: string) => {
    const upper = val.toUpperCase();
    setHexDraft(upper);
    const candidate = upper.startsWith('#') ? upper : `#${upper}`;
    if (/^#[0-9A-F]{6}$/.test(candidate)) {
      const next = hexToHsv(candidate);
      setHsv(next);
      onChangeColor(candidate);
    }
  };

  const handleCopyHex = async () => {
    try {
      await navigator.clipboard.writeText(color.toUpperCase());
    } catch {
      // Ignore clipboard failures
    }
    setCopiedHex(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedHex(false), 1600);
  };

  const [r, g, b] = hexToRgb(color);
  const [hslH, hslS, hslL] = rgbToHsl(r, g, b);
  const pureHueHex = hsvToHex(hsv.h, 100, 100);

  // Live harmonies derived from current HSV
  const baseSat = Math.max(22, hsv.s);
  const baseVal = Math.max(28, hsv.v);
  const harmonies = [
    { label: 'Comp', hex: hsvToHex(hsv.h + 180, baseSat, baseVal) },
    { label: 'Analog -', hex: hsvToHex(hsv.h - 32, baseSat, baseVal) },
    { label: 'Analog +', hex: hsvToHex(hsv.h + 32, baseSat, baseVal) },
    { label: 'Triad 1', hex: hsvToHex(hsv.h + 120, baseSat, baseVal) },
    { label: 'Triad 2', hex: hsvToHex(hsv.h + 240, baseSat, baseVal) },
  ];

  // 5-step tonal ramp (shadow -> tint)
  const tonalRamp = [
    hsvToHex(hsv.h, clamp(hsv.s * 1.15, 0, 100), clamp(hsv.v * 0.32, 10, 96)),
    hsvToHex(hsv.h, clamp(hsv.s * 1.08, 0, 100), clamp(hsv.v * 0.62, 16, 98)),
    color.toUpperCase(),
    hsvToHex(hsv.h, clamp(hsv.s * 0.65, 0, 100), clamp(hsv.v + (100 - hsv.v) * 0.48, 25, 98)),
    hsvToHex(hsv.h, clamp(hsv.s * 0.25, 0, 100), clamp(hsv.v + (100 - hsv.v) * 0.84, 40, 99)),
  ];

  const currentCollection =
    ADVANCED_COLOR_COLLECTIONS.find((c) => c.id === activeCollection) ??
    ADVANCED_COLOR_COLLECTIONS[0];

  const quickSyncTargets = (
    [
      'emblem',
      'heelTab',
      'laces',
      'outsole',
    ] as SneakerPanelId[]
  ).filter((id) => id !== activePanel);

  return (
    <div
      role="dialog"
      aria-label="Advanced Color Palette Studio"
      className="pointer-events-auto mb-2 bg-[#16181c]/98 border border-white/12 rounded-xl shadow-2xl p-3 sm:p-3.5 text-[#f4f4f0] max-h-[48dvh] md:max-h-[58dvh] lg:max-h-none overflow-y-auto overscroll-contain"
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/8">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-4 h-4 rounded border border-white/25 shrink-0"
            style={{ backgroundColor: color }}
          />
          <span className="font-display text-xs font-semibold tracking-tight whitespace-nowrap">
            Advanced Palette
          </span>
          <span aria-hidden="true" className="text-[#5c626e] text-xs">
            ·
          </span>
          <span className="text-xs text-[#d97706] font-medium truncate">
            {activePanelLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close advanced palette"
          className="flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 rounded-md text-[#8e95a2] hover:text-[#f4f4f0] hover:bg-white/5 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
        {/* Left Column: 2D HSV Spectrum Area + Hue Bar + Exact Readouts */}
        <div className="md:col-span-5 flex flex-col gap-2">
          <div
            ref={svPadRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleSvPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleSvPointer(e);
            }}
            className="relative w-full h-28 sm:h-32 rounded-lg overflow-hidden border border-white/12 cursor-crosshair touch-none"
            style={{ backgroundColor: pureHueHex }}
          >
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to right, #ffffff, rgba(255,255,255,0))',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to top, #000000, rgba(0,0,0,0))',
              }}
            />
            <div
              className="absolute w-4 h-4 sm:w-3.5 sm:h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)] pointer-events-none"
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: color,
              }}
            />
          </div>

          {/* 360° Hue Bar */}
          <div
            ref={hueBarRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleHuePointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleHuePointer(e);
            }}
            className="relative w-full h-5 sm:h-3.5 rounded-md border border-white/12 cursor-ew-resize touch-none"
            style={{
              background:
                'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            }}
          >
            <div
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 sm:w-2.5 h-6 sm:h-4 rounded-sm border border-white bg-[#16181c] shadow pointer-events-none"
              style={{ left: `${(hsv.h / 360) * 100}%` }}
            />
          </div>

          {/* HEX input + HSL readout */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1 bg-[#1e2127] border border-white/10 rounded-md px-2 py-1.5 sm:py-1">
              <input
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexInputChange(e.target.value)}
                onBlur={() => setHexDraft(color.toUpperCase())}
                maxLength={7}
                aria-label="Hex color code"
                className="w-[70px] bg-transparent text-xs font-mono-tabular uppercase text-[#f4f4f0] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyHex}
                title="Copy hex code"
                className="text-[#8e95a2] hover:text-[#f4f4f0] p-0.5 cursor-pointer"
              >
                {copiedHex ? (
                  <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-[#22c55e]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                )}
              </button>
            </div>

            <span className="font-mono-tabular text-[11px] text-[#8e95a2] whitespace-nowrap">
              H {hslH}° · S {hslS}% · L {hslL}%
            </span>
          </div>
        </div>

        {/* Right Column: Collections, Live Harmonies, Tonal Ramp & Multi-Panel Sync */}
        <div className="md:col-span-7 flex flex-col justify-between gap-2.5">
          {/* Curated Material Collections */}
          <div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar mb-2 touch-pan-x">
              {ADVANCED_COLOR_COLLECTIONS.map((col) => {
                const isActive = col.id === activeCollection;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setActiveCollection(col.id)}
                    className={`min-h-[32px] sm:min-h-0 px-2.5 sm:px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#2a2e36] text-[#f4f4f0]'
                        : 'text-[#8e95a2] hover:text-[#f4f4f0]'
                    }`}
                  >
                    {col.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
              {currentCollection.swatches.map((sw) => {
                const active = sw.hex.toLowerCase() === color.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    title={`${sw.name} (${sw.hex})`}
                    onClick={() => onChangeColor(sw.hex)}
                    className={`h-8 sm:h-6 rounded border transition-transform cursor-pointer ${
                      active
                        ? 'border-[#d97706] ring-1 ring-[#d97706] scale-105'
                        : 'border-white/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Tonal Ramp + Computed Color Harmonies */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/6">
            <div>
              <span className="block text-[11px] font-medium text-[#8e95a2] mb-1">
                Tonal Shades
              </span>
              <div className="flex items-center gap-1">
                {tonalRamp.map((hex, idx) => (
                  <button
                    key={`${hex}-${idx}`}
                    type="button"
                    title={hex}
                    onClick={() => onChangeColor(hex)}
                    className="flex-1 h-7 sm:h-5 rounded-sm border border-white/15 hover:scale-y-110 transition-transform cursor-pointer"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#8e95a2] mb-1">
                Harmonies
              </span>
              <div className="flex items-center gap-1">
                {harmonies.map((h) => (
                  <button
                    key={h.label}
                    type="button"
                    title={`${h.label}: ${h.hex}`}
                    onClick={() => onChangeColor(h.hex)}
                    className="flex-1 h-7 sm:h-5 rounded-sm border border-white/15 hover:scale-y-110 transition-transform cursor-pointer"
                    style={{ backgroundColor: h.hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Recent Colors + Quick Accent Sync */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/6">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#8e95a2] mr-0.5">
                Recent
              </span>
              {recentColors.slice(0, 6).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  onClick={() => onChangeColor(hex)}
                  className="w-6 h-6 sm:w-4 sm:h-4 rounded-sm border border-white/20 hover:scale-110 transition-transform cursor-pointer"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-[#7a808a] mr-0.5">Match to:</span>
              {quickSyncTargets.slice(0, 3).map((targetId) => {
                const label =
                  SNEAKER_PANELS.find((p) => p.id === targetId)?.label ?? targetId;
                return (
                  <button
                    key={targetId}
                    type="button"
                    onClick={() => onCopyColorToPanel(targetId, color)}
                    className="px-2 py-1 sm:px-1.5 sm:py-0.5 rounded bg-[#1e2127] hover:bg-[#2a2e36] border border-white/8 text-[11px] sm:text-[10px] text-[#c8ccd4] hover:text-[#f4f4f0] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
