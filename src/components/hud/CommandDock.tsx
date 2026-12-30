import React from 'react';
import { ChevronDown, ChevronUp, Lock, Radio } from 'lucide-react';
import {
  ARCHETYPES,
  BUILDABLE_TYPES,
  BUILDING_DEFS,
  BUNKER_TIER_COSTS,
  POLICY_DEFS,
  UNIT_DEFS,
  UPGRADE_DEFS,
} from '../../game/config';
import { getBroadcastSurgeCost } from '../../game/simulation';
import type { BuildingType, CommandPayload, FactionState, MatchSnapshot } from '../../game/types';
import type { SelectionSummary } from '../GameViewport';

interface CommandDockProps {
  snapshot: MatchSnapshot;
  self: FactionState;
  selection: SelectionSummary;
  buildMode: BuildingType | null;
  speechTargetMode: 's1' | 's2' | null;
  dockCollapsed: boolean;
  saveNotice: string | null;
  cmdError: string | null;
  controlGroups: Record<number, string[]>;
  onToggleDock: () => void;
  onQuickSelect?: (target: 'idle' | 'squads' | 'hero' | { group: number }) => void;
  onAssignControlGroup?: (groupNum: number) => void;
  onSetBuildMode: (t: BuildingType | null) => void;
  onTriggerSpeech: (slot: 's1' | 's2') => void;
  onFilterUnitType?: (unitType: string) => void;
  onCommand: (cmd: CommandPayload) => void;
}

export const CommandDock: React.FC<CommandDockProps> = ({
  snapshot,
  self,
  selection,
  buildMode,
  speechTargetMode,
  dockCollapsed,
  saveNotice,
  cmdError,
  controlGroups,
  onToggleDock,
  onQuickSelect,
  onAssignControlGroup,
  onSetBuildMode,
  onTriggerSpeech,
  onFilterUnitType,
  onCommand,
}) => {
  const arch = ARCHETYPES[self.archetypeId];
  const selectedBuilding = selection.buildingId
    ? snapshot.buildings.find((b) => b.id === selection.buildingId) ?? null
    : null;
  const selectedBldgDef = selectedBuilding ? BUILDING_DEFS[selectedBuilding.type] : null;

  const hasCompletedTvStudio = snapshot.buildings.some(
    (b) => b.factionId === self.id && b.type === 'tv_studio' && b.progress >= 1
  );
  const broadcastCost = getBroadcastSurgeCost(self);
  const canBroadcastSurge =
    hasCompletedTvStudio &&
    self.broadcastSurgeCooldown <= 0 &&
    self.resources.goodwill >= broadcastCost &&
    self.provincesHeld > 0;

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

  return (
    <div
      className={`pointer-events-auto absolute bottom-4 left-1/2 z-10 -translate-x-1/2 transition-transform duration-200 ${
        dockCollapsed ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
      }`}
      style={{ width: 'min(940px, 95vw)' }}
    >
      <div className="flex flex-col items-center gap-1.5">
        {saveNotice && (
          <div className="rounded-md border border-[#7ce0a8]/55 bg-[#111820]/95 px-3 py-1 text-xs font-medium text-[#7ce0a8] shadow-lg">
            {saveNotice}
          </div>
        )}
        {cmdError && (
          <div className="rounded-md border border-[#e84c3d]/65 bg-[#111820]/95 px-3 py-1 text-xs font-medium text-[#ff9388] shadow-lg">
            {cmdError}
          </div>
        )}
        <button
          onClick={onToggleDock}
          className="flex items-center gap-1.5 rounded-t-md border border-b-0 border-[#f5f2eb]/16 bg-[#111820]/94 px-3 py-1 text-[11px] font-medium text-[#f5f2eb]/80 hover:text-[#f5f2eb] cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{dockCollapsed ? 'Controls (H)' : 'Hide (H)'}</span>
        </button>
      </div>

      <div className="rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/94 p-3 shadow-2xl">
        {/* Quick-select & control groups */}
        {onQuickSelect && (() => {
          const ownUnits = snapshot.units.filter((u) => u.factionId === self.id);
          const idleCount = ownUnits.filter((u) => u.type === 'volunteer' && u.state === 'idle').length;
          const squadCount = ownUnits.filter((u) => u.type !== 'volunteer').length;
          return (
            <div className="mb-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-[#f5f2eb]/10 pb-2 text-[11px]">
              <button
                onClick={() => onQuickSelect('idle')}
                className="shrink-0 whitespace-nowrap rounded border border-[#f5f2eb]/14 bg-[#f5f2eb]/6 px-2 py-0.5 font-medium text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/14 cursor-pointer"
                title="Jump to idle volunteer (Tab)"
              >
                Idle <span className="font-mono-num text-[#f5f2eb]/65">{idleCount}</span>
              </button>
              <button
                onClick={() => onQuickSelect('squads')}
                className="shrink-0 whitespace-nowrap rounded border border-[#f5f2eb]/14 bg-[#f5f2eb]/6 px-2 py-0.5 font-medium text-[#f5f2eb]/88 hover:bg-[#f5f2eb]/14 cursor-pointer"
                title="Select all rally squads and leader"
              >
                Squads <span className="font-mono-num text-[#f5f2eb]/65">{squadCount}</span>
              </button>
              <button
                onClick={() => onQuickSelect('hero')}
                className="shrink-0 whitespace-nowrap rounded border border-[#f4c84d]/35 bg-[#f4c84d]/10 px-2 py-0.5 font-medium text-[#f4c84d] hover:bg-[#f4c84d]/20 cursor-pointer"
                title="Jump to your Leader"
              >
                Leader
              </button>
              <span className="mx-1 h-3 w-px shrink-0 bg-[#f5f2eb]/14" aria-hidden="true" />
              {[1, 2, 3, 4].map((grp) => {
                const count = (controlGroups[grp] ?? []).filter((id) =>
                  ownUnits.some((u) => u.id === id)
                ).length;
                return (
                  <button
                    key={grp}
                    onClick={(e) => {
                      if (e.shiftKey && onAssignControlGroup) {
                        onAssignControlGroup(grp);
                      } else {
                        onQuickSelect({ group: grp });
                      }
                    }}
                    className={`shrink-0 whitespace-nowrap rounded border px-2 py-0.5 font-mono-num text-[10px] font-semibold cursor-pointer ${
                      count > 0
                        ? 'border-[#7ce0a8]/45 bg-[#7ce0a8]/14 text-[#7ce0a8]'
                        : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/4 text-[#f5f2eb]/45 hover:text-[#f5f2eb]/80'
                    }`}
                    title={`Click or F${grp} to recall · Shift+Click or Shift+F${grp} to assign`}
                  >
                    F{grp}{count > 0 ? `:${count}` : ''}
                  </button>
                );
              })}
              <span className="ml-auto hidden text-[10px] text-[#f5f2eb]/45 md:inline whitespace-nowrap">
                Right-click to order · 1–9 to build
              </span>
            </div>
          );
        })()}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Selected Building Actions OR Build Grid */}
          <div className="min-w-[260px] flex-1">
            {selectedBuilding && selectedBldgDef && selectedBuilding.progress >= 1 ? (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#f5f2eb]/70">
                  <span className="flex items-center gap-1.5 font-semibold text-[#f5f2eb]">
                    <span>{selectedBldgDef.label}</span>
                    {(selectedBuilding.type === 'sandbag_ring' || selectedBuilding.type === 'watch_post') && (
                      <span className="font-mono-num text-[10px] text-[#f4c84d]">
                        · Tier {selectedBuilding.tier}
                      </span>
                    )}
                  </span>
                  {selectedBuilding.trainQueue.length > 0 && (
                    <span className="font-mono-num text-[#f4c84d]">
                      Training {selectedBuilding.trainQueue.length}/5 ({Math.ceil(selectedBuilding.trainQueue[0].remainingSec)}s)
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
                              factionId: self.id,
                              buildingId: selectedBuilding.id,
                            })
                          }
                          disabled={!canAffordTier}
                          className="rounded-md border border-[#f4c84d]/50 bg-[#f4c84d]/14 px-2.5 py-1.5 text-left text-xs hover:bg-[#f4c84d]/26 disabled:opacity-40 cursor-pointer"
                          title={
                            selectedBuilding.type === 'sandbag_ring'
                              ? 'Upgrade bunker cover, max HP, and linked trench defenses'
                              : 'Upgrade radar dish range, recon cone sweep, and durability'
                          }
                        >
                          <div className="whitespace-nowrap font-semibold text-[#f4c84d]">
                            Fortify to Tier {nextTier}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#f5f2eb]/80">
                            {cost.funds}F {cost.materials}M{cost.goodwill > 0 ? ` ${cost.goodwill}G` : ''}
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
                            factionId: self.id,
                            buildingId: selectedBuilding.id,
                            unitType: ut,
                          })
                        }
                        disabled={!afford}
                        className="rounded-md border border-[#f5f2eb]/14 bg-[#f5f2eb]/7 px-2.5 py-1.5 text-left text-xs hover:bg-[#f5f2eb]/14 disabled:opacity-40 cursor-pointer"
                        title={u.role}
                      >
                        <div className="whitespace-nowrap font-semibold text-[#f5f2eb]">{u.label}</div>
                        <div className="font-mono-num text-[10px] text-[#f4c84d]">
                          {u.cost.funds}F {u.cost.materials > 0 ? `${u.cost.materials}M ` : ''}
                          {u.cost.goodwill}G
                        </div>
                      </button>
                    );
                  })}

                  {selectedBldgDef.upgrades.map((upId) => {
                    const up = UPGRADE_DEFS[upId];
                    if (self.upgrades.includes(upId)) return null;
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
                            factionId: self.id,
                            buildingId: selectedBuilding.id,
                            upgradeId: upId,
                          })
                        }
                        disabled={!afford}
                        className="rounded-md border border-[#7ce0a8]/35 bg-[#7ce0a8]/12 px-2.5 py-1.5 text-left text-xs hover:bg-[#7ce0a8]/22 disabled:opacity-40 cursor-pointer"
                        title={up.desc}
                      >
                        <div className="whitespace-nowrap font-semibold text-[#7ce0a8]">{up.label}</div>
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
                <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#f5f2eb]/68">
                  <span>
                    {selection.unitIds.length > 0
                      ? `${selection.unitIds.length} unit${selection.unitIds.length > 1 ? 's' : ''} selected`
                      : 'Build structures'}
                  </span>
                  {selection.unitIds.length > 0 &&
                    Object.keys(selection.unitCounts).length > 1 &&
                    onFilterUnitType && (
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {Object.entries(selection.unitCounts).map(([ut, cnt]) => {
                          const label = UNIT_DEFS[ut as keyof typeof UNIT_DEFS]?.label ?? ut;
                          return (
                            <button
                              key={ut}
                              onClick={() => onFilterUnitType(ut)}
                              className="rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/8 px-1.5 py-0.5 text-[10px] font-medium text-[#f5f2eb]/90 hover:border-[#f4c84d]/60 hover:text-[#f4c84d] cursor-pointer whitespace-nowrap"
                              title={`Select only ${label}`}
                            >
                              {label} <span className="font-mono-num text-[#f4c84d]">{cnt}</span>
                            </button>
                          );
                        })}
                      </span>
                    )}
                  {selectedUnitStats.cover > 0 && (
                    <span className="font-mono-num text-[10px] text-[#7ce0a8]">
                      · {selectedUnitStats.cover} in cover
                    </span>
                  )}
                  {selectedUnitStats.high > 0 && (
                    <span className="font-mono-num text-[10px] text-[#6cb8ff]">
                      · {selectedUnitStats.high} high ground
                    </span>
                  )}
                  {selectedUnitStats.suppressed > 0 && (
                    <span className="font-mono-num text-[10px] text-[#ff9f43]">
                      · {selectedUnitStats.suppressed} suppressed
                    </span>
                  )}
                  {selectedUnitStats.trenchArc > 0 && (
                    <span className="font-mono-num text-[10px] text-[#f4c84d]">
                      · {selectedUnitStats.trenchArc} trench arc
                      {selectedUnitStats.volleyReady ? ' (volley ready)' : ''}
                    </span>
                  )}
                </div>

                <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap md:pb-0">
                  {BUILDABLE_TYPES.map((bt) => {
                    const b = BUILDING_DEFS[bt];
                    const active = buildMode === bt;
                    const policyLocked = Boolean(
                      b.requiresPolicy && !self.policies.includes(b.requiresPolicy)
                    );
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
                    const lockHint =
                      policyLocked && b.requiresPolicy
                        ? `Requires policy: ${POLICY_DEFS[b.requiresPolicy].label}`
                        : b.shortDesc;

                    return (
                      <button
                        key={bt}
                        onClick={() => !policyLocked && onSetBuildMode(active ? null : bt)}
                        disabled={policyLocked || (!afford && !active)}
                        className={`rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors disabled:opacity-40 cursor-pointer ${
                          active
                            ? 'border-[#f4c84d] bg-[#f4c84d]/20 text-[#f4c84d]'
                            : 'border-[#f5f2eb]/14 bg-[#f5f2eb]/6 text-[#f5f2eb] hover:bg-[#f5f2eb]/14'
                        }`}
                        title={lockHint}
                      >
                        <div className="flex items-center gap-1 whitespace-nowrap font-semibold">
                          {policyLocked && <Lock className="h-3 w-3 shrink-0 text-[#ff9c86]" />}
                          <span>
                            {b.hotkey}. {b.label}
                          </span>
                        </div>
                        <div className="font-mono-num text-[10px] text-[#f5f2eb]/62">
                          {policyLocked
                            ? 'Policy locked'
                            : `${cFunds}F ${cMat}M${cGw > 0 ? ` ${cGw}GW` : ''}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Broadcast Surge + Archetype Speeches */}
          <div className="flex shrink-0 items-center gap-2 border-t border-[#f5f2eb]/10 pt-2 md:border-l md:border-t-0 md:pl-3 md:pt-0">
            {hasCompletedTvStudio && (
              <button
                onClick={() => onCommand({ kind: 'broadcast_surge', factionId: self.id })}
                disabled={!canBroadcastSurge}
                className={`rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors disabled:opacity-45 cursor-pointer ${
                  canBroadcastSurge
                    ? 'border-[#ff6b57]/75 bg-[#ff6b57]/22 hover:bg-[#ff6b57]/34'
                    : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/5'
                }`}
                title={`Nationwide surge: +24% turnout and +10% sentiment across all ${self.provincesHeld} provinces`}
              >
                <div className="flex items-center gap-1 whitespace-nowrap font-semibold text-[#f5f2eb]">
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
                  className={`rounded-md border px-3 py-1.5 text-left text-xs transition-colors disabled:opacity-45 cursor-pointer ${
                    speechTargetMode === slot
                      ? 'border-[#f4c84d] bg-[#f4c84d]/24'
                      : ready
                      ? 'border-[#d14b34]/70 bg-[#d14b34]/22 hover:bg-[#d14b34]/34'
                      : 'border-[#f5f2eb]/12 bg-[#f5f2eb]/5'
                  }`}
                  title={sp.desc}
                >
                  <div className="whitespace-nowrap font-semibold text-[#f5f2eb]">{sp.name}</div>
                  <div className="font-mono-num text-[10px] text-[#7ce0a8]">
                    {cd > 0 ? `${Math.ceil(cd)}s cd` : `${sp.costGoodwill} GW`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
