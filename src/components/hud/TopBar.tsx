import React, { useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  Flame,
  Handshake,
  HelpCircle,
  LogOut,
  Mic,
  MicOff,
  Moon,
  MoreHorizontal,
  Music2,
  Newspaper,
  Pause,
  Play,
  Save,
  ScrollText,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  ThermometerSun,
  Video,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { MusicMood } from '../../game/audio';
import { CONSTITUTIONAL_REFORM_DEFS, POLICY_LIST, WEATHER_INFO } from '../../game/config';
import type { FactionState, HeatmapLens, MatchSnapshot } from '../../game/types';
import { FlagBadge } from '../FlagBadge';
import type { CameraMode } from '../GameViewport';

interface TopBarProps {
  snapshot: MatchSnapshot;
  self: FactionState;
  heatmapLens: HeatmapLens;
  cameraMode: CameraMode;
  paused: boolean;
  simSpeed: 1 | 1.5 | 2;
  isMultiplayer: boolean;
  musicMuted: boolean;
  voiceMuted: boolean;
  musicMood: MusicMood;
  muted: boolean;
  onSetHeatmapLens: (lens: HeatmapLens) => void;
  onOpenDiplomacy: () => void;
  onOpenPolicyTree: () => void;
  onCycleCameraMode: () => void;
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onToggleMusic: () => void;
  onToggleVoice?: () => void;
  onToggleMute: () => void;
  onSaveMatch?: () => void;
  onOpenGuide: () => void;
  onLeave: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  snapshot,
  self,
  heatmapLens,
  cameraMode,
  paused,
  simSpeed,
  isMultiplayer,
  musicMuted,
  voiceMuted,
  musicMood,
  muted,
  onSetHeatmapLens,
  onOpenDiplomacy,
  onOpenPolicyTree,
  onCycleCameraMode,
  onTogglePause,
  onCycleSpeed,
  onToggleMusic,
  onToggleVoice,
  onToggleMute,
  onSaveMatch,
  onOpenGuide,
  onLeave,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen && !dispatchOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setDispatchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setMenuOpen(false);
        setDispatchOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, dispatchOpen]);

  const wInfo = WEATHER_INFO[snapshot.weather];
  const incomingProposals = snapshot.proposals.filter((p) => p.toFactionId === self.id).length;
  const latestHeadline = snapshot.headlines[0] ?? null;

  const dayPhase = snapshot.dayTimePhase ?? 0.35;
  const dayLabel =
    dayPhase < 0.2 || dayPhase >= 0.85
      ? 'Night'
      : dayPhase < 0.34
      ? 'Dawn'
      : dayPhase < 0.7
      ? 'Day'
      : 'Dusk';

  const formatRes = (n: number) => Math.floor(n).toLocaleString();

  return (
    <div ref={rootRef} className="pointer-events-auto relative z-20">
      <header className="flex h-11 items-center justify-between gap-4 border-b border-[#f5f2eb]/12 bg-[#111820]/94 px-3 text-xs sm:px-4">
        {/* Left: Party identity & resources */}
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="flex shrink-0 items-center gap-2 border-r border-[#f5f2eb]/12 pr-3">
            <FlagBadge design={self.flagDesign} fallbackColor={self.colorHex} width={22} height={14} />
            <span className="font-display max-w-[90px] truncate text-sm font-bold text-[#f5f2eb] sm:max-w-[140px]">
              {self.name}
            </span>
          </div>

          <div className="flex items-center gap-3 whitespace-nowrap font-mono-num">
            <span title="Funds">
              <span className="text-[#f5f2eb]/50">F </span>
              <span className="font-semibold text-[#f4c84d]">{formatRes(self.resources.funds)}</span>
            </span>
            <span title="Materials">
              <span className="text-[#f5f2eb]/50">M </span>
              <span className="font-semibold text-[#d3c2a3]">{formatRes(self.resources.materials)}</span>
            </span>
            <span title="Goodwill / Influence">
              <span className="text-[#f5f2eb]/50">GW </span>
              <span className="font-semibold text-[#7ce0a8]">{formatRes(self.resources.goodwill)}</span>
            </span>
            <span className="hidden sm:inline" title="Squad Supply">
              <span className="text-[#f5f2eb]/50">Sup </span>
              <span className="font-semibold text-[#f5f2eb]">
                {self.supplyUsed}/{self.supplyMax}
              </span>
            </span>
          </div>

          <div
            className="hidden items-center gap-1.5 border-l border-[#f5f2eb]/12 pl-3 lg:flex"
            title={wInfo.effect}
          >
            {snapshot.weather === 'blizzard' ? (
              <Snowflake className="h-3.5 w-3.5 text-[#a8d8ff]" />
            ) : snapshot.weather === 'flash_flood' ? (
              <Waves className="h-3.5 w-3.5 text-[#4ea8de]" />
            ) : snapshot.weather === 'monsoon' ? (
              <CloudRain className="h-3.5 w-3.5 text-[#6cb8ff]" />
            ) : snapshot.weather === 'heatwave' ? (
              <ThermometerSun className="h-3.5 w-3.5 text-[#e87a4a]" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#f4c84d]" />
            )}
            <span className="font-medium" style={{ color: wInfo.colorHex }}>
              {wInfo.label}
            </span>
            <span className="font-mono-num text-[11px] text-[#f5f2eb]/50">
              {Math.ceil(snapshot.weatherRemainingSec)}s
            </span>
          </div>

          <div className="hidden items-center gap-1 text-[#f5f2eb]/65 xl:flex">
            {dayLabel === 'Dawn' ? (
              <Sunrise className="h-3.5 w-3.5 text-[#ffb57d]" />
            ) : dayLabel === 'Dusk' ? (
              <Sunset className="h-3.5 w-3.5 text-[#e88c68]" />
            ) : dayLabel === 'Night' ? (
              <Moon className="h-3.5 w-3.5 text-[#8cb8f0]" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#f4c84d]" />
            )}
            <span>{dayLabel}</span>
          </div>
        </div>

        {/* Center/Right: Core strategic actions & mandate tally */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-1.5 pr-2 text-xs md:flex font-mono-num">
            <span className="font-bold text-[#f5f2eb]">
              {self.provincesHeld}/{snapshot.victoryTarget}
            </span>
            <span className="text-[#f5f2eb]/35" aria-hidden="true">·</span>
            <span className="text-[#f4c84d]">{self.seats} seats</span>
          </div>

          <button
            onClick={() => onSetHeatmapLens(heatmapLens === 'off' ? 'sentiment' : 'off')}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f4c84d] ${
              heatmapLens !== 'off'
                ? 'bg-[#f4c84d]/20 text-[#f4c84d]'
                : 'bg-[#f5f2eb]/7 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/14'
            }`}
            title="Toggle 3D overlay lens (M)"
          >
            <Flame className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lens</span>
          </button>

          <button
            onClick={onOpenDiplomacy}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f4c84d] ${
              incomingProposals > 0
                ? 'bg-[#f4c84d]/20 text-[#f4c84d]'
                : 'bg-[#f5f2eb]/7 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/14'
            }`}
            title="Diplomacy & Treaties (C)"
          >
            <Handshake className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              Diplomacy{incomingProposals > 0 ? ` · ${incomingProposals}` : ''}
            </span>
          </button>

          <button
            onClick={onOpenPolicyTree}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f4c84d] ${
              self.reformInProgress
                ? 'bg-[#f4c84d]/20 text-[#f4c84d]'
                : self.policyInProgress
                ? 'bg-[#6cb8ff]/20 text-[#6cb8ff]'
                : 'bg-[#f5f2eb]/7 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/14'
            }`}
            title={
              self.constitutionalReform
                ? `Charter: ${CONSTITUTIONAL_REFORM_DEFS[self.constitutionalReform].label}`
                : 'Policies & Constitutional Reforms (T)'
            }
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline font-mono-num">
              Policies {self.policies.length}/{POLICY_LIST.length}
              {self.reformInProgress
                ? ` · ${Math.ceil(self.reformRemainingSec)}s`
                : self.policyInProgress
                ? ` · ${Math.ceil(self.policyRemainingSec)}s`
                : ''}
            </span>
          </button>

          <button
            onClick={onCycleCameraMode}
            className={`hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer md:flex focus-visible:outline-2 focus-visible:outline-[#f4c84d] ${
              cameraMode !== 'free'
                ? 'bg-[#7ce0a8]/18 text-[#7ce0a8]'
                : 'bg-[#f5f2eb]/7 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/14'
            }`}
            title="Cycle camera mode (V)"
          >
            <Video className="h-3.5 w-3.5" />
            <span className="capitalize">
              {cameraMode === 'free' ? 'Free Cam' : cameraMode === 'follow' ? 'Follow' : 'Director'}
            </span>
          </button>

          {!isMultiplayer && (
            <button
              onClick={onTogglePause}
              className={`rounded-md p-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f4c84d] ${
                paused
                  ? 'bg-[#f4c84d]/22 text-[#f4c84d]'
                  : 'bg-[#f5f2eb]/7 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/14'
              }`}
              title={paused ? 'Resume (P)' : 'Pause (P)'}
              aria-label={paused ? 'Resume' : 'Pause'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          )}

          <button
            onClick={() => {
              setDispatchOpen(false);
              setMenuOpen((v) => !v);
            }}
            className={`rounded-md p-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f4c84d] ${
              menuOpen
                ? 'bg-[#f5f2eb]/20 text-[#f5f2eb]'
                : 'bg-[#f5f2eb]/7 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/14'
            }`}
            title="Match settings & controls"
            aria-label="Match settings"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Quiet single-line latest dispatch bar (replaces noisy marquee ticker) */}
      {latestHeadline && (
        <div className="flex items-center justify-between border-b border-[#f5f2eb]/8 bg-[#111820]/80 px-3 py-1 text-[11px] sm:px-4">
          <button
            onClick={() => {
              setMenuOpen(false);
              setDispatchOpen((v) => !v);
            }}
            className="flex min-w-0 items-center gap-2 text-left text-[#f5f2eb]/82 hover:text-[#f5f2eb] cursor-pointer"
          >
            <Newspaper className="h-3 w-3 shrink-0 text-[#f4c84d]" />
            <span className="shrink-0 font-medium text-[#f4c84d]">{latestHeadline.category}</span>
            <span className="text-[#f5f2eb]/35" aria-hidden="true">·</span>
            <span className="truncate">{latestHeadline.text}</span>
          </button>
          <span className="ml-3 shrink-0 font-mono-num text-[10px] text-[#f5f2eb]/45">
            {snapshot.headlines.length} dispatches
          </span>
        </div>
      )}

      {/* Dispatch log dropdown */}
      {dispatchOpen && (
        <div className="absolute left-3 top-[74px] z-30 max-h-64 w-[min(480px,92vw)] overflow-y-auto rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/96 p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#f5f2eb]/70">
            <span>Campaign Dispatches</span>
            <button
              onClick={() => setDispatchOpen(false)}
              className="text-[#f4c84d] hover:underline cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="divide-y divide-[#f5f2eb]/8">
            {snapshot.headlines.map((h) => (
              <div key={h.id} className="flex items-start justify-between gap-3 py-1.5 text-[11px]">
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-[#f4c84d]">{h.category}</span>
                  <span className="mx-1.5 text-[#f5f2eb]/35" aria-hidden="true">·</span>
                  <span className="text-[#f5f2eb]/86">{h.text}</span>
                </div>
                <span className="shrink-0 font-mono-num text-[10px] text-[#f5f2eb]/45">
                  {Math.floor(h.atSec)}s
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact Settings & Audio Popover */}
      {menuOpen && (
        <div className="absolute right-3 top-12 z-30 w-56 rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/96 p-1.5 shadow-2xl text-xs">
          {!isMultiplayer && (
            <button
              onClick={onCycleSpeed}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/10 cursor-pointer"
            >
              <span>Simulation speed</span>
              <span className="font-mono-num font-semibold text-[#f4c84d]">{simSpeed}×</span>
            </button>
          )}
          <button
            onClick={onToggleMusic}
            className="flex w-full items-center justify-between rounded px-2.5 py-2 text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/10 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Music2 className="h-3.5 w-3.5 text-[#f4c84d]" />
              <span>Music</span>
            </span>
            <span className="capitalize text-[#f5f2eb]/60">{musicMuted ? 'Off' : musicMood}</span>
          </button>
          {onToggleVoice && (
            <button
              onClick={onToggleVoice}
              className="flex w-full items-center justify-between rounded px-2.5 py-2 text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/10 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {voiceMuted ? <MicOff className="h-3.5 w-3.5 text-[#f5f2eb]/45" /> : <Mic className="h-3.5 w-3.5 text-[#7ce0a8]" />}
                <span>Speech voices</span>
              </span>
              <span className="text-[#f5f2eb]/60">{voiceMuted ? 'Off' : 'On'}</span>
            </button>
          )}
          <button
            onClick={onToggleMute}
            className="flex w-full items-center justify-between rounded px-2.5 py-2 text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/10 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {muted ? <VolumeX className="h-3.5 w-3.5 text-[#f5f2eb]/45" /> : <Volume2 className="h-3.5 w-3.5 text-[#f5f2eb]/80" />}
              <span>All audio</span>
            </span>
            <span className="text-[#f5f2eb]/60">{muted ? 'Muted' : 'Active'}</span>
          </button>
          {onSaveMatch && !isMultiplayer && (
            <button
              onClick={() => {
                onSaveMatch();
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/10 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-[#7ce0a8]" />
              <span>Save match</span>
            </button>
          )}
          <button
            onClick={() => {
              onOpenGuide();
              setMenuOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/10 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#6cb8ff]" />
            <span>Field reference (G)</span>
          </button>
          <div className="my-1 border-t border-[#f5f2eb]/10" />
          <button
            onClick={onLeave}
            className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-[#ff9388] hover:bg-[#e84c3d]/16 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Exit to menu</span>
          </button>
        </div>
      )}
    </div>
  );
};
