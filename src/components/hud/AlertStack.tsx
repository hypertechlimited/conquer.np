import React from 'react';
import { Snowflake, Trophy, Vote, Waves } from 'lucide-react';
import type { TrophyDef } from '../../game/achievements';
import { BUILDING_DEFS, CONSTITUTIONAL_REFORM_DEFS } from '../../game/config';
import type { BuildingType, CommandPayload, FactionState, MatchSnapshot } from '../../game/types';
import type { VoiceBarkEvent } from '../../game/voice';

interface AlertStackProps {
  snapshot: MatchSnapshot;
  self: FactionState;
  paused: boolean;
  isMultiplayer: boolean;
  buildMode: BuildingType | null;
  speechTargetMode: 's1' | 's2' | null;
  voiceCaption: VoiceBarkEvent | null;
  trophyToast: TrophyDef | null;
  onOpenPolicyTree: () => void;
  onCommand: (cmd: CommandPayload) => void;
}

export const AlertStack: React.FC<AlertStackProps> = ({
  snapshot,
  self,
  paused,
  isMultiplayer,
  buildMode,
  speechTargetMode,
  voiceCaption,
  trophyToast,
  onOpenPolicyTree,
  onCommand,
}) => {
  const majorityOwner = snapshot.majorityFactionId
    ? snapshot.factions.find((f) => f.id === snapshot.majorityFactionId)
    : null;
  const forecast = snapshot.weatherForecast;
  const forecastNames = forecast
    ? forecast.targetProvinceIds
        .map((id) => snapshot.provinces.find((p) => p.id === id)?.name ?? id)
        .join(', ')
    : '';
  const activeRef = snapshot.activeReferendum;
  const refYesCount = activeRef
    ? Object.values(activeRef.votes).filter((v) => v === 'yes').length
    : 0;

  // Render at most one concise centered notice to keep the 3D scene unobstructed
  let primaryBanner: React.ReactNode = null;
  if (buildMode || speechTargetMode) {
    primaryBanner = (
      <div className="rounded-md border border-[#f4c84d]/75 bg-[#111820]/94 px-3.5 py-1.5 text-xs font-medium text-[#f4c84d] shadow-lg">
        {buildMode
          ? `Click terrain to place ${BUILDING_DEFS[buildMode].label} · Right-click or Esc to cancel`
          : 'Click target area to broadcast speech · Esc to cancel'}
      </div>
    );
  } else if (paused && !isMultiplayer) {
    primaryBanner = (
      <div className="rounded-md border border-[#f4c84d]/60 bg-[#111820]/94 px-3.5 py-1.5 text-xs font-semibold text-[#f4c84d] shadow-lg">
        Paused · Press P to resume
      </div>
    );
  } else if (majorityOwner) {
    primaryBanner = (
      <div className="rounded-md border border-[#f4c84d]/55 bg-[#111820]/94 px-3.5 py-1.5 text-xs font-semibold text-[#f4c84d] shadow-lg">
        {majorityOwner.name} holds majority · Mandate in{' '}
        <span className="font-mono-num">
          {Math.max(0, Math.ceil(snapshot.majorityHoldRequired - snapshot.majorityHoldSec))}s
        </span>
      </div>
    );
  } else if (activeRef) {
    primaryBanner = (
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-md border border-[#f4c84d]/65 bg-[#111820]/94 px-3.5 py-1.5 text-xs text-[#f5f2eb] shadow-lg">
        <Vote className="h-3.5 w-3.5 shrink-0 text-[#f4c84d]" />
        <span className="font-semibold">{CONSTITUTIONAL_REFORM_DEFS[activeRef.reformId].label}</span>
        <span className="font-mono-num text-[#7ce0a8]">
          {refYesCount}/{activeRef.threshold} Yes
        </span>
        <span className="font-mono-num text-[#f4c84d]">{Math.ceil(activeRef.remainingSec)}s</span>
        <button
          onClick={onOpenPolicyTree}
          className="rounded bg-[#f4c84d]/20 px-2 py-0.5 text-[11px] font-semibold text-[#f4c84d] hover:bg-[#f4c84d]/32 cursor-pointer"
        >
          Lobby
        </button>
      </div>
    );
  } else if (forecast) {
    primaryBanner = (
      <div className="flex items-center gap-2 rounded-md border border-[#a8d8ff]/55 bg-[#111820]/94 px-3.5 py-1.5 text-xs text-[#cce8ff] shadow-lg">
        {forecast.type === 'blizzard' ? (
          <Snowflake className="h-3.5 w-3.5 shrink-0 text-[#a8d8ff]" />
        ) : (
          <Waves className="h-3.5 w-3.5 shrink-0 text-[#4ea8de]" />
        )}
        <span className="font-semibold">
          {forecast.type === 'blizzard' ? 'Blizzard Front' : 'Flash Flood Front'}
        </span>
        <span className="font-mono-num text-[#f4c84d]">{Math.ceil(forecast.etaSec)}s</span>
        <span className="hidden text-[#f5f2eb]/70 sm:inline">· {forecastNames}</span>
      </div>
    );
  } else if (trophyToast) {
    primaryBanner = (
      <div className="flex items-center gap-2.5 rounded-md border border-[#f4c84d]/70 bg-[#111820]/96 px-3.5 py-1.5 text-xs shadow-xl">
        <Trophy className="h-3.5 w-3.5 shrink-0 text-[#f4c84d]" />
        <span className="text-[#f4c84d]">Honor earned</span>
        <span className="text-[#f5f2eb]/35" aria-hidden="true">·</span>
        <span className="font-semibold text-[#f5f2eb]">{trophyToast.title}</span>
      </div>
    );
  }

  return (
    <>
      {/* Single centered notice slot */}
      <div className="pointer-events-none fixed left-1/2 top-[76px] z-20 flex w-[min(640px,92vw)] -translate-x-1/2 flex-col items-center gap-1.5">
        {primaryBanner}
        {voiceCaption && (
          <div className="w-full max-w-md rounded-md border border-[#f5f2eb]/16 bg-[#111820]/92 px-3 py-2 text-xs shadow-xl">
            <div className="flex items-center gap-2 text-[11px] font-medium">
              <span
                className="h-2 w-2 shrink-0 rounded-xs"
                style={{ backgroundColor: voiceCaption.color }}
              />
              <span className="font-semibold text-[#f5f2eb]">{voiceCaption.speakerName}</span>
              <span className="text-[#f5f2eb]/35" aria-hidden="true">·</span>
              <span className="text-[#f4c84d]">{voiceCaption.archetypeName}</span>
            </div>
            <p className="mt-1 leading-snug text-[#f5f2eb]/90">&ldquo;{voiceCaption.line}&rdquo;</p>
          </div>
        )}
      </div>

      {/* Right-edge active decision cards (scandal / dilemma) */}
      {(self.activeScandal || self.activeDilemma) && (
        <div className="pointer-events-auto absolute right-4 top-[82px] z-20 flex w-72 flex-col gap-2">
          {self.activeScandal && (
            <div className="rounded-lg border border-[#e84c3d]/65 bg-[#111820]/96 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#e84c3d]">
                <span>{self.activeScandal.severity === 'major' ? 'Major Scandal' : 'Scandal Alert'}</span>
                <span className="font-mono-num">
                  {Math.max(0, Math.ceil(self.activeScandal.expiresAtSec - snapshot.elapsedSec))}s
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#f5f2eb]">{self.activeScandal.title}</div>
              <p className="mt-1 text-xs leading-snug text-[#f5f2eb]/76">{self.activeScandal.summary}</p>
              <div className="mt-2.5 flex flex-col gap-1.5">
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'scandal',
                      factionId: self.id,
                      scandalId: self.activeScandal!.id,
                      choice: 'funds',
                    })
                  }
                  disabled={self.resources.funds < self.activeScandal.costFunds}
                  className="rounded-md border border-[#f5f2eb]/14 bg-[#f5f2eb]/7 px-2.5 py-1.5 text-left hover:bg-[#f4c84d]/18 disabled:opacity-40 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">PR Audit</div>
                  <div className="font-mono-num text-[10px] text-[#f4c84d]">
                    -{self.activeScandal.costFunds}F · +6 Sentiment
                  </div>
                </button>
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'scandal',
                      factionId: self.id,
                      scandalId: self.activeScandal!.id,
                      choice: 'apology',
                    })
                  }
                  disabled={self.resources.goodwill < self.activeScandal.costGoodwill}
                  className="rounded-md border border-[#f5f2eb]/14 bg-[#f5f2eb]/7 px-2.5 py-1.5 text-left hover:bg-[#7ce0a8]/18 disabled:opacity-40 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">Public Apology</div>
                  <div className="font-mono-num text-[10px] text-[#7ce0a8]">
                    -{self.activeScandal.costGoodwill}GW · Minor fallout
                  </div>
                </button>
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'scandal',
                      factionId: self.id,
                      scandalId: self.activeScandal!.id,
                      choice: 'deflect',
                    })
                  }
                  className="rounded-md border border-[#e84c3d]/35 bg-[#e84c3d]/10 px-2.5 py-1 text-left hover:bg-[#e84c3d]/22 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">Deflect</div>
                  <div className="text-[10px] text-[#ff9388]">Free · Heavy sentiment drop</div>
                </button>
              </div>
            </div>
          )}

          {self.activeDilemma && (
            <div className="rounded-lg border border-[#f4c84d]/50 bg-[#111820]/96 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#f4c84d]">
                <span>Flash Decision</span>
                <span className="font-mono-num">
                  {Math.max(0, Math.ceil(self.activeDilemma.expiresAtSec - snapshot.elapsedSec))}s
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-[#f5f2eb]">{self.activeDilemma.title}</div>
              <p className="mt-1 text-xs leading-snug text-[#f5f2eb]/76">{self.activeDilemma.prompt}</p>
              <div className="mt-2.5 flex flex-col gap-1.5">
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'dilemma',
                      factionId: self.id,
                      dilemmaId: self.activeDilemma!.id,
                      choice: 'a',
                    })
                  }
                  className="rounded-md border border-[#f5f2eb]/14 bg-[#f5f2eb]/7 px-2.5 py-1.5 text-left hover:bg-[#d14b34]/24 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">{self.activeDilemma.choiceA.label}</div>
                  <div className="text-[10px] text-[#f4c84d]">{self.activeDilemma.choiceA.effectText}</div>
                </button>
                <button
                  onClick={() =>
                    onCommand({
                      kind: 'dilemma',
                      factionId: self.id,
                      dilemmaId: self.activeDilemma!.id,
                      choice: 'b',
                    })
                  }
                  className="rounded-md border border-[#f5f2eb]/14 bg-[#f5f2eb]/7 px-2.5 py-1.5 text-left hover:bg-[#2a9d7f]/24 cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-[#f5f2eb]">{self.activeDilemma.choiceB.label}</div>
                  <div className="text-[10px] text-[#7ce0a8]">{self.activeDilemma.choiceB.effectText}</div>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
