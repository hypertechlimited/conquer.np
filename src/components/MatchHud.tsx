import React, { useState } from 'react';
import { Crosshair, Map as MapIcon, MousePointer2 } from 'lucide-react';
import type { TrophyDef } from '../game/achievements';
import type { MusicMood } from '../game/audio';
import { RALLY_BOOST_COST_GOODWILL, REFERENDUM_LOBBY_COST } from '../game/config';
import type { BuildingType, CommandPayload, HeatmapLens, MatchSnapshot, ProvinceId } from '../game/types';
import type { VoiceBarkEvent } from '../game/voice';
import type { CameraMode, SelectionSummary } from './GameViewport';
import { Minimap } from './Minimap';
import { TownHallDebateModal } from './TownHallDebateModal';
import { AlertStack } from './hud/AlertStack';
import { CommandDock } from './hud/CommandDock';
import { ConvoyPanel } from './hud/ConvoyPanel';
import { HeatmapLegend } from './hud/HeatmapLegend';
import { ProvinceLabels } from './hud/ProvinceLabels';
import { TopBar } from './hud/TopBar';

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
  touchOrderMode?: 'select' | 'order';
  onTouchOrderModeChange?: (mode: 'select' | 'order') => void;
  musicMuted: boolean;
  voiceMuted?: boolean;
  voiceCaption?: VoiceBarkEvent | null;
  musicMood: MusicMood;
  dockCollapsed: boolean;
  muted: boolean;
  saveNotice?: string | null;
  controlGroups?: Record<number, string[]>;
  trophyToast: TrophyDef | null;
  cameraRect: { x: number; z: number; spanX: number; spanZ: number };
  provinceLabels: ProjectedProvinceLabel[];
  spottedLabels?: ProjectedSpottedLabel[];
  onToggleDock: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleVoice?: () => void;
  onSaveMatch?: () => void;
  onQuickSelect?: (target: 'idle' | 'squads' | 'hero' | { group: number }) => void;
  onAssignControlGroup?: (groupNum: number) => void;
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
  onFilterUnitType?: (unitType: string) => void;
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
  touchOrderMode = 'select',
  onTouchOrderModeChange,
  musicMuted,
  voiceMuted = false,
  voiceCaption = null,
  musicMood,
  dockCollapsed,
  muted,
  saveNotice = null,
  controlGroups = {},
  trophyToast,
  cameraRect,
  provinceLabels,
  spottedLabels = [],
  onToggleDock,
  onToggleMute,
  onToggleMusic,
  onToggleVoice,
  onSaveMatch,
  onQuickSelect,
  onAssignControlGroup,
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
  onFilterUnitType,
  onCommand,
  onJumpCamera,
  cmdError = null,
}) => {
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  const self = snapshot.factions.find((f) => f.id === selfFactionId);
  if (!self) return null;

  const canBoost =
    self.rallyBoostCooldown <= 0 && self.resources.goodwill >= RALLY_BOOST_COST_GOODWILL;
  const activeRef = snapshot.activeReferendum;
  const refSponsor = activeRef
    ? snapshot.factions.find((f) => f.id === activeRef.sponsorFactionId) ?? null
    : null;
  const canAffordLobby =
    self.resources.funds >= REFERENDUM_LOBBY_COST.funds &&
    self.resources.goodwill >= REFERENDUM_LOBBY_COST.goodwill;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <ProvinceLabels
        snapshot={snapshot}
        self={self}
        provinceLabels={provinceLabels}
        spottedLabels={spottedLabels}
        heatmapLens={heatmapLens}
        activeRef={activeRef}
        refSponsor={refSponsor}
        canBoost={canBoost}
        canAffordLobby={canAffordLobby}
        onJumpCamera={onJumpCamera}
        onCommand={onCommand}
      />

      <TopBar
        snapshot={snapshot}
        self={self}
        heatmapLens={heatmapLens}
        cameraMode={cameraMode}
        paused={paused}
        simSpeed={simSpeed}
        isMultiplayer={isMultiplayer}
        musicMuted={musicMuted}
        voiceMuted={voiceMuted}
        musicMood={musicMood}
        muted={muted}
        onSetHeatmapLens={onSetHeatmapLens}
        onOpenDiplomacy={onOpenDiplomacy}
        onOpenPolicyTree={onOpenPolicyTree}
        onCycleCameraMode={onCycleCameraMode}
        onTogglePause={onTogglePause}
        onCycleSpeed={onCycleSpeed}
        onToggleMusic={onToggleMusic}
        onToggleVoice={onToggleVoice}
        onToggleMute={onToggleMute}
        onSaveMatch={onSaveMatch}
        onOpenGuide={onOpenGuide}
        onLeave={onLeave}
      />

      <AlertStack
        snapshot={snapshot}
        self={self}
        paused={paused}
        isMultiplayer={isMultiplayer}
        buildMode={buildMode}
        speechTargetMode={speechTargetMode}
        voiceCaption={voiceCaption}
        trophyToast={trophyToast}
        onOpenPolicyTree={onOpenPolicyTree}
        onCommand={onCommand}
      />

      <HeatmapLegend
        heatmapLens={heatmapLens}
        weather={snapshot.weather}
        onSetHeatmapLens={onSetHeatmapLens}
      />

      {/* Mobile map & touch order toggles */}
      <div className="pointer-events-auto absolute right-3 top-[74px] flex flex-col items-end gap-2 sm:hidden">
        <button
          onClick={() => setMobileMapOpen((v) => !v)}
          className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border px-2.5 text-[11px] font-semibold shadow-lg cursor-pointer ${
            mobileMapOpen
              ? 'border-[#f4c84d] bg-[#f4c84d]/24 text-[#f4c84d]'
              : 'border-[#f5f2eb]/18 bg-[#111820]/94 text-[#f5f2eb]'
          }`}
          title="Toggle minimap"
        >
          <MapIcon className="mr-1 h-4 w-4" />
          <span>Map</span>
        </button>
        {onTouchOrderModeChange && (
          <button
            onClick={() =>
              onTouchOrderModeChange(touchOrderMode === 'select' ? 'order' : 'select')
            }
            className={`flex min-h-[40px] items-center justify-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold shadow-lg cursor-pointer ${
              touchOrderMode === 'order'
                ? 'border-[#d14b34] bg-[#d14b34]/90 text-[#f5f2eb]'
                : 'border-[#f5f2eb]/18 bg-[#111820]/94 text-[#f5f2eb]'
            }`}
            title="Switch tap action between Select and Order"
          >
            {touchOrderMode === 'order' ? (
              <Crosshair className="h-4 w-4" />
            ) : (
              <MousePointer2 className="h-4 w-4" />
            )}
            <span>{touchOrderMode === 'order' ? 'Order' : 'Select'}</span>
          </button>
        )}
      </div>

      {/* Tablet touch order toggle */}
      {onTouchOrderModeChange && heatmapLens === 'off' && (
        <div className="pointer-events-auto absolute bottom-4 right-4 hidden items-center gap-1 rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/94 p-1 shadow-lg sm:flex lg:hidden">
          <button
            onClick={() => onTouchOrderModeChange('select')}
            className={`flex min-h-[36px] items-center gap-1 rounded px-2.5 text-[11px] font-semibold cursor-pointer ${
              touchOrderMode === 'select' ? 'bg-[#f4c84d] text-[#111820]' : 'text-[#f5f2eb]/75'
            }`}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            <span>Select</span>
          </button>
          <button
            onClick={() => onTouchOrderModeChange('order')}
            className={`flex min-h-[36px] items-center gap-1 rounded px-2.5 text-[11px] font-semibold cursor-pointer ${
              touchOrderMode === 'order' ? 'bg-[#d14b34] text-[#f5f2eb]' : 'text-[#f5f2eb]/75'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>Order</span>
          </button>
        </div>
      )}

      {/* Mobile minimap popover */}
      {mobileMapOpen && (
        <div className="pointer-events-auto absolute left-3 top-[74px] z-20 sm:hidden">
          <Minimap
            snapshot={snapshot}
            selfFactionId={selfFactionId}
            cameraRect={cameraRect}
            onJump={(x, z) => {
              onJumpCamera(x, z);
              setMobileMapOpen(false);
            }}
          />
        </div>
      )}

      {/* Bottom-left convoy status + minimap */}
      <div className="pointer-events-auto absolute bottom-4 left-4 hidden flex-col gap-2 sm:flex">
        <ConvoyPanel
          snapshot={snapshot}
          self={self}
          onJumpCamera={onJumpCamera}
          onCommand={onCommand}
        />
        <Minimap
          snapshot={snapshot}
          selfFactionId={selfFactionId}
          cameraRect={cameraRect}
          onJump={onJumpCamera}
        />
      </div>

      <CommandDock
        snapshot={snapshot}
        self={self}
        selection={selection}
        buildMode={buildMode}
        speechTargetMode={speechTargetMode}
        dockCollapsed={dockCollapsed}
        saveNotice={saveNotice}
        cmdError={cmdError}
        controlGroups={controlGroups}
        onToggleDock={onToggleDock}
        onQuickSelect={onQuickSelect}
        onAssignControlGroup={onAssignControlGroup}
        onSetBuildMode={onSetBuildMode}
        onTriggerSpeech={onTriggerSpeech}
        onFilterUnitType={onFilterUnitType}
        onCommand={onCommand}
      />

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
