import React from 'react';
import { ARCHETYPES } from '../game/config';
import type { MatchSnapshot } from '../game/types';
import { FlagBadge } from './FlagBadge';

interface SummaryOverlayProps {
  snapshot: MatchSnapshot;
  selfFactionId: string;
  onRematch: () => void;
  onNextMission?: () => void;
  onExitMenu: () => void;
}

export const SummaryOverlay: React.FC<SummaryOverlayProps> = ({
  snapshot,
  selfFactionId,
  onRematch,
  onNextMission,
  onExitMenu,
}) => {
  const winner = snapshot.factions.find((f) => f.id === snapshot.winnerFactionId);
  const coalitionWinners =
    snapshot.winnerCoalitionIds && snapshot.winnerCoalitionIds.length > 1
      ? snapshot.factions.filter((f) => snapshot.winnerCoalitionIds!.includes(f.id))
      : [];
  const won =
    snapshot.winnerFactionId === selfFactionId ||
    Boolean(snapshot.winnerCoalitionIds?.includes(selfFactionId));
  const sorted = [...snapshot.factions].sort(
    (a, b) => b.provincesHeld - a.provincesHeld || b.seats - a.seats
  );

  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-[#111820]/70 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-[#f5f2eb]/20 bg-[#111820]/96 p-7 shadow-2xl">
        <div className="text-xs font-semibold text-[#f4c84d]">
          {won ? (coalitionWinners.length > 1 ? 'Coalition Mandate Secured' : 'Mandate Secured') : 'Campaign Concluded'}
        </div>
        <h2 className="font-display mt-1 text-3xl font-bold text-[#f5f2eb]">
          {coalitionWinners.length > 1
            ? `${coalitionWinners.map((w) => w.name).join(' + ')} win jointly`
            : winner
            ? `${winner.name} wins the Ballot`
            : 'Match Complete'}
        </h2>
        {coalitionWinners.length > 1 ? (
          <p className="mt-1 text-sm text-[#f5f2eb]/72">
            Joint-Ticket Coalition ·{' '}
            {coalitionWinners.reduce((s, w) => s + w.provincesHeld, 0)}/7 Provinces pooled ·{' '}
            <span className="font-mono-num">
              {coalitionWinners.reduce((s, w) => s + w.seats, 0)}
            </span>{' '}
            seats
          </p>
        ) : (
          winner && (
            <p className="mt-1 text-sm text-[#f5f2eb]/72">
              {ARCHETYPES[winner.archetypeId].title} · {winner.provincesHeld}/7 Provinces ·{' '}
              <span className="font-mono-num">{winner.seats}</span> seats
            </p>
          )
        )}

        <div className="mt-5 overflow-hidden rounded-lg border border-[#f5f2eb]/12">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5f2eb]/6 text-[#f5f2eb]/65">
              <tr>
                <th className="px-3 py-2 font-medium">Coalition</th>
                <th className="px-3 py-2 font-medium text-right">Provinces</th>
                <th className="px-3 py-2 font-medium text-right">Seats</th>
                <th className="px-3 py-2 font-medium text-right">Policies</th>
                <th className="px-3 py-2 font-medium text-right">Scandals</th>
                <th className="px-3 py-2 font-medium text-right">Debates</th>
                <th className="px-3 py-2 font-medium text-right">Speeches</th>
                <th className="px-3 py-2 font-medium text-right">Persuaded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f5f2eb]/8">
              {sorted.map((f) => (
                <tr key={f.id} className={f.id === selfFactionId ? 'bg-[#f5f2eb]/6' : ''}>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <FlagBadge design={f.flagDesign} fallbackColor={f.colorHex} width={24} height={15} />
                      <span className="font-semibold text-[#f5f2eb]">{f.name}</span>
                    </div>
                  </td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#f5f2eb]">{f.provincesHeld}/7</td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#f4c84d]">{f.seats}</td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#6cb8ff]">
                    {f.stats.policiesEnacted}
                  </td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#e8964a]">
                    {f.stats.scandalsContained}
                  </td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#f4c84d]">
                    {f.stats.debatesWon}
                  </td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#f5f2eb]/80">
                    {f.stats.speechesDelivered}
                  </td>
                  <td className="font-mono-num px-3 py-2.5 text-right text-[#7ce0a8]">
                    {f.stats.votersPersuaded}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            onClick={onExitMenu}
            className="rounded-md border border-[#f5f2eb]/20 px-4 py-2.5 text-xs font-semibold text-[#f5f2eb]/85 hover:bg-[#f5f2eb]/10 cursor-pointer"
          >
            Main Menu
          </button>
          <button
            onClick={onRematch}
            className="rounded-md bg-[#f5f2eb]/14 px-4 py-2.5 text-xs font-semibold text-[#f5f2eb] hover:bg-[#f5f2eb]/22 cursor-pointer"
          >
            Play Again
          </button>
          {onNextMission && won && (
            <button
              onClick={onNextMission}
              className="rounded-md bg-[#d14b34] px-5 py-2.5 text-xs font-semibold text-[#f5f2eb] hover:bg-[#b83f2a] cursor-pointer"
            >
              Next Mission
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
