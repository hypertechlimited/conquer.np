import React from 'react';
import { ShieldCheck, Snowflake, Waves } from 'lucide-react';
import { RALLY_BOOST_COST_GOODWILL, REFERENDUM_LOBBY_COST } from '../../game/config';
import type { ActiveReferendum, CommandPayload, FactionState, HeatmapLens, MatchSnapshot } from '../../game/types';
import type { ProjectedProvinceLabel, ProjectedSpottedLabel } from '../MatchHud';

interface ProvinceLabelsProps {
  snapshot: MatchSnapshot;
  self: FactionState;
  provinceLabels: ProjectedProvinceLabel[];
  spottedLabels: ProjectedSpottedLabel[];
  heatmapLens: HeatmapLens;
  activeRef: ActiveReferendum | null;
  refSponsor: FactionState | null;
  canBoost: boolean;
  canAffordLobby: boolean;
  onJumpCamera: (x: number, z: number) => void;
  onCommand: (cmd: CommandPayload) => void;
}

export const ProvinceLabels: React.FC<ProvinceLabelsProps> = ({
  snapshot,
  self,
  provinceLabels,
  spottedLabels,
  heatmapLens,
  activeRef,
  refSponsor,
  canBoost,
  canAffordLobby,
  onJumpCamera,
  onCommand,
}) => {
  return (
    <>
      {spottedLabels.map((sl) =>
        sl.visible ? (
          <div
            key={sl.id}
            style={{
              transform: `translate(${Math.round(sl.sx)}px, ${Math.round(sl.sy)}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-none absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-[#f5f2eb] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
          >
            <span
              className="h-2 w-2 shrink-0 rounded-xs ring-1 ring-[#f5f2eb]/70"
              style={{ backgroundColor: sl.factionColor }}
            />
            <span>{sl.label}</span>
          </div>
        ) : null
      )}

      {provinceLabels.map((lbl) =>
        lbl.visible ? (
          <div
            key={lbl.id}
            style={{
              transform: `translate(${Math.round(lbl.sx)}px, ${Math.round(lbl.sy)}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-auto absolute left-0 top-0 rounded-md border border-[#f5f2eb]/16 bg-[#111820]/88 px-2 py-1 text-left shadow-md"
          >
            <button
              onClick={() => {
                const p = snapshot.provinces.find((pr) => pr.id === lbl.id);
                if (p) onJumpCamera(p.x, p.z);
              }}
              className="flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-xs"
                style={{ backgroundColor: lbl.ownerColor ?? '#9aa6b2' }}
              />
              <span className="text-[11px] font-semibold text-[#f5f2eb]">{lbl.name}</span>
              <span className="text-[#f5f2eb]/35" aria-hidden="true">·</span>
              <span className="font-mono-num text-[10px] text-[#f4c84d]">{lbl.seatsValue}</span>
            </button>

            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#f5f2eb]/14">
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
              <div className="mt-1 flex items-center justify-between gap-2 whitespace-nowrap text-[10px]">
                <span className="font-mono-num text-[#f5f2eb]/80">
                  {heatmapLens === 'turnout'
                    ? `${Math.round(lbl.turnout)}% turnout`
                    : heatmapLens === 'logistics'
                    ? `${Math.round(lbl.garrisonSupplies)}% · ${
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
                      onCommand({ kind: 'rally_boost', factionId: self.id, provinceId: lbl.id })
                    }
                    className="rounded bg-[#d14b34]/88 px-1.5 py-0.5 text-[9px] font-semibold text-[#f5f2eb] hover:bg-[#d14b34] cursor-pointer"
                    title={`Spend ${RALLY_BOOST_COST_GOODWILL} GW to surge sentiment`}
                  >
                    Surge
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] font-medium">
                {lbl.contested && <span className="text-[#f4c84d]">Contested</span>}
                {lbl.supplyStatus === 'cut' && <span className="text-[#ff7366]">Supply cut</span>}
                {lbl.supplyStatus === 'low' && <span className="text-[#f4c84d]">Low supply</span>}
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
                  const isSponsor = activeRef.sponsorFactionId === self.id;
                  const desired: 'yes' | 'no' = isSponsor ? 'yes' : 'no';
                  const isSponsorOwned = Boolean(lbl.ownerName && refSponsor && lbl.ownerName === refSponsor.name);
                  const canClick = !(isSponsorOwned && desired === 'no') && vote !== desired && canAffordLobby;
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
                        {vote === 'undecided' ? 'Undecided' : vote === 'yes' ? 'Yes' : 'No'}
                      </span>
                      {canClick && (
                        <button
                          onClick={() =>
                            onCommand({
                              kind: 'referendum_lobby',
                              factionId: self.id,
                              provinceId: lbl.id,
                              stance: desired,
                            })
                          }
                          className="rounded bg-[#f4c84d]/90 px-1 py-0.5 text-[9px] font-semibold text-[#111820] hover:bg-[#f4c84d] cursor-pointer"
                          title={`Lobby (${REFERENDUM_LOBBY_COST.funds}F · ${REFERENDUM_LOBBY_COST.goodwill}GW)`}
                        >
                          {desired === 'yes' ? 'Lobby' : 'Oppose'}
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
    </>
  );
};
