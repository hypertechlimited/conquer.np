import { MessageSquareQuote, ShieldCheck, Sparkles, Tv } from 'lucide-react';
import type { ActiveTownHall, DebateChoiceStyle } from '../game/types';

interface TownHallDebateModalProps {
  debate: ActiveTownHall;
  elapsedSec: number;
  playerName: string;
  playerColorHex: string;
  onAnswer: (debateId: string, style: DebateChoiceStyle) => void;
}

const STYLE_META: Record<DebateChoiceStyle, { badge: string; accent: string; Icon: typeof Sparkles }> = {
  facts: { badge: 'Policy Facts', accent: '#6cb8ff', Icon: ShieldCheck },
  wit: { badge: 'Sharp Wit', accent: '#f4c84d', Icon: Sparkles },
  promise: { badge: 'Bold Pledge', accent: '#7ce0a8', Icon: MessageSquareQuote },
};

export function TownHallDebateModal({
  debate,
  elapsedSec,
  playerName,
  playerColorHex,
  onAnswer,
}: TownHallDebateModalProps) {
  const remaining = Math.max(0, Math.ceil(debate.expiresAtSec - elapsedSec));
  const total = Math.max(1, debate.playerEnthusiasm + debate.rivalEnthusiasm);
  const playerPct = Math.round((debate.playerEnthusiasm / total) * 100);

  return (
    <div className="pointer-events-auto fixed bottom-40 left-1/2 z-40 w-[min(94vw,680px)] -translate-x-1/2 rounded-xl border border-[#f4c84d]/55 bg-[#111922] p-4 shadow-2xl">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-[#c93f32] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white">
            <Tv className="h-3 w-3" />
            Live Town Hall
          </span>
          <span className="text-[12px] font-semibold text-[#f5f2eb]">{debate.provinceName}</span>
          <span className="font-mono-num text-[11px] text-[#9fb0c2]">
            Round {debate.round}/{debate.totalRounds}
          </span>
        </div>
        <div className="font-mono-num text-[12px] font-semibold text-[#f4c84d]">
          {remaining}s left
        </div>
      </div>

      {/* Enthusiasm meter */}
      <div className="mb-3">
        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
          <span style={{ color: playerColorHex }}>
            {playerName} · <span className="font-mono-num">{Math.round(debate.playerEnthusiasm)}</span>
          </span>
          <span className="text-[10px] uppercase tracking-[0.14em] text-[#9fb0c2]">Crowd Enthusiasm</span>
          <span style={{ color: debate.rivalColorHex }}>
            <span className="font-mono-num">{Math.round(debate.rivalEnthusiasm)}</span> · {debate.rivalName}
          </span>
        </div>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-black/50">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${playerPct}%`, backgroundColor: playerColorHex }}
          />
          <div
            className="h-full flex-1 transition-all duration-300"
            style={{ backgroundColor: debate.rivalColorHex }}
          />
        </div>
      </div>

      {debate.lastFeedback && (
        <div className="mb-2.5 rounded border border-white/10 bg-[#192431] px-2.5 py-1.5 text-[12px] text-[#d8e3ee]">
          {debate.lastFeedback}
        </div>
      )}

      <div className="mb-3 text-[13px] font-medium leading-snug text-[#f5f2eb]">
        {debate.question}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {debate.options.map((opt) => {
          const meta = STYLE_META[opt.style];
          const Icon = meta.Icon;
          return (
            <button
              key={opt.style}
              type="button"
              onClick={() => onAnswer(debate.id, opt.style)}
              className="group flex cursor-pointer flex-col items-start rounded-lg border border-white/15 bg-[#17222e] p-2.5 text-left transition hover:border-[#f4c84d]/75 hover:bg-[#1e2c3b]"
            >
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: meta.accent }}>
                <Icon className="h-3.5 w-3.5" />
                {meta.badge}
              </div>
              <div className="mb-1 text-[12px] font-semibold text-[#f5f2eb] group-hover:text-[#f4c84d]">
                {opt.label}
              </div>
              <div className="text-[11px] leading-snug text-[#a9b9ca]">
                &ldquo;{opt.retort}&rdquo;
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
