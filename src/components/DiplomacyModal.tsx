import React from 'react';
import { X, Handshake, ShieldCheck, ArrowLeftRight, AlertTriangle } from 'lucide-react';
import {
  ARCHETYPES,
  BREAK_TREATY_PENALTY_GW,
  TRADE_FUNDS_AMOUNT,
  TRADE_GOODWILL_AMOUNT,
} from '../game/config';
import type { CommandPayload, MatchSnapshot } from '../game/types';
import { FlagBadge } from './FlagBadge';

interface DiplomacyModalProps {
  snapshot: MatchSnapshot;
  selfFactionId: string;
  onCommand: (cmd: CommandPayload) => void;
  onClose: () => void;
}

function attitudeLabel(trust: number, treatyType?: 'nap' | 'coalition'): { label: string; color: string } {
  if (treatyType === 'coalition') return { label: 'Coalition Ally', color: '#7ce0a8' };
  if (treatyType === 'nap') return { label: 'Pact Partner', color: '#6cb8ff' };
  if (trust >= 30) return { label: 'Friendly', color: '#7ce0a8' };
  if (trust >= -5) return { label: 'Open', color: '#f4c84d' };
  if (trust >= -35) return { label: 'Wary', color: '#e8964a' };
  return { label: 'Hostile', color: '#e84c3d' };
}

export const DiplomacyModal: React.FC<DiplomacyModalProps> = ({
  snapshot,
  selfFactionId,
  onCommand,
  onClose,
}) => {
  const self = snapshot.factions.find((f) => f.id === selfFactionId);
  if (!self) return null;

  const rivals = snapshot.factions.filter((f) => f.id !== selfFactionId && !f.defeated);
  const incoming = snapshot.proposals.filter((p) => p.toFactionId === selfFactionId);
  const activeTreaties = snapshot.treaties.filter(
    (t) => t.factionA === selfFactionId || t.factionB === selfFactionId
  );

  const hasNap = activeTreaties.some((t) => t.type === 'nap');
  const hasCoalition = activeTreaties.some((t) => t.type === 'coalition');

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#0b1117]/68 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-xl border border-[#f5f2eb]/18 bg-[#111820]/96 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5f2eb]/12 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f5f2eb]">
              Coalition &amp; Treaty Diplomacy
            </h2>
            <p className="mt-0.5 text-xs text-[#f5f2eb]/65">
              Sign non-aggression pacts (+15% Funds), trade influence, or form Joint-Ticket Coalitions (+20% Goodwill &amp; shared victory target).
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 text-xs font-mono-num">
              <span className="text-[#f4c84d]">{Math.floor(self.resources.funds)}F</span>
              <span className="text-[#7ce0a8]">{Math.floor(self.resources.goodwill)}G</span>
            </div>
            <button
              onClick={onClose}
              className="rounded p-1.5 text-[#f5f2eb]/75 hover:bg-[#f5f2eb]/12 hover:text-[#f5f2eb] cursor-pointer"
              title="Close (C or Esc)"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Active Dividend Summary */}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#f5f2eb]/78">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className={`h-4 w-4 ${hasNap ? 'text-[#6cb8ff]' : 'text-[#f5f2eb]/30'}`} />
            <span className={hasNap ? 'text-[#6cb8ff] font-medium' : ''}>
              Peace Dividend: {hasNap ? 'Active (+15% Funds)' : 'Sign a NAP to activate'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Handshake className={`h-4 w-4 ${hasCoalition ? 'text-[#7ce0a8]' : 'text-[#f5f2eb]/30'}`} />
            <span className={hasCoalition ? 'text-[#7ce0a8] font-medium' : ''}>
              Joint Ticket: {hasCoalition ? 'Active (+20% Goodwill · Pooled Provinces)' : 'Form a Coalition'}
            </span>
          </div>
        </div>

        {/* Incoming Proposals */}
        {incoming.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 text-xs font-semibold text-[#f4c84d]">
              Incoming Proposals ({incoming.length})
            </div>
            <div className="flex flex-col gap-2">
              {incoming.map((pr) => {
                const sender = snapshot.factions.find((f) => f.id === pr.fromFactionId);
                if (!sender) return null;
                const left = Math.max(0, Math.ceil(pr.expiresAtSec - snapshot.elapsedSec));
                return (
                  <div
                    key={pr.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#f4c84d]/45 bg-[#f4c84d]/10 px-4 py-3"
                  >
                    <div className="flex items-center gap-2.5 text-xs">
                      <FlagBadge design={sender.flagDesign} fallbackColor={sender.colorHex} width={26} height={16} />
                      <div>
                        <span className="font-bold text-[#f5f2eb]">{sender.name}</span>{' '}
                        <span className="text-[#f5f2eb]/80">
                          offers a{' '}
                          <span className="font-semibold text-[#f4c84d]">
                            {pr.type === 'coalition' ? 'Joint-Ticket Coalition' : '60s Non-Aggression Pact'}
                          </span>
                        </span>
                        <span className="ml-2 font-mono-num text-[11px] text-[#f5f2eb]/55">{left}s</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          onCommand({
                            kind: 'diplomacy_respond',
                            factionId: selfFactionId,
                            proposalId: pr.id,
                            accept: false,
                          })
                        }
                        className="rounded border border-[#f5f2eb]/20 px-3 py-1 text-xs font-medium text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/10 cursor-pointer"
                      >
                        Decline
                      </button>
                      <button
                        onClick={() =>
                          onCommand({
                            kind: 'diplomacy_respond',
                            factionId: selfFactionId,
                            proposalId: pr.id,
                            accept: true,
                          })
                        }
                        className="rounded bg-[#2a9d7f] px-3 py-1 text-xs font-semibold text-[#f5f2eb] hover:bg-[#24866c] cursor-pointer"
                      >
                        Accept
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Rival Factions Roster & Actions */}
        <div className="mt-5 flex flex-col gap-3">
          {rivals.length === 0 ? (
            <div className="rounded-lg border border-[#f5f2eb]/12 bg-[#f5f2eb]/4 p-6 text-center text-xs text-[#f5f2eb]/65">
              No active rival factions remain in this match.
            </div>
          ) : (
            rivals.map((rival) => {
              const treaty = activeTreaties.find(
                (t) => t.factionA === rival.id || t.factionB === rival.id
              );
              const pendingOut = snapshot.proposals.find(
                (p) => p.fromFactionId === selfFactionId && p.toFactionId === rival.id
              );
              const trust = self.trustMap[rival.id] ?? 0;
              const att = attitudeLabel(trust, treaty?.type);
              const tradeCd = Math.ceil(self.tradeCooldownMap[rival.id] ?? 0);
              const canTradeFtoG =
                tradeCd <= 0 &&
                self.resources.funds >= TRADE_FUNDS_AMOUNT &&
                rival.resources.goodwill >= TRADE_GOODWILL_AMOUNT;
              const canTradeGtoF =
                tradeCd <= 0 &&
                self.resources.goodwill >= TRADE_GOODWILL_AMOUNT &&
                rival.resources.funds >= TRADE_FUNDS_AMOUNT;
              const treatyRemain =
                treaty?.expiresAtSec != null
                  ? Math.max(0, Math.ceil(treaty.expiresAtSec - snapshot.elapsedSec))
                  : null;

              return (
                <div
                  key={rival.id}
                  className="rounded-lg border border-[#f5f2eb]/14 bg-[#f5f2eb]/4 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <FlagBadge design={rival.flagDesign} fallbackColor={rival.colorHex} width={30} height={19} />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-[#f5f2eb]">
                            {rival.name}
                          </span>
                          <span className="text-[11px] font-medium" style={{ color: att.color }}>
                            {att.label}
                          </span>
                          {treatyRemain !== null && (
                            <span className="font-mono-num text-[10px] text-[#6cb8ff]">
                              {treatyRemain}s left
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#f5f2eb]/60">
                          {ARCHETYPES[rival.archetypeId].title} ·{' '}
                          <span className="font-mono-num">{rival.provincesHeld}/7</span> Provinces ·{' '}
                          <span className="font-mono-num">{rival.seats}</span> seats · Trust{' '}
                          <span className="font-mono-num" style={{ color: att.color }}>
                            {trust > 0 ? `+${trust}` : trust}
                          </span>
                        </div>
                        <div
                          className="relative mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-[#f5f2eb]/12"
                          title={`Trust rating: ${trust} (-100 hostile to +100 allied)`}
                        >
                          <div className="absolute left-1/2 top-0 h-full w-px bg-[#f5f2eb]/35" />
                          <div
                            className="absolute top-0 h-full transition-all duration-200"
                            style={{
                              left: trust >= 0 ? '50%' : `${50 + Math.max(-50, trust * 0.5)}%`,
                              width: `${Math.min(50, Math.abs(trust) * 0.5)}%`,
                              backgroundColor: att.color,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!treaty && !pendingOut && (
                        <button
                          onClick={() =>
                            onCommand({
                              kind: 'diplomacy_propose',
                              factionId: selfFactionId,
                              targetFactionId: rival.id,
                              treatyType: 'nap',
                            })
                          }
                          className="rounded border border-[#6cb8ff]/45 bg-[#6cb8ff]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#6cb8ff] hover:bg-[#6cb8ff]/24 whitespace-nowrap cursor-pointer"
                        >
                          Offer Pact
                        </button>
                      )}

                      {treaty?.type !== 'coalition' && !pendingOut && (
                        <button
                          onClick={() =>
                            onCommand({
                              kind: 'diplomacy_propose',
                              factionId: selfFactionId,
                              targetFactionId: rival.id,
                              treatyType: 'coalition',
                            })
                          }
                          className="rounded border border-[#7ce0a8]/45 bg-[#7ce0a8]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#7ce0a8] hover:bg-[#7ce0a8]/24 whitespace-nowrap cursor-pointer"
                        >
                          Joint Coalition
                        </button>
                      )}

                      {pendingOut && (
                        <span className="px-2 py-1 text-[11px] text-[#f4c84d] whitespace-nowrap">
                          {pendingOut.type === 'coalition' ? 'Coalition' : 'Pact'} offered...
                        </span>
                      )}

                      <button
                        onClick={() =>
                          onCommand({
                            kind: 'diplomacy_trade',
                            factionId: selfFactionId,
                            targetFactionId: rival.id,
                            direction: 'funds_to_goodwill',
                          })
                        }
                        disabled={!canTradeFtoG}
                        className="flex items-center gap-1 rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/6 px-2.5 py-1.5 text-[11px] font-medium text-[#f5f2eb] hover:bg-[#f5f2eb]/14 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        title={
                          tradeCd > 0
                            ? `Cooldown ${tradeCd}s`
                            : `Send ${TRADE_FUNDS_AMOUNT}F to receive ${TRADE_GOODWILL_AMOUNT}G`
                        }
                      >
                        <ArrowLeftRight className="h-3 w-3 text-[#f4c84d]" />
                        <span className="font-mono-num">
                          {TRADE_FUNDS_AMOUNT}F→{TRADE_GOODWILL_AMOUNT}G
                        </span>
                      </button>

                      <button
                        onClick={() =>
                          onCommand({
                            kind: 'diplomacy_trade',
                            factionId: selfFactionId,
                            targetFactionId: rival.id,
                            direction: 'goodwill_to_funds',
                          })
                        }
                        disabled={!canTradeGtoF}
                        className="flex items-center gap-1 rounded border border-[#f5f2eb]/16 bg-[#f5f2eb]/6 px-2.5 py-1.5 text-[11px] font-medium text-[#f5f2eb] hover:bg-[#f5f2eb]/14 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        title={
                          tradeCd > 0
                            ? `Cooldown ${tradeCd}s`
                            : `Send ${TRADE_GOODWILL_AMOUNT}G to receive ${TRADE_FUNDS_AMOUNT}F`
                        }
                      >
                        <ArrowLeftRight className="h-3 w-3 text-[#7ce0a8]" />
                        <span className="font-mono-num">
                          {TRADE_GOODWILL_AMOUNT}G→{TRADE_FUNDS_AMOUNT}F
                        </span>
                      </button>

                      {treaty && (
                        <button
                          onClick={() =>
                            onCommand({
                              kind: 'diplomacy_break',
                              factionId: selfFactionId,
                              treatyId: treaty.id,
                            })
                          }
                          className="flex items-center gap-1 rounded border border-[#e84c3d]/45 bg-[#e84c3d]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#e84c3d] hover:bg-[#e84c3d]/24 whitespace-nowrap cursor-pointer"
                          title={`Costs ${BREAK_TREATY_PENALTY_GW} Goodwill and drops trust sharply`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          <span>Break</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
