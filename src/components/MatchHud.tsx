import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  LogOut,
  Flame,
  ScrollText,
  Handshake,
  CloudRain,
  Sun,
  ThermometerSun,
  Newspaper,
  Video,
  Pause,
  Play,
  Music2,
  Trophy,
  Snowflake,
  Waves,
  Sunrise,
  Sunset,
  Moon,
  Radio,
  ShieldCheck,
  Lock,
  Truck,
  Wrench,
  Vote,
  HelpCircle,
} from 'lucide-react';
import {
  ARCHETYPES,
  BUILDABLE_TYPES,
  BUILDING_DEFS,
  BUNKER_TIER_COSTS,
  CONSTITUTIONAL_REFORM_DEFS,
  CONVOY_REPAIR_COST,
  POLICY_DEFS,
  POLICY_LIST,
  RALLY_BOOST_COST_GOODWILL,
  REFERENDUM_LOBBY_COST,
  UNIT_DEFS,
  UPGRADE_DEFS,
  WEATHER_INFO,
} from '../game/config';
import { getBroadcastSurgeCost } from '../game/simulation';
import type { TrophyDef } from '../game/achievements';
import type { MusicMood } from '../game/audio';
import type { BuildingType, CommandPayload, HeatmapLens, MatchSnapshot, ProvinceId } from '../game/types';
import type { CameraMode, SelectionSummary } from './GameViewport';
import { FlagBadge } from './FlagBadge';
import { Minimap } from './Minimap';
import { TownHallDebateModal } from './TownHallDebateModal';

export interface ProjectedSpottedLabel {
  id: string;
  label: string;
  factionColor: string;
  sx: number;
  sy: number;
  visible: boolean;
}

export interface ProjectedProvinceLabel {
  id: ProvinceId;
  name: string;
  capital: string;
  bonusLabel: string;
  seatsValue: number;
  ownerColor: string | null;
  ownerName: string | null;
  loyalty: number;
  sentiment: number;
  turnout: number;
  moodLabel: string;
  contested: boolean;
  stormEffect: 'none' | 'blizzard' | 'flash_flood';
  sheltered: boolean;
  garrisonSupplies: number;
  supplyStatus: 'full' | 'low' | 'cut';
  sx: number;
  sy: number;
  visible: boolean;
}

interface MatchHudProps {
  snapshot: MatchSnapshot;
  selfFactionId: string;
  selection: SelectionSummary;
  buildMode: BuildingType | null;
  speechTargetMode: 's1' | 's2' | null;
  heatmapLens: HeatmapLens;
  cameraMode: CameraMode;
  paused: boolean;
  simSpeed: 1 | 1.5 | 2;
  isMultiplayer: boolean;
  musicMuted: boolean;
  musicMood: MusicMood;
  dockCollapsed: boolean;
  muted: boolean;
  trophyToast: TrophyDef | null;
  cameraRect: { x: number; z: number; spanX: number; spanZ: number };
  provinceLabels: ProjectedProvinceLabel[];
  spottedLabels?: ProjectedSpottedLabel[];
  onToggleDock: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onCycleCameraMode: () => void;
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onLeave: () => void;
  onSetBuildMode: (t: BuildingType | null) => void;
  onSetHeatmapLens: (lens: HeatmapLens) => void;
  onOpenPolicyTree: () => void;
  onOpenDiplomacy: () => void;
  onOpenGuide: () => void;
  onTriggerSpeech: (slot: 's1' | 's2') => void;
  onCommand: (cmd: CommandPayload) => void;
  onJumpCamera: (x: number, z: number) => void;
  cmdError?: string | null;
}

export const MatchHud: React.FC<MatchHudProps> = ({
  snapshot,
  selfFactionId,
  selection,
  buildMode,
  speechTargetMode,
  heatmapLens,
  cameraMode,
  paused,
  simSpeed,
  isMultiplayer,
  musicMuted,
  musicMood,
  dockCollapsed,
  muted,
  trophyToast,
  cameraRect,
  provinceLabels,
  spottedLabels = [],
  onToggleDock,
  onToggleMute,
  onToggleMusic,
  onCycleCameraMode,
  onTogglePause,
  onCycleSpeed,
  onLeave,
  onSetBuildMode,
  onSetHeatmapLens,
  onOpenPolicyTree,
  onOpenDiplomacy,
  onOpenGuide,
  onTriggerSpeech,
  onCommand,
  onJumpCamera,
  cmdError,
}) => {
  const [newsOpen, setNewsOpen] = useState(false);

  const self = snapshot.factions.find((f) => f.id === selfFactionId);
  if (!self) return null;

  const arch = ARCHETYPES[self.archetypeId];
  const selectedBuilding = selection.buildingId
    ? snapshot.buildings.find((b) => b.id === selection.buildingId) ?? null
    : null;
  const selectedBldgDef = selectedBuilding ? BUILDING_DEFS[selectedBuilding.type] : null;
  const wInfo = WEATHER_INFO[snapshot.weather];

  const majorityOwner = snapshot.majorityFactionId
    ? snapshot.factions.find((f) => f.id === snapshot.majorityFactionId)
    : null;
  const incomingProposals = snapshot.proposals.filter((p) => p.toFactionId === selfFactionId).length;
  const tickerItems = snapshot.headlines.slice(0, 6);

  const formatRes = (n: number) => Math.floor(n).toLocaleString();
  const canBoost = self.rallyBoostCooldown <= 0 && self.resources.goodwill >= RALLY_BOOST_COST_GOODWILL;

  const hasCompletedTvStudio = snapshot.buildings.some(
    (b) => b.factionId === selfFactionId && b.type === 'tv_studio' && b.progress >= 1
  );
  const broadcastCost = getBroadcastSurgeCost(self);
  const canBroadcastSurge =
    hasCompletedTvStudio &&
    self.broadcastSurgeCooldown <= 0 &&
    self.resources.goodwill >= broadcastCost &&
    self.provincesHeld > 0;

  const dayPhase = snapshot.dayTimePhase ?? 0.35;
  const dayLabel =
    dayPhase < 0.2 || dayPhase >= 0.85
      ? 'Night'
      : dayPhase < 0.34
      ? 'Dawn'
      : dayPhase < 0.7
      ? 'Day'
      : 'Dusk';

  const forecast = snapshot.weatherForecast;
  const forecastNames = forecast
    ? forecast.targetProvinceIds
        .map((id) => snapshot.provinces.find((p) => p.id === id)?.name ?? id)
        .join(', ')
    : '';

  const myConvoys = snapshot.convoys.filter((c) => c.factionId === selfFactionId);
  const brokenConvoys = myConvoys.filter((c) => c.brokenDown);
  const interceptedConvoys = myConvoys.filter((c) => c.intercepted && !c.brokenDown);
  const canAffordRepair =
    self.resources.funds >= CONVOY_REPAIR_COST.funds &&
    self.resources.materials >= CONVOY_REPAIR_COST.materials;

  const selectedUnitStats = (() => {
    if (selection.unitIds.length === 0) {
      return { cover: 0, high: 0, suppressed: 0, trenchArc: 0, volleyReady: false };
    }
    const idSet = new Set(selection.unitIds);
    let cover = 0;
    let high = 0;
    let suppressed = 0;
    let trenchArc = 0;
    let volleyReady = false;
    for (const u of snapshot.units) {
      if (!idSet.has(u.id)) continue;
      if (u.inCover) cover++;
      if (u.highGround) high++;
      if (u.suppression >= 40) suppressed++;
      if (u.inTrenchNetwork) trenchArc++;
      if (u.trenchVolleyCount >= 2) volleyReady = true;
    }
    return { cover, high, suppressed, trenchArc, volleyReady };
  })();

  const activeRef = snapshot.activeReferendum;
  const refSponsor = activeRef
    ? snapshot.factions.find((f) => f.id === activeRef.sponsorFactionId)
    : null;
  const refYesCount = activeRef
    ? Object.values(activeRef.votes).filter((v) => v === 'yes').length
    : 0;
  const canAffordLobby =
    self.resources.funds >= REFERENDUM_LOBBY_COST.funds &&
    self.resources.goodwill >= REFERENDUM_LOBBY_COST.goodwill;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Unboxed Enemy Recon Intel Tags over bright map */}
      {spottedLabels.map((sl) =>
        sl.visible ? (
          <div
            key={sl.id}
            style={{
              transform: `translate(${Math.round(sl.sx)}px, ${Math.round(sl.sy)}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-none absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#f5f2eb] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
          >
            <span
              className="h-2 w-2 rounded-xs shrink-0 ring-1 ring-[#f5f2eb]/70"
              style={{ backgroundColor: sl.factionColor }}
            />
            <span>{sl.label}</span>
          </div>
        ) : null
      )}

      {/* Projected 3D Province Hub Labels */}
      {provinceLabels.map((lbl) =>
        lbl.visible ? (
          <div
            key={lbl.id}
            style={{
              transform: `translate(${Math.round(lbl.sx)}px, ${Math.round(lbl.sy)}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-auto absolute left-0 top-0 rounded bg-[#111820]/86 px-2 py-1 text-left border border-[#f5f2eb]/16 shadow"
          >
            <button
              onClick={() => {
                const p = snapshot.provinces.find((pr) => pr.id === lbl.id);
                if (p) onJumpCamera(p.x, p.z);
              }}
              className="flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: lbl.ownerColor ?? '#9aa6b2' }}
              />
              <span className="text-[11px] font-semibold text-[#f5f2eb]">{lbl.name}</span>
              <span className="font-mono-num text-[10px] text-[#f4c84d]">{lbl.seatsValue}s</span>
            </button>

            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#f5f2eb]/15">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.round(
                    heatmapLens === 'turnout'
                      ? lbl.turnout
                      : heatmapLens === 'sentiment'
                      ? lbl.sentiment
                      : heatmapLens === 'logistics'
                      ? lbl.garrisonSupplies
                      : lbl.loyalty
                  )}%`,
                  backgroundColor:
                    heatmapLens === 'logistics'
                      ? lbl.supplyStatus === 'cut'
                        ? '#e84c3d'
                        : lbl.supplyStatus === 'low'
                        ? '#f4c84d'
                        : '#40d17e'
                      : lbl.contested
                      ? '#f4c84d'
                      : lbl.ownerColor ?? '#9aa6b2',
                }}
              />
            </div>

            {heatmapLens !== 'off' ? (
              <div className="mt-1 flex items-center justify-between gap-2 text-[9px] whitespace-nowrap">
                <span className="text-[#f5f2eb]/80 font-mono-num">
                  {heatmapLens === 'turnout'
                    ? `Turnout ${Math.round(lbl.turnout)}%`
                    : heatmapLens === 'logistics'
                    ? `Supply ${Math.round(lbl.garrisonSupplies)}% · ${
                        lbl.supplyStatus === 'cut'
                          ? 'Cut'
                          : lbl.supplyStatus === 'low'
                          ? 'Low'
                          : 'Full'
                      }`
                    : `${lbl.moodLabel} ${Math.round(lbl.sentiment)}%`}
                </span>
                {canBoost && heatmapLens !== 'logistics' && (
                  <button
                    onClick={() =>
                      onCommand({ kind: 'rally_boost', factionId: selfFactionId, provinceId: lbl.id })
                    }
                    className="rounded bg-[#d14b34]/85 px-1 py-0.5 text-[9px] font-semibold text-[#f5f2eb] hover:bg-[#d14b34] cursor-pointer"
                    title={`Spend ${RALLY_BOOST_COST_GOODWILL} Goodwill to surge sentiment`}
                  >
                    Surge
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] font-medium">
                {lbl.contested && <span className="text-[#f4c84d]">Contested</span>}
                {lbl.supplyStatus === 'cut' && (
                  <span className="text-[#ff7366]">Supply Cut</span>
                )}
                {lbl.supplyStatus === 'low' && (
                  <span className="text-[#f4c84d]">Low Supply</span>
                )}
                {lbl.stormEffect !== 'none' && (
                  <span className="inline-flex items-center gap-0.5 text-[#a8d8ff]">
                    {lbl.stormEffect === 'blizzard' ? (
                      <Snowflake className="h-2.5 w-2.5" />
                    ) : (
                      <Waves className="h-2.5 w-2.5" />
                    )}
                    {lbl.stormEffect === 'blizzard' ? 'Blizzard' : 'Flood'}
                  </span>
                )}
                {lbl.sheltered && (
                  <span className="inline-flex items-center gap-0.5 text-[#7ce0a8]">
                    <ShieldCheck className="h-2.5 w-2.5" />
                    Sheltered
                  </span>
                )}
                {activeRef && (() => {
                  const vote = activeRef.votes[lbl.id] ?? 'undecided';
                  const isSponsor = activeRef.sponsorFactionId === selfFactionId;
                  const desired: 'yes' | 'no' = isSponsor ? 'yes' : 'no';
                  const isSponsorOwned = lbl.ownerName && refSponsor && lbl.ownerName === refSponsor.name;
                  const canClick =
                    !(isSponsorOwned && desired === 'no') && vote !== desired && canAffordLobby;
                  return (
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={
                          vote === 'yes'
                            ? 'text-[#7ce0a8]'
                            : vote === 'no'
                            ? 'text-[#ff8773]'
                            : 'text-[#f4c84d]'
                        }
                      >
                        {vote === 'undecided' ? 'Vote?' : vote.toUpperCase()}
                      </span>
                      {canClick && (
                        <button
                          onClick={() =>
                            onCommand({
                              kind: 'referendum_lobby',
                              factionId: selfFactionId,
                              provinceId: lbl.id,
                              stance: desired,
                            })
                          }
                          className="rounded bg-[#f4c84d]/90 px-1 py-0.5 text-[8px] font-bold text-[#111820] hover:bg-[#f4c84d] cursor-pointer"
                          title={`Lobby (${REFERENDUM_LOBBY_COST.funds}F · ${REFERENDUM_LOBBY_COST.goodwill}GW)`}
                        >
                          {desired === 'yes' ? 'Lobby YES' : 'NO'}
                        </button>
                      )}
                    </span>
                  );
                })()}
              </div>
            )}
          </div>
        ) : null
      )}

      {/* Slim Top Resource, Weather & Strategic Overlay Bar */}
      <div className="pointer-events-auto flex items-center justify-between gap-3 border-b border-[#f5f2eb]/12 bg-[#111820]/92 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-4 overflow-x-auto whitespace-nowrap">
          <div className="flex items-center gap-2 pr-3 border-r border-[#f5f2eb]/12">
            <FlagBadge design={self.flagDesign} fallbackColor={self.colorHex} width={26} height={16} />
            <span className="font-display text-sm font-bold text-[#f5f2eb]">{self.name}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#f5f2eb]/55">Funds</span>
            <span className="font-mono-num font-semibold text-[#f4c84d]">{formatRes(self.resources.funds)}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#f5f2eb]/55">Mat</span>
            <span className="font-mono-num font-semibold text-[#d3c2a3]">{formatRes(self.resources.materials)}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#f5f2eb]/55">GW</span>
            <span className="font-mono-num font-semibold text-[#7ce0a8]">{formatRes(self.resources.goodwill)}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#f5f2eb]/55">Supply</span>
            <span className="font-mono-num font-semibold text-[#f5f2eb]">
              {self.supplyUsed}/{self.supplyMax}
            </span>
          </div>
          <div
            className="hidden lg:flex items-center gap-1.5 pl-3 border-l border-[#f5f2eb]/12"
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
            <span style={{ color: wInfo.colorHex }} className="font-medium">
              {wInfo.label}
            </span>
            <span className="font-mono-num text-[10px] text-[#f5f2eb]/55">
              {Math.ceil(snapshot.weatherRemainingSec)}s
            </span>
          </div>
          <div className="hidden xl:flex items-center gap-1 pl-3 border-l border-[#f5f2eb]/12 text-[#f5f2eb]/75">
            {dayLabel === 'Dawn' ? (
              <Sunrise className="h-3.5 w-3.5 text-[#ffb57d]" />
            ) : dayLabel === 'Dusk' ? (
              <Sunset className="h-3.5 w-3.5 text-[#e88c68]" />
            ) : dayLabel === 'Night' ? (
              <Moon className="h-3.5 w-3.5 text-[#8cb8f0]" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-[#f4c84d]" />
            )}
            <span className="text-[11px]">{dayLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onSetHeatmapLens(heatmapLens === 'off' ? 'sentiment' : 'off')}
            className={`flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
              heatmapLens !== 'off'
                ? 'border-[#f4c84d] bg-[#f4c84d]/20 text-[#f4c84d]'
                : 'border-[#f5f2eb]/18 bg-[#f5f2eb]/6 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/12'
            }`}
            title="Toggle 3D Voter Sentiment Heatmap (M)"
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Heatmap (M)</span>
          </button>

          <button
            onClick={onOpenDiplomacy}
            className={`flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
              incomingProposals > 0
                ? 'border-[#f4c84d] bg-[#f4c84d]/20 text-[#f4c84d]'
                : 'border-[#f5f2eb]/18 bg-[#f5f2eb]/6 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/12'
            }`}
            title="Open Coalition & Treaty Diplomacy (C)"
          >
            <Handshake className="h-3.5 w-3.5" />
            <span>
              Diplomacy (C){incomingProposals > 0 ? ` · ${incomingProposals}` : ''}
            </span>
          </button>

          <button
            onClick={onOpenPolicyTree}
            className={`flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
              self.reformInProgress
                ? 'border-[#f4c84d] bg-[#f4c84d]/20 text-[#f4c84d]'
                : self.policyInProgress
                ? 'border-[#6cb8ff] bg-[#6cb8ff]/20 text-[#6cb8ff]'
                : 'border-[#f5f2eb]/18 bg-[#f5f2eb]/6 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/12'
            }`}
            title={
              self.constitutionalReform
                ? `Active Charter: ${CONSTITUTIONAL_REFORM_DEFS[self.constitutionalReform].label}`
                : 'Open Policy Tree & Constitutional Reforms (T)'
            }
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span>
              Policies {self.policies.length}/{POLICY_LIST.length}
              {self.reformInProgress
                ? ` · Reform ${Math.ceil(self.reformRemainingSec)}s`
                : self.policyInProgress
                ? ` (${Math.ceil(self.policyRemainingSec)}s)`
                : ''}
            </span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 pl-2 border-l border-[#f5f2eb]/12">
            <span className="font-mono-num font-bold text-[#f5f2eb]">
              {self.provincesHeld}/{snapshot.victoryTarget}
            </span>
            <span className="text-[#f5f2eb]/40">·</span>
            <span className="font-mono-num text-[#f4c84d]">{self.seats}s</span>
          </div>

          <button
            onClick={onCycleCameraMode}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
              cameraMode !== 'free'
                ? 'border-[#7ce0a8] bg-[#7ce0a8]/18 text-[#7ce0a8]'
                : 'border-[#f5f2eb]/18 bg-[#f5f2eb]/6 text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/12'
            }`}
            title="Cycle Camera Mode: Free / Follow Leader / Auto-Director (V)"
          >
            <Video className="h-3.5 w-3.5" />
            <span className="capitalize">
              {cameraMode === 'free' ? 'Cam (V)' : cameraMode === 'follow' ? 'Follow' : 'Director'}
            </span>
          </button>

          {!isMultiplayer && (
            <>
              <button
                onClick={onTogglePause}
                className={`rounded border p-1.5 cursor-pointer ${
                  paused
                    ? 'border-[#f4c84d] bg-[#f4c84d]/20 text-[#f4c84d]'
                    : 'border-[#f5f2eb]/18 bg-[#f5f2eb]/6 text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/12'
                }`}
                title={paused ? 'Resume (P)' : 'Pause (P)'}
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={onCycleSpeed}
                className="font-mono-num rounded border border-[#f5f2eb]/18 bg-[#f5f2eb]/6 px-2 py-1 text-[11px] font-semibold text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/12 cursor-pointer"
                title="Cycle simulation speed"
              >
                {simSpeed}×
              </button>
            </>
          )}

          <button
            onClick={onToggleMusic}
            className={`hidden sm:flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
              musicMuted
                ? 'border-[#f5f2eb]/12 bg-[#f5f2eb]/4 text-[#f5f2eb]/45'
                : 'border-[#f5f2eb]/18 bg-[#f5f2eb]/6 text-[#f4c84d] hover:bg-[#f5f2eb]/12'
            }`}
            title="Toggle Nepali folk soundtrack (auto-scales with clash intensity)"
          >
            <Music2 className="h-3.5 w-3.5" />
            <span className="capitalize">{musicMuted ? 'Off' : musicMood}</span>
          </button>

          <button
            onClick={onOpenGuide}
            className="rounded p-1.5 text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/10 hover:text-[#f5f2eb] cursor-pointer"
            title="Field Manual & Multiplayer Guide (G)"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleMute}
            className="rounded p-1.5 text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/10 hover:text-[#f5f2eb] cursor-pointer"
            title={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onLeave}
            className="flex items-center gap-1 rounded px-2 py-1 text-xs text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/10 hover:text-[#f5f2eb] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Sleek Breaking News Ticker Strip (click to expand full headline feed) */}
      {tickerItems.length > 0 && (
        <div className="pointer-events-auto relative flex h-7 items-center border-b border-[#f5f2eb]/10 bg-[#111820]/90 text-[11px]">
          <button
            onClick={() => setNewsOpen((v) => !v)}
            className="flex h-full shrink-0 items-center gap-1.5 border-r border-[#f5f2eb]/12 bg-[#d14b34]/85 px-2.5 font-semibold text-[#f5f2eb] hover:bg-[#d14b34] cursor-pointer whitespace-nowrap"
            title="Toggle recent headlines log"
          >
            <Newspaper className="h-3 w-3" />
            <span>NEWS</span>
          </button>
          <div
            className="relative flex-1 overflow-hidden cursor-pointer"
            onClick={() => setNewsOpen((v) => !v)}
            title="Hover to pause · Click for headline log"
          >
            <div className="animate-ticker flex items-center gap-10 whitespace-nowrap py-1">
              {[...tickerItems, ...tickerItems].map((h, i) => (
                <span key={`${h.id}_${i}`} className="inline-flex items-center gap-2 text-[#f5f2eb]/88">
                  <span
                    className="h-1.5 w-1.5 rounded-xs shrink-0"
                    style={{ backgroundColor: h.colorHex }}
                  />
                  <span className="font-mono-num text-[9px] font-bold tracking-wide text-[#f4c84d]">
                    {h.category}
                  </span>
                  <span>{h.text}</span>
                </span>
              ))}
            </div>
          </div>
          {newsOpen && (
            <div className="absolute left-0 top-7 z-20 w-full max-w-xl max-h-60 overflow-y-auto rounded-br-lg border border-t-0 border-[#f5f2eb]/18 bg-[#111820]/96 p-2.5 shadow-2xl">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold text-[#f5f2eb]/65">
                <span>Recent Dispatch Log</span>
                <button
                  onClick={() => setNewsOpen(false)}
                  className="text-[#f4c84d] hover:underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {snapshot.headlines.map((h) => (
                  <div key={h.id} className="flex items-start gap-2 border-b border-[#f5f2eb]/6 pb-1 text-[11px]">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-xs"
                      style={{ backgroundColor: h.colorHex }}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="mr-1.5 font-mono-num text-[9px] font-bold text-[#f4c84d]">
                        {h.category}
                      </span>
                      <span className="text-[#f5f2eb]/88">{h.text}</span>
                    </div>
                    <span className="font-mono-num text-[9px] text-[#f5f2eb]/45 shrink-0">
                      {Math.floor(h.atSec)}s
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Heatmap Lens Switcher & Legend (Bottom-Right when Heatmap active) */}
      {heatmapLens !== 'off' && (
        <div className="pointer-events-auto absolute bottom-4 right-4 w-64 rounded-lg border border-[#f5f2eb]/20 bg-[#111820]/92 p-3 shadow-xl">
          <div className="text-[11px] font-semibold text-[#f5f2eb] mb-1.5">3D Overlay Lens</div>
          <div className="grid grid-cols-4 gap-1 text-[10px]">
            {(['sentiment', 'turnout', 'weather', 'logistics'] as const).map((lens) => (
              <button
                key={lens}
                onClick={() => onSetHeatmapLens(lens)}
                className={`rounded py-1 font-medium capitalize cursor-pointer ${
                  heatmapLens === lens
                    ? 'bg-[#f4c84d] text-[#111820]'
                    : 'bg-[#f5f2eb]/8 text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/16'
                }`}
              >
                {lens === 'logistics' ? 'Supply' : lens}
              </button>
            ))}
          </div>
          <div className="mt-2.5 text-[10px] text-[#f5f2eb]/75 space-y-1">
            {heatmapLens === 'sentiment' && (
              <>
                <div className="h-2 w-full rounded bg-gradient-to-r from-[#e84c3d] via-[#f4c84d] to-[#40d17e]" />
                <div className="flex justify-between">
                  <span>Hostile</span>
                  <span>Swing</span>
                  <span>Loyal</span>
                </div>
              </>
            )}
            {heatmapLens === 'turnout' && (
              <>
                <div className="h-2 w-full rounded bg-gradient-to-r from-[#444abe] to-[#f4c84d]" />
                <div className="flex justify-between">
                  <span>Low Turnout</span>
                  <span>Peak Surge</span>
                </div>
              </>
            )}
            {heatmapLens === 'weather' && (
              <div>
                <span className="font-semibold" style={{ color: wInfo.colorHex }}>
                  {wInfo.label}:
                </span>{' '}
                {wInfo.effect}
              </div>
            )}
            {heatmapLens === 'logistics' && (
              <div className="space-y-1">
                <div className="h-2 w-full rounded bg-gradient-to-r from-[#e84c3d] via-[#f4c84d] to-[#40d17e]" />
                <div className="flex justify-between">
                  <span>Cut Off</span>
                  <span>Low</span>
                  <span>Stocked</span>
                </div>
                <div className="text-[9px] text-[#f5f2eb]/65 leading-snug">
                  Shows Watchpost intel rings, Foxhole cover rings, and live convoy route lines (orange = intercepted).
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stacked Top-Right Alert Column: Investigative Scandal + Election Flash Decision */}
      {(self.activeScandal || self.activeDilemma) && (
        <div className="pointer-events-auto absolute right-4 top-20 z-10 flex w-72 flex-col gap-2">
          {self.activeScandal && (
            <div className="rounded-lg border border-[#e84c3d]/70 bg-[#111820]/96 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#e84c3d]">
                <span>
                  {self.activeScandal.severity === 'major' ? 'Major Scandal' : 'Investigative Scandal'}
                </span>
                <span className="font-mono-num">
                  {Math.max(0, Math.ceil(self.activeScandal.expiresAtSec - snapshot.elapsedSec))}s
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#f5f2eb]">{self.activeScandal.title}</div>
              <p className="mt-1 text-[11px] leading-snug text-[#f5f2eb]/78">
                {self.activeScandal.summary}
              </p>
              <div className="mt-2.5 flex flex-col gap-1.5">
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'scandal',
                      factionId: selfFactionId,
                      scandalId: self.activeScandal!.id,
                      choice: 'funds',
                    })
                  }
                  disabled={self.resources.funds < self.activeScandal.costFunds}
                  className="rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/8 px-2.5 py-1.5 text-left hover:bg-[#f4c84d]/20 disabled:opacity-40 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">Emergency PR Audit</div>
                  <div className="font-mono-num text-[10px] text-[#f4c84d]">
                    -{self.activeScandal.costFunds} Funds · +6 Sentiment
                  </div>
                </button>
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'scandal',
                      factionId: selfFactionId,
                      scandalId: self.activeScandal!.id,
                      choice: 'apology',
                    })
                  }
                  disabled={self.resources.goodwill < self.activeScandal.costGoodwill}
                  className="rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/8 px-2.5 py-1.5 text-left hover:bg-[#7ce0a8]/20 disabled:opacity-40 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">Town-Hall Apology</div>
                  <div className="font-mono-num text-[10px] text-[#7ce0a8]">
                    -{self.activeScandal.costGoodwill} GW · Minor fallout
                  </div>
                </button>
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'scandal',
                      factionId: selfFactionId,
                      scandalId: self.activeScandal!.id,
                      choice: 'deflect',
                    })
                  }
                  className="rounded border border-[#e84c3d]/35 bg-[#e84c3d]/10 px-2.5 py-1 text-left hover:bg-[#e84c3d]/22 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">Deflect (Free)</div>
                  <div className="text-[10px] text-[#e84c3d]">Heavy sentiment &amp; loyalty drop</div>
                </button>
              </div>
            </div>
          )}

          {self.activeDilemma && (
            <div className="rounded-lg border border-[#f4c84d]/55 bg-[#111820]/94 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#f4c84d]">
                <span>Election Flash Decision</span>
                <span className="font-mono-num">
                  {Math.max(0, Math.ceil(self.activeDilemma.expiresAtSec - snapshot.elapsedSec))}s
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#f5f2eb]">{self.activeDilemma.title}</div>
              <p className="mt-1 text-[11px] leading-snug text-[#f5f2eb]/78">{self.activeDilemma.prompt}</p>
              <div className="mt-2.5 flex flex-col gap-1.5">
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'dilemma',
                      factionId: selfFactionId,
                      dilemmaId: self.activeDilemma!.id,
                      choice: 'a',
                    })
                  }
                  className="rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/8 px-2.5 py-1.5 text-left hover:bg-[#d14b34]/28 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">{self.activeDilemma.choiceA.label}</div>
                  <div className="text-[10px] text-[#f4c84d]">{self.activeDilemma.choiceA.effectText}</div>
                </button>
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'dilemma',
                      factionId: selfFactionId,
                      dilemmaId: self.activeDilemma!.id,
                      choice: 'b',
                    })
                  }
                  className="rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/8 px-2.5 py-1.5 text-left hover:bg-[#2a9d7f]/28 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">{self.activeDilemma.choiceB.label}</div>
                  <div className="text-[10px] text-[#7ce0a8]">{self.activeDilemma.choiceB.effectText}</div>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Trophy Unlock Banner */}
      {trophyToast && (
        <div className="pointer-events-auto mx-auto mt-2 flex w-fit items-center gap-2.5 rounded-lg border border-[#f4c84d]/70 bg-[#111820]/96 px-4 py-2 shadow-2xl">
          <Trophy className="h-4 w-4 text-[#f4c84d] shrink-0" />
          <div className="text-left">
            <div className="text-[9px] font-semibold uppercase tracking-wide text-[#f4c84d]">
              Trophy Unlocked
            </div>
            <div className="text-xs font-bold text-[#f5f2eb]">{trophyToast.title}</div>
          </div>
        </div>
      )}

      {/* Paused Tactical Indicator */}
      {paused && !isMultiplayer && (
        <div className="mx-auto mt-2 w-fit rounded border border-[#f4c84d]/60 bg-[#111820]/92 px-4 py-1 text-xs font-semibold text-[#f4c84d]">
          Paused · Press P to resume
        </div>
      )}

      {/* Incoming Severe Storm Forecast Warning */}
      {forecast && (
        <div className="mx-auto mt-2 flex w-fit items-center gap-2 rounded border border-[#a8d8ff]/65 bg-[#111820]/94 px-3.5 py-1 text-xs text-[#cce8ff] shadow-lg">
          {forecast.type === 'blizzard' ? (
            <Snowflake className="h-3.5 w-3.5 text-[#a8d8ff] shrink-0" />
          ) : (
            <Waves className="h-3.5 w-3.5 text-[#4ea8de] shrink-0" />
          )}
          <span className="font-semibold">
            {forecast.type === 'blizzard' ? 'Blizzard Front' : 'Flash Flood Front'}
          </span>
          <span className="font-mono-num text-[#f4c84d]">ETA {Math.ceil(forecast.etaSec)}s</span>
          <span className="hidden sm:inline text-[#f5f2eb]/70">· {forecastNames} · Build Storm Shelters</span>
        </div>
      )}

      {/* Active Constitutional Referendum Voting Banner */}
      {activeRef && (
        <div className="pointer-events-auto mx-auto mt-2 flex w-fit items-center gap-2.5 rounded border border-[#f4c84d]/70 bg-[#111820]/94 px-3.5 py-1 text-xs text-[#f5f2eb] shadow-lg">
          <Vote className="h-3.5 w-3.5 text-[#f4c84d] shrink-0" />
          <span className="font-semibold">
            {CONSTITUTIONAL_REFORM_DEFS[activeRef.reformId].label}
          </span>
          <span className="font-mono-num text-[#7ce0a8]">
            {refYesCount}/{activeRef.threshold} YES
          </span>
          <span className="font-mono-num text-[#f4c84d]">
            {Math.ceil(activeRef.remainingSec)}s
          </span>
          <button
            onClick={onOpenPolicyTree}
            className="rounded bg-[#f4c84d]/20 px-2 py-0.5 text-[10px] font-semibold text-[#f4c84d] hover:bg-[#f4c84d]/32 cursor-pointer"
          >
            Lobby Votes
          </button>
        </div>
      )}

      {/* Mandate Countdown Banner */}
      {majorityOwner && (
        <div className="mx-auto mt-2 w-fit rounded border border-[#f4c84d]/50 bg-[#111820]/90 px-4 py-1 text-xs font-semibold text-[#f4c84d]">
          {majorityOwner.name} holds majority · Securing win in{' '}
          <span className="font-mono-num">
            {Math.max(0, Math.ceil(snapshot.majorityHoldRequired - snapshot.majorityHoldSec))}s
          </span>
        </div>
      )}

      {/* Build / Speech Targeting Prompt */}
      {(buildMode || speechTargetMode) && (
        <div className="mx-auto mt-2 w-fit rounded border border-[#f4c84d] bg-[#111820]/92 px-3.5 py-1 text-xs text-[#f4c84d]">
          {buildMode
            ? `Click ground to place ${BUILDING_DEFS[buildMode].label} · Right-click or Esc to cancel`
            : `Click target area on map to broadcast speech · Esc to cancel`}
        </div>
      )}

      {/* Bottom-Left Logistics Convoy Strip + Interactive Minimap */}
      <div className="pointer-events-auto absolute bottom-4 left-4 hidden sm:flex flex-col gap-2">
        {myConvoys.length > 0 && (
          <div className="rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/90 px-2.5 py-2 text-[11px] shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 font-semibold text-[#f5f2eb]">
                <Truck className="h-3.5 w-3.5 text-[#f4c84d]" />
                <span>Convoys ({myConvoys.length})</span>
              </span>
              <div className="flex items-center gap-2">
                {interceptedConvoys.length > 0 && (
                  <button
                    onClick={() =>
                      onJumpCamera(interceptedConvoys[0].x, interceptedConvoys[0].z)
                    }
                    className="font-semibold text-[#ff9f43] hover:underline cursor-pointer"
                    title="Jump to intercepted supply convoy"
                  >
                    {interceptedConvoys.length} Intercepted
                  </button>
                )}
                {brokenConvoys.length > 0 && (
                  <span className="font-semibold text-[#ff7366]">
                    {brokenConvoys.length} Stranded
                  </span>
                )}
              </div>
            </div>
            {myConvoys.length > 0 && (
              <div className="mt-1.5 space-y-1 border-t border-[#f5f2eb]/10 pt-1.5">
                {myConvoys.slice(0, 3).map((cv) => {
                  const idleEscorts = snapshot.units.filter(
                    (u) =>
                      u.factionId === selfFactionId &&
                      u.type !== 'volunteer' &&
                      !u.escortConvoyId &&
                      (u.state === 'idle' || u.state === 'moving')
                  );
                  const nearestIdle = idleEscorts.sort(
                    (a, b) => Math.hypot(a.x - cv.x, a.z - cv.z) - Math.hypot(b.x - cv.x, b.z - cv.z)
                  )[0];
                  return (
                    <div key={cv.id} className="flex items-center justify-between gap-2 text-[10px]">
                      <button
                        onClick={() => onJumpCamera(cv.x, cv.z)}
                        className="truncate text-[#f5f2eb]/80 hover:underline cursor-pointer"
                      >
                        {cv.targetProvinceId.slice(0, 6)} ·{' '}
                        <span className="font-mono-num text-[#7ce0a8]">
                          Escort x{cv.escortCount}
                        </span>
                        {cv.intercepted && !cv.brokenDown && (
                          <span className="ml-1 text-[#ff9f43]">Intercepted</span>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          if (!nearestIdle) return;
                          onCommand({
                            kind: 'order',
                            factionId: selfFactionId,
                            unitIds: [nearestIdle.id],
                            action: 'escort',
                            x: cv.x,
                            z: cv.z,
                            targetId: cv.id,
                          });
                        }}
                        disabled={!nearestIdle}
                        className="rounded bg-[#7ce0a8]/18 px-1.5 py-0.5 text-[9px] font-semibold text-[#7ce0a8] hover:bg-[#7ce0a8]/30 disabled:opacity-35 cursor-pointer"
                        title="Dispatch nearest idle squad to escort this supply truck"
                      >
                        Escort
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            {brokenConvoys.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {brokenConvoys.map((cv) => (
                  <div key={cv.id} className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => onJumpCamera(cv.x, cv.z)}
                      className="truncate text-[10px] text-[#ff9c86] hover:underline cursor-pointer"
                    >
                      Blizzard breakdown · {Math.ceil(cv.breakdownRemainingSec)}s
                    </button>
                    <button
                      onClick={() =>
                        onCommand({ kind: 'convoy_repair', factionId: selfFactionId, convoyId: cv.id })
                      }
                      disabled={!canAffordRepair}
                      className="inline-flex items-center gap-1 rounded bg-[#7ce0a8]/22 px-1.5 py-0.5 text-[10px] font-semibold text-[#7ce0a8] hover:bg-[#7ce0a8]/35 disabled:opacity-40 cursor-pointer"
                      title={`Field Repair: ${CONVOY_REPAIR_COST.funds}F · ${CONVOY_REPAIR_COST.materials}M`}
                    >
                      <Wrench className="h-2.5 w-2.5" />
                      Repair
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <Minimap
          snapshot={snapshot}
          selfFactionId={selfFactionId}
          cameraRect={cameraRect}
          onJump={onJumpCamera}
        />
      </div>

      {/* Bottom-Center Collapsible Command Dock */}
      <div
        className={`pointer-events-auto absolute bottom-4 left-1/2 -translate-x-1/2 transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-26px)]' : 'translate-y-0'
        }`}
        style={{ width: 'min(960px, 95vw)' }}
      >
        <div className="flex flex-col items-center gap-1.5">
          {cmdError && (
            <div className="rounded border border-[#e84c3d]/70 bg-[#111820]/94 px-3 py-1 text-xs font-medium text-[#ff9388] shadow-lg">
              {cmdError}
            </div>
          )}
          <button
            onClick={onToggleDock}
            className="flex items-center gap-1.5 rounded-t-md border border-b-0 border-[#f5f2eb]/16 bg-[#111820]/92 px-3 py-1 text-[11px] font-medium text-[#f5f2eb]/80 hover:text-[#f5f2eb] cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>{dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
          </button>
        </div>

        <div className="rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/92 p-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[260px]">
              {selectedBuilding && selectedBldgDef && selectedBuilding.progress >= 1 ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#f5f2eb]/70">
                    <span className="flex items-center gap-2 font-semibold text-[#f5f2eb]">
                      <span>{selectedBldgDef.label}</span>
                      {(selectedBuilding.type === 'sandbag_ring' || selectedBuilding.type === 'watch_post') && (
                        <span className="font-mono-num rounded bg-[#f4c84d]/20 px-1.5 py-0.5 text-[10px] text-[#f4c84d]">
                          T{selectedBuilding.tier}
                        </span>
                      )}
                    </span>
                    {selectedBuilding.trainQueue.length > 0 && (
                      <span className="font-mono-num text-[#f4c84d]">
                        Training {selectedBuilding.trainQueue.length}/5 (
                        {Math.ceil(selectedBuilding.trainQueue[0].remainingSec)}s)
                      </span>
                    )}
                    {selectedBuilding.upgradeInProgress && (
                      <span className="font-mono-num text-[#7ce0a8]">
                        Researching {Math.ceil(selectedBuilding.upgradeRemainingSec)}s
                      </span>
                    )}
                    {selectedBuilding.tierUpgradeInProgress && (
                      <span className="font-mono-num text-[#f4c84d]">
                        Fortifying {Math.ceil(selectedBuilding.tierUpgradeRemainingSec)}s
                      </span>
                    )}
                  </div>
                  {selectedBuilding.tierUpgradeInProgress && selectedBuilding.tierUpgradeTotalSec > 0 && (
                    <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f5f2eb]/12">
                      <div
                        className="h-full bg-[#f4c84d] transition-all duration-150"
                        style={{
                          width: `${Math.round(
                            (1 -
                              selectedBuilding.tierUpgradeRemainingSec /
                                Math.max(1, selectedBuilding.tierUpgradeTotalSec)) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedBuilding.type === 'sandbag_ring' || selectedBuilding.type === 'watch_post') &&
                      selectedBuilding.tier < 3 &&
                      (() => {
                        const nextTier = (selectedBuilding.tier + 1) as 2 | 3;
                        const cost = BUNKER_TIER_COSTS[nextTier];
                        const canAffordTier =
                          !selectedBuilding.tierUpgradeInProgress &&
                          self.resources.funds >= cost.funds &&
                          self.resources.materials >= cost.materials &&
                          self.resources.goodwill >= cost.goodwill;
                        return (
                          <button
                            onClick={() =>
                              onCommand({
                                kind: 'fortify',
                                factionId: selfFactionId,
                                buildingId: selectedBuilding.id,
                              })
                            }
                            disabled={!canAffordTier}
                            className="rounded border border-[#f4c84d]/55 bg-[#f4c84d]/16 px-2.5 py-1.5 text-left text-xs hover:bg-[#f4c84d]/28 disabled:opacity-40 cursor-pointer"
                            title={
                              selectedBuilding.type === 'sandbag_ring'
                                ? 'Upgrade bunker cover, max HP, and linked trench defenses'
                                : 'Upgrade radar dish range, recon cone sweep, and durability'
                            }
                          >
                            <div className="font-semibold text-[#f4c84d] whitespace-nowrap">
                              Fortify to Tier {nextTier}
                            </div>
                            <div className="font-mono-num text-[10px] text-[#f5f2eb]/80">
                              {cost.funds}F {cost.materials}M
                              {cost.goodwill > 0 ? ` ${cost.goodwill}G` : ''}
                            </div>
                          </button>
                        );
                      })()}
                    {selectedBldgDef.trains.map((ut) => {
                      const u = UNIT_DEFS[ut];
                      const afford =
                        self.resources.funds >= u.cost.funds &&
                        self.resources.materials >= u.cost.materials &&
                        self.resources.goodwill >= u.cost.goodwill &&
                        self.supplyUsed + u.supply <= self.supplyMax;
                      return (
                        <button
                          key={ut}
                          onClick={() =>
                            onCommand({
                              kind: 'train',
                              factionId: selfFactionId,
                              buildingId: selectedBuilding.id,
                              unitType: ut,
                            })
                          }
                          disabled={!afford}
                          className="rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/8 px-2.5 py-1.5 text-left text-xs hover:bg-[#f5f2eb]/16 disabled:opacity-40 cursor-pointer"
                          title={u.role}
                        >
                          <div className="font-semibold text-[#f5f2eb] whitespace-nowrap">{u.label}</div>
                          <div className="font-mono-num text-[10px] text-[#f4c84d]">
                            {u.cost.funds}F {u.cost.materials > 0 ? `${u.cost.materials}M ` : ''}
                            {u.cost.goodwill}G
                          </div>
                        </button>
                      );
                    })}
                    {selectedBldgDef.upgrades.map((upId) => {
                      const up = UPGRADE_DEFS[upId];
                      const owned = self.upgrades.includes(upId);
                      if (owned) return null;
                      const afford =
                        !selectedBuilding.upgradeInProgress &&
                        self.resources.funds >= up.cost.funds &&
                        self.resources.materials >= up.cost.materials &&
                        self.resources.goodwill >= up.cost.goodwill;
                      return (
                        <button
                          key={upId}
                          onClick={() =>
                            onCommand({
                              kind: 'upgrade',
                              factionId: selfFactionId,
                              buildingId: selectedBuilding.id,
                              upgradeId: upId,
                            })
                          }
                          disabled={!afford}
                          className="rounded border border-[#7ce0a8]/35 bg-[#7ce0a8]/12 px-2.5 py-1.5 text-left text-xs hover:bg-[#7ce0a8]/22 disabled:opacity-40 cursor-pointer"
                          title={up.desc}
                        >
                          <div className="font-semibold text-[#7ce0a8] whitespace-nowrap">{up.label}</div>
                          <div className="font-mono-num text-[10px] text-[#f5f2eb]/75">
                            {up.cost.funds}F {up.cost.materials}M {up.cost.goodwill}G
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-[#f5f2eb]/65">
                    <span className="flex flex-wrap items-center gap-2">
                      <span>
                        {selection.unitIds.length > 0
                          ? `Selected ${selection.unitIds.length} unit${selection.unitIds.length > 1 ? 's' : ''}`
                          : 'Build Campaign Structures'}
                      </span>
                      {selectedUnitStats.cover > 0 && (
                        <span className="font-mono-num text-[10px] text-[#7ce0a8]">
                          {selectedUnitStats.cover} Cover
                        </span>
                      )}
                      {selectedUnitStats.high > 0 && (
                        <span className="font-mono-num text-[10px] text-[#6cb8ff]">
                          {selectedUnitStats.high} High Ground
                        </span>
                      )}
                      {selectedUnitStats.suppressed > 0 && (
                        <span className="font-mono-num text-[10px] text-[#ff9f43]">
                          {selectedUnitStats.suppressed} Suppressed
                        </span>
                      )}
                      {selectedUnitStats.trenchArc > 0 && (
                        <span className="font-mono-num text-[10px] text-[#f4c84d]">
                          {selectedUnitStats.trenchArc} Trench Arc
                          {selectedUnitStats.volleyReady ? ' · Volley Ready' : ''}
                        </span>
                      )}
                    </span>
                    <span className="hidden sm:inline">M Lens · C Diplomacy · T Policies · H Hide</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BUILDABLE_TYPES.map((bt) => {
                      const b = BUILDING_DEFS[bt];
                      const active = buildMode === bt;
                      const policyLocked = Boolean(b.requiresPolicy && !self.policies.includes(b.requiresPolicy));
                      const discountMult =
                        self.constitutionalReform === 'federal_restructuring' &&
                        (bt === 'storm_shelter' || bt === 'tv_studio')
                          ? 0.7
                          : 1;
                      const cFunds = Math.round(b.cost.funds * discountMult);
                      const cMat = Math.round(b.cost.materials * discountMult);
                      const cGw = Math.round(b.cost.goodwill * discountMult);
                      const afford =
                        !policyLocked &&
                        self.resources.funds >= cFunds &&
                        self.resources.materials >= cMat &&
                        self.resources.goodwill >= cGw;
                      const lockHint = policyLocked && b.requiresPolicy
                        ? `Requires policy: ${POLICY_DEFS[b.requiresPolicy].label}`
                        : b.shortDesc;
                      return (
                        <button
                          key={bt}
                          onClick={() => !policyLocked && onSetBuildMode(active ? null : bt)}
                          disabled={policyLocked || (!afford && !active)}
                          className={`rounded border px-2 py-1.5 text-left text-[11px] transition-colors disabled:opacity-40 cursor-pointer ${
                            active
                              ? 'border-[#f4c84d] bg-[#f4c84d]/20 text-[#f4c84d]'
                              : 'border-[#f5f2eb]/16 bg-[#f5f2eb]/6 text-[#f5f2eb] hover:bg-[#f5f2eb]/14'
                          }`}
                          title={lockHint}
                        >
                          <div className="flex items-center gap-1 font-semibold whitespace-nowrap">
                            {policyLocked && <Lock className="h-3 w-3 text-[#ff9c86] shrink-0" />}
                            <span>
                              {b.hotkey}. {b.label}
                            </span>
                          </div>
                          <div className="font-mono-num text-[10px] text-[#f5f2eb]/65">
                            {policyLocked ? 'Policy Locked' : `${cFunds}F ${cMat}M${cGw > 0 ? ` ${cGw}GW` : ''}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Zone: Broadcast Surge (when Studio built) + Signature Archetype Speeches */}
            <div className="flex items-center gap-2 border-t border-[#f5f2eb]/10 pt-2 md:border-l md:border-t-0 md:pl-3 md:pt-0">
              {hasCompletedTvStudio && (
                <button
                  onClick={() => onCommand({ kind: 'broadcast_surge', factionId: selfFactionId })}
                  disabled={!canBroadcastSurge}
                  className={`rounded border px-2.5 py-1.5 text-left text-xs transition-colors disabled:opacity-45 cursor-pointer ${
                    canBroadcastSurge
                      ? 'border-[#ff6b57]/80 bg-[#ff6b57]/22 hover:bg-[#ff6b57]/36'
                      : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/5'
                  }`}
                  title={`Nationwide Radio & TV surge: +24% turnout & +10% sentiment across all ${self.provincesHeld} controlled provinces`}
                >
                  <div className="flex items-center gap-1 font-semibold text-[#f5f2eb] whitespace-nowrap">
                    <Radio className="h-3.5 w-3.5 text-[#ff8773]" />
                    <span>Broadcast</span>
                  </div>
                  <div className="font-mono-num text-[10px] text-[#7ce0a8]">
                    {self.broadcastSurgeCooldown > 0
                      ? `${Math.ceil(self.broadcastSurgeCooldown)}s cd`
                      : `${broadcastCost}GW · ${self.provincesHeld}p`}
                  </div>
                </button>
              )}
              {(['s1', 's2'] as const).map((slot) => {
                const sp = slot === 's1' ? arch.speech1 : arch.speech2;
                const cd = self.speechCooldowns[slot];
                const ready = cd <= 0 && self.resources.goodwill >= sp.costGoodwill;
                return (
                  <button
                    key={slot}
                    onClick={() => onTriggerSpeech(slot)}
                    disabled={!ready}
                    className={`rounded border px-3 py-1.5 text-left text-xs transition-colors disabled:opacity-45 cursor-pointer ${
                      speechTargetMode === slot
                        ? 'border-[#f4c84d] bg-[#f4c84d]/25'
                        : ready
                        ? 'border-[#d14b34]/70 bg-[#d14b34]/24 hover:bg-[#d14b34]/38'
                        : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/5'
                    }`}
                    title={sp.desc}
                  >
                    <div className="font-semibold text-[#f5f2eb] whitespace-nowrap">{sp.name}</div>
                    <div className="font-mono-num text-[10px] text-[#7ce0a8]">
                      {cd > 0 ? `${Math.ceil(cd)}s cd` : `${sp.costGoodwill} Influence`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {/* Televised Town-Hall Debate Mini-Game */}
      {self.activeDebate && (
        <TownHallDebateModal
          debate={self.activeDebate}
          elapsedSec={snapshot.elapsedSec}
          playerName={self.name}
          playerColorHex={self.colorHex}
          onAnswer={(debateId, choiceStyle) =>
            onCommand({
              kind: 'debate_answer',
              factionId: selfFactionId,
              debateId,
              choiceStyle,
            })
          }
        />
      )}
    </div>
  );
};
