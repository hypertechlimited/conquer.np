import React from 'react';
import { X, Check, Lock, Radio, Landmark, Vote } from 'lucide-react';
import {
  CONSTITUTIONAL_REFORM_DEFS,
  CONSTITUTIONAL_REFORM_LIST,
  POLICY_BRANCHES,
  POLICY_DEFS,
  POLICY_LIST,
  REFERENDUM_LOBBY_COST,
} from '../game/config';
import type {
  ActiveReferendum,
  ConstitutionalReformId,
  FactionState,
  PolicyId,
  ProvinceId,
  ProvinceState,
} from '../game/types';

interface PolicyTreeModalProps {
  faction: FactionState;
  activeReferendum: ActiveReferendum | null;
  provinces: ProvinceState[];
  factions: FactionState[];
  onSelectPolicy: (policyId: PolicyId) => void;
  onSelectReform: (reformId: ConstitutionalReformId) => void;
  onLobbyProvince: (provinceId: ProvinceId, stance: 'yes' | 'no') => void;
  onClose: () => void;
}

export const PolicyTreeModal: React.FC<PolicyTreeModalProps> = ({
  faction,
  activeReferendum,
  provinces,
  factions,
  onSelectPolicy,
  onSelectReform,
  onLobbyProvince,
  onClose,
}) => {
  const activeDef = faction.policyInProgress ? POLICY_DEFS[faction.policyInProgress] : null;
  const activePct =
    activeDef && faction.policyTotalSec > 0
      ? Math.min(100, Math.round(((faction.policyTotalSec - faction.policyRemainingSec) / faction.policyTotalSec) * 100))
      : 0;

  const activeReformDef = faction.reformInProgress
    ? CONSTITUTIONAL_REFORM_DEFS[faction.reformInProgress]
    : null;
  const reformPct =
    activeReformDef && faction.reformTotalSec > 0
      ? Math.min(100, Math.round(((faction.reformTotalSec - faction.reformRemainingSec) / faction.reformTotalSec) * 100))
      : 0;

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#0b1117]/72 p-4">
      <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-xl border border-[#f5f2eb]/18 bg-[#111820]/96 p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5f2eb]/12 pb-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f5f2eb]">
              Policy Tree &amp; Constitutional Reforms
            </h2>
            <p className="mt-0.5 text-xs text-[#f5f2eb]/65">
              Enact province-wide policies · {faction.policies.length}/{POLICY_LIST.length} unlocked ·{' '}
              {faction.constitutionalReform
                ? `Charter: ${CONSTITUTIONAL_REFORM_DEFS[faction.constitutionalReform].label}`
                : 'No Constitutional Reform enacted'}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <div className="hidden sm:flex items-center gap-4 text-xs font-mono-num">
              <span className="text-[#f4c84d]">{Math.floor(faction.resources.funds)} Funds</span>
              <span className="text-[#d3c2a3]">{Math.floor(faction.resources.materials)} Materials</span>
              <span className="text-[#7ce0a8]">{Math.floor(faction.resources.goodwill)} Influence (GW)</span>
            </div>
            <button
              onClick={onClose}
              className="rounded p-1.5 text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/12 hover:text-[#f5f2eb] cursor-pointer"
              title="Close (T or Esc)"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Active research progress bars */}
        {(activeDef || activeReformDef) && (
          <div className="mt-3.5 grid gap-3 md:grid-cols-2">
            {activeDef && (
              <div className="rounded-lg border border-[#6cb8ff]/35 bg-[#6cb8ff]/10 px-4 py-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#6cb8ff]">
                    Enacting policy: {activeDef.label}
                  </span>
                  <span className="font-mono-num text-[#f5f2eb]">
                    {Math.ceil(faction.policyRemainingSec)}s ({activePct}%)
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f5f2eb]/14">
                  <div
                    className="h-full bg-[#6cb8ff] transition-all duration-150"
                    style={{ width: `${activePct}%` }}
                  />
                </div>
              </div>
            )}
            {activeReformDef && (
              <div className="rounded-lg border border-[#f4c84d]/40 bg-[#f4c84d]/10 px-4 py-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#f4c84d]">
                    Ratifying charter: {activeReformDef.label}
                  </span>
                  <span className="font-mono-num text-[#f5f2eb]">
                    {Math.ceil(faction.reformRemainingSec)}s ({reformPct}%)
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f5f2eb]/14">
                  <div
                    className="h-full bg-[#f4c84d] transition-all duration-150"
                    style={{ width: `${reformPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3 Ideology Branches */}
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {POLICY_BRANCHES.map((branch) => {
            const nodes = POLICY_LIST.map((id) => POLICY_DEFS[id])
              .filter((p) => p.branch === branch.id)
              .sort((a, b) => a.tier - b.tier);

            return (
              <div key={branch.id} className="flex flex-col">
                <div className="mb-2.5 pb-1.5 border-b border-[#f5f2eb]/12">
                  <div className="text-sm font-bold" style={{ color: branch.accentHex }}>
                    {branch.title}
                  </div>
                  <div className="text-[11px] text-[#f5f2eb]/55">{branch.subtitle}</div>
                </div>

                <div className="flex flex-col gap-0">
                  {nodes.map((node, idx) => {
                    const owned = faction.policies.includes(node.id);
                    const researching = faction.policyInProgress === node.id;
                    const prereqMet = !node.requires || faction.policies.includes(node.requires);
                    const afford =
                      faction.resources.funds >= node.cost.funds &&
                      faction.resources.materials >= node.cost.materials &&
                      faction.resources.goodwill >= node.cost.goodwill;
                    const canStart = !owned && !faction.policyInProgress && prereqMet && afford;
                    const isStudioUnlock = node.id === 'national_broadcast_studio';

                    return (
                      <div key={node.id} className="flex flex-col items-stretch">
                        {idx > 0 && (
                          <div className="flex justify-center py-0.5">
                            <div
                              className="h-3.5 w-px"
                              style={{
                                backgroundColor: owned || prereqMet ? branch.accentHex : 'rgba(245,242,235,0.2)',
                              }}
                            />
                          </div>
                        )}

                        <button
                          onClick={() => canStart && onSelectPolicy(node.id)}
                          disabled={!canStart}
                          className={`rounded-lg border p-3 text-left transition-colors ${
                            owned
                              ? 'border-[#7ce0a8]/60 bg-[#7ce0a8]/12 cursor-default'
                              : researching
                              ? 'border-[#6cb8ff] bg-[#6cb8ff]/16 cursor-default'
                              : canStart
                              ? 'border-[#f5f2eb]/25 bg-[#f5f2eb]/6 hover:border-[#f4c84d] hover:bg-[#f5f2eb]/12 cursor-pointer'
                              : 'border-[#f5f2eb]/10 bg-[#f5f2eb]/2 opacity-60 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#f5f2eb]/55">
                                <span>Tier {node.tier}</span>
                                {isStudioUnlock && (
                                  <span className="inline-flex items-center gap-0.5 text-[#ff8773]">
                                    · <Radio className="h-2.5 w-2.5" /> Building Unlock
                                  </span>
                                )}
                              </div>
                              <div className="text-sm font-bold text-[#f5f2eb] leading-snug">
                                {node.label}
                              </div>
                            </div>
                            {owned ? (
                              <span className="flex items-center gap-1 text-[11px] font-semibold text-[#7ce0a8] shrink-0">
                                <Check className="h-3.5 w-3.5" />
                                Enacted
                              </span>
                            ) : researching ? (
                              <span className="text-[11px] font-semibold text-[#6cb8ff] shrink-0">
                                Active
                              </span>
                            ) : !prereqMet ? (
                              <Lock className="h-3.5 w-3.5 text-[#f5f2eb]/40 shrink-0 mt-1" />
                            ) : null}
                          </div>

                          <p className="mt-1 text-xs leading-snug text-[#f5f2eb]/78">
                            {node.shortEffect}
                          </p>

                          {!owned && (
                            <div className="mt-2 flex items-center justify-between text-[11px] font-mono-num">
                              <span className="text-[#f4c84d]">
                                {node.cost.funds}F · {node.cost.materials}M · {node.cost.goodwill}GW
                              </span>
                              <span className="text-[#f5f2eb]/55">{node.researchSec}s</span>
                            </div>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Mutually Exclusive Constitutional Reform Charters */}
        <div className="mt-6 border-t border-[#f5f2eb]/14 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#f4c84d]">
                <Landmark className="h-4 w-4" />
                <span>Constitutional Reform Charters</span>
              </h3>
              <p className="text-[11px] text-[#f5f2eb]/62">
                Choose one permanent federal charter for this match · Mutually exclusive with trade-offs
              </p>
            </div>
            {faction.constitutionalReform && (
              <span className="text-xs font-semibold text-[#7ce0a8]">
                Charter Locked In
              </span>
            )}
            {!faction.constitutionalReform && faction.referendumCooldownSec > 0 && (
              <span className="font-mono-num text-xs text-[#ff9c86]">
                Cooldown {Math.ceil(faction.referendumCooldownSec)}s
              </span>
            )}
          </div>

          {/* Live National Referendum Voting & Lobbying Board */}
          {activeReferendum && (() => {
            const refDef = CONSTITUTIONAL_REFORM_DEFS[activeReferendum.reformId];
            const sponsor = factions.find((f) => f.id === activeReferendum.sponsorFactionId);
            const isSponsor = activeReferendum.sponsorFactionId === faction.id;
            const yesCount = Object.values(activeReferendum.votes).filter((v) => v === 'yes').length;
            const canAffordLobby =
              faction.resources.funds >= REFERENDUM_LOBBY_COST.funds &&
              faction.resources.goodwill >= REFERENDUM_LOBBY_COST.goodwill;
            const refPct =
              activeReferendum.totalSec > 0
                ? Math.min(100, Math.round(((activeReferendum.totalSec - activeReferendum.remainingSec) / activeReferendum.totalSec) * 100))
                : 0;

            return (
              <div className="mt-3 rounded-lg border border-[#f4c84d]/55 bg-[#f4c84d]/8 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Vote className="h-4 w-4 text-[#f4c84d]" />
                    <span className="font-bold text-[#f5f2eb]">
                      LIVE REFERENDUM: {refDef.label}
                    </span>
                    <span className="text-[#f5f2eb]/65">
                      by {sponsor?.name ?? 'Faction'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono-num text-xs">
                    <span className={yesCount >= activeReferendum.threshold ? 'text-[#7ce0a8] font-bold' : 'text-[#f4c84d] font-bold'}>
                      {yesCount}/{activeReferendum.threshold} YES needed
                    </span>
                    <span className="text-[#f5f2eb]/80">{Math.ceil(activeReferendum.remainingSec)}s left</span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f5f2eb]/14">
                  <div className="h-full bg-[#f4c84d] transition-all duration-150" style={{ width: `${refPct}%` }} />
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {provinces.map((p) => {
                    const vote = activeReferendum.votes[p.id] ?? 'undecided';
                    const isSponsorOwned = p.ownerFactionId === activeReferendum.sponsorFactionId;
                    const desiredStance: 'yes' | 'no' = isSponsor ? 'yes' : 'no';
                    const canLobby =
                      !(isSponsorOwned && desiredStance === 'no') &&
                      vote !== desiredStance &&
                      canAffordLobby;

                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded border border-[#f5f2eb]/14 bg-[#111820]/80 px-2.5 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#f5f2eb]">{p.name}</div>
                          <div
                            className={`text-[10px] font-medium uppercase ${
                              vote === 'yes'
                                ? 'text-[#7ce0a8]'
                                : vote === 'no'
                                ? 'text-[#ff8773]'
                                : 'text-[#f4c84d]'
                            }`}
                          >
                            {vote === 'undecided' ? (p.ownerFactionId ? 'Swing' : 'Neutral') : vote}
                          </div>
                        </div>
                        {canLobby && (
                          <button
                            onClick={() => onLobbyProvince(p.id, desiredStance)}
                            className={`shrink-0 rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                              desiredStance === 'yes'
                                ? 'bg-[#7ce0a8]/22 text-[#7ce0a8] hover:bg-[#7ce0a8]/35'
                                : 'bg-[#e84c3d]/22 text-[#ff9c86] hover:bg-[#e84c3d]/35'
                            }`}
                            title={`Spend ${REFERENDUM_LOBBY_COST.funds}F · ${REFERENDUM_LOBBY_COST.goodwill}GW`}
                          >
                            {desiredStance === 'yes' ? 'Lobby YES' : 'Oppose NO'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {CONSTITUTIONAL_REFORM_LIST.map((rid) => {
              const def = CONSTITUTIONAL_REFORM_DEFS[rid];
              const enacted = faction.constitutionalReform === rid;
              const ratifying = faction.reformInProgress === rid;
              const lockedOut =
                (faction.constitutionalReform !== null && !enacted) ||
                (faction.reformInProgress !== null && !ratifying) ||
                (activeReferendum !== null && !ratifying) ||
                faction.referendumCooldownSec > 0;
              const afford =
                faction.resources.funds >= def.cost.funds &&
                faction.resources.materials >= def.cost.materials &&
                faction.resources.goodwill >= def.cost.goodwill;
              const canRatify = !enacted && !ratifying && !lockedOut && afford;

              return (
                <button
                  key={rid}
                  onClick={() => canRatify && onSelectReform(rid)}
                  disabled={!canRatify}
                  className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition-colors ${
                    enacted
                      ? 'border-[#7ce0a8]/75 bg-[#7ce0a8]/14 cursor-default'
                      : ratifying
                      ? 'border-[#f4c84d] bg-[#f4c84d]/14 cursor-default'
                      : lockedOut
                      ? 'border-[#f5f2eb]/10 bg-[#f5f2eb]/2 opacity-45 cursor-not-allowed'
                      : canRatify
                      ? 'border-[#f5f2eb]/24 bg-[#f5f2eb]/6 hover:border-[#f4c84d] hover:bg-[#f5f2eb]/12 cursor-pointer'
                      : 'border-[#f5f2eb]/14 bg-[#f5f2eb]/3 opacity-70 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-medium" style={{ color: def.accentHex }}>
                          {def.subtitle}
                        </div>
                        <div className="text-sm font-bold text-[#f5f2eb] leading-snug">
                          {def.label}
                        </div>
                      </div>
                      {enacted ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#7ce0a8] shrink-0">
                          <Check className="h-3.5 w-3.5" />
                          Enacted
                        </span>
                      ) : ratifying ? (
                        <span className="font-mono-num text-[11px] font-semibold text-[#f4c84d] shrink-0">
                          {Math.ceil(faction.reformRemainingSec)}s
                        </span>
                      ) : lockedOut ? (
                        <Lock className="h-3.5 w-3.5 text-[#f5f2eb]/40 shrink-0 mt-1" />
                      ) : null}
                    </div>

                    <div className="mt-2 space-y-1.5 text-[11px] leading-snug">
                      <div className="text-[#7ce0a8]">
                        <span className="font-semibold">Bonus:</span> {def.bonusText}
                      </div>
                      <div className="text-[#ff9c86]">
                        <span className="font-semibold">Trade-off:</span> {def.tradeoffText}
                      </div>
                    </div>
                  </div>

                  {!enacted && (
                    <div className="mt-3 flex items-center justify-between border-t border-[#f5f2eb]/10 pt-2 text-[11px] font-mono-num">
                      <span className="text-[#f4c84d]">
                        {def.cost.funds}F · {def.cost.materials}M · {def.cost.goodwill}GW
                      </span>
                      <span className="text-[#f5f2eb]/55">{def.researchSec}s</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
