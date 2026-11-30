import React, { useState } from 'react';
import { Bookmark, Check, Copy, Trash2, X } from 'lucide-react';
import { SavedBuild, SHOE_SILHOUETTES, SneakerConfig } from '../types/sneaker';

interface BuildsDrawerProps {
  open: boolean;
  onClose: () => void;
  currentConfig: SneakerConfig;
  savedBuilds: SavedBuild[];
  onSaveBuild: (name: string) => void;
  onLoadBuild: (build: SavedBuild) => void;
  onDeleteBuild: (id: string) => void;
  onCopyShareLink: () => void;
  shareCopied: boolean;
}

export const BuildsDrawer: React.FC<BuildsDrawerProps> = ({
  open,
  onClose,
  currentConfig,
  savedBuilds,
  onSaveBuild,
  onLoadBuild,
  onDeleteBuild,
  onCopyShareLink,
  shareCopied,
}) => {
  const [buildName, setBuildName] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = buildName.trim() || `${currentConfig.name} Custom`;
    onSaveBuild(trimmed);
    setBuildName('');
  };

  return (
    <div
      className="fixed inset-0 z-30 flex justify-end bg-black/45"
      onClick={onClose}
    >
      <aside
        className="w-[min(400px,100vw)] sm:w-[min(380px,92vw)] h-[100dvh] bg-[#16181c] border-l border-white/10 px-4 sm:px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col gap-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#f4f4f0]">
              Saved Builds &amp; Share
            </h2>
            <p className="text-xs text-[#8e95a2] mt-0.5">
              Stored locally in your browser · Shareable via URL
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close builds drawer"
            className="flex items-center justify-center min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-md text-[#8e95a2] hover:text-[#f4f4f0] hover:bg-white/6 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Share Current Build Link */}
        <div className="flex flex-col gap-2 bg-[#1c1f25] border border-white/8 rounded-lg p-3.5">
          <span className="text-xs font-medium text-[#c8ccd4]">
            Share Active Configuration
          </span>
          <button
            type="button"
            onClick={onCopyShareLink}
            className="flex items-center justify-center gap-2 w-full min-h-[40px] sm:min-h-[34px] py-2 px-3 rounded-md text-xs font-medium bg-[#2a2e36] hover:bg-[#343944] text-[#f4f4f0] border border-white/10 transition-colors cursor-pointer"
          >
            {shareCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#d97706]" />
                <span>Share Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Shareable Build Link</span>
              </>
            )}
          </button>
        </div>

        {/* Save Current Build Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <label
            htmlFor="build-name-input"
            className="text-xs font-medium text-[#c8ccd4]"
          >
            Save Current Build
          </label>
          <div className="flex items-center gap-2">
            <input
              id="build-name-input"
              type="text"
              value={buildName}
              onChange={(e) => setBuildName(e.target.value)}
              placeholder={`${currentConfig.name} Custom`}
              maxLength={48}
              className="flex-1 min-w-0 min-h-[40px] sm:min-h-[34px] bg-[#1c1f25] border border-white/10 rounded-md px-3 py-2 text-xs text-[#f4f4f0] placeholder:text-[#686e78] focus:outline-none focus:border-[#d97706]"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-2 rounded-md text-xs font-medium bg-[#f4f4f0] text-[#16181c] hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
        </form>

        {/* Saved Builds List */}
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[#8e95a2]">
            <span>Saved Collection</span>
            <span className="font-mono-tabular">{savedBuilds.length}</span>
          </div>

          {savedBuilds.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center border border-dashed border-white/10 rounded-lg p-6">
              <p className="text-xs text-[#8e95a2]">
                No saved builds yet. Save your current panel combination above to revisit it anytime.
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {savedBuilds.map((build) => {
                const silLabel =
                  SHOE_SILHOUETTES.find((s) => s.id === build.config.silhouette)
                    ?.shortLabel ?? 'Court Low';
                const swatches = [
                  build.config.panels.quarter.color,
                  build.config.panels.mudguard.color,
                  build.config.panels.emblem.color,
                  build.config.panels.outsole.color,
                ];
                return (
                  <div
                    key={build.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#1c1f25] border border-white/8 hover:border-white/20 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadBuild(build)}
                      className="flex-1 min-w-0 flex flex-col items-start gap-1.5 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1 w-20 h-2.5 rounded-sm overflow-hidden border border-white/10">
                        {swatches.map((hex, idx) => (
                          <span
                            key={idx}
                            className="h-full flex-1"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-medium text-[#f4f4f0] truncate w-full">
                        {build.name}
                      </span>
                      <span className="text-[11px] text-[#7a808a] font-mono-tabular">
                        {silLabel} · {new Date(build.savedAt).toLocaleDateString()}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBuild(build.id)}
                      aria-label={`Delete ${build.name}`}
                      className="flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-md text-[#7a808a] hover:text-[#ef4444] hover:bg-white/6 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
