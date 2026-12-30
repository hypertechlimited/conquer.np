import { Shuffle } from 'lucide-react';
import type { FlagDesign } from '../game/types';
import {
  FLAG_ACCENT_SWATCHES,
  FLAG_PATTERNS,
  FLAG_PRIMARY_SWATCHES,
  PARTY_SYMBOLS,
} from '../game/flags';
import { FlagBadge } from './FlagBadge';

interface FlagCustomizerProps {
  value: FlagDesign;
  onChange: (next: FlagDesign) => void;
  compact?: boolean;
}

export function FlagCustomizer({ value, onChange, compact = false }: FlagCustomizerProps) {
  const randomize = () => {
    const primaryHex = FLAG_PRIMARY_SWATCHES[Math.floor(Math.random() * FLAG_PRIMARY_SWATCHES.length)];
    const accentCandidates = FLAG_ACCENT_SWATCHES.filter((c) => c.toLowerCase() !== primaryHex.toLowerCase());
    const accentHex = accentCandidates[Math.floor(Math.random() * accentCandidates.length)] ?? '#f4c84d';
    const pattern = FLAG_PATTERNS[Math.floor(Math.random() * FLAG_PATTERNS.length)].id;
    const symbol = PARTY_SYMBOLS[Math.floor(Math.random() * PARTY_SYMBOLS.length)].id;
    onChange({ primaryHex, accentHex, pattern, symbol });
  };

  return (
    <div className={`rounded-lg border border-white/15 bg-[#121a22] ${compact ? 'p-3' : 'p-4'}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f4c84d]">
            Faction Flag & Party Symbol
          </div>
          {!compact && (
            <div className="text-[12px] text-[#b4c2d0]">
              Flies on your HQ, Banner Brigade, Campaign Jeeps & captured hubs
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={randomize}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded border border-white/20 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#e6edf4] transition hover:border-[#f4c84d]/60 hover:text-[#f4c84d]"
        >
          <Shuffle className="h-3.5 w-3.5" />
          Shuffle
        </button>
      </div>

      <div className={`flex ${compact ? 'flex-col gap-3 sm:flex-row sm:items-center' : 'flex-col gap-4 md:flex-row md:items-start'}`}>
        <div className="flex flex-col items-center gap-1.5 rounded border border-white/10 bg-[#0c1218] p-2.5">
          <FlagBadge design={value} width={compact ? 112 : 144} height={compact ? 70 : 90} />
          <div className="text-[10px] uppercase tracking-[0.14em] text-[#8ea0b2]">
            {value.pattern} · {PARTY_SYMBOLS.find((s) => s.id === value.symbol)?.label}
          </div>
        </div>

        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9fb0c2]">
                Field Color
              </div>
              <div className="flex items-center gap-1.5">
                {FLAG_PRIMARY_SWATCHES.map((hex) => {
                  const active = value.primaryHex.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChange({ ...value, primaryHex: hex })}
                      aria-label={`Primary color ${hex}`}
                      className={`h-6 w-6 cursor-pointer rounded border-2 transition ${
                        active ? 'scale-110 border-[#f4c84d]' : 'border-white/20 hover:border-white/60'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9fb0c2]">
                Symbol & Trim
              </div>
              <div className="flex items-center gap-1.5">
                {FLAG_ACCENT_SWATCHES.map((hex) => {
                  const active = value.accentHex.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChange({ ...value, accentHex: hex })}
                      aria-label={`Accent color ${hex}`}
                      className={`h-6 w-6 cursor-pointer rounded border-2 transition ${
                        active ? 'scale-110 border-[#f4c84d]' : 'border-white/20 hover:border-white/60'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9fb0c2]">
              Banner Pattern
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FLAG_PATTERNS.map((p) => {
                const active = value.pattern === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ ...value, pattern: p.id })}
                    className={`cursor-pointer whitespace-nowrap rounded border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#f4c84d] bg-[#f4c84d]/15 text-[#f4c84d]'
                        : 'border-white/15 bg-white/5 text-[#cbd5e1] hover:border-white/35'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9fb0c2]">
              Party Symbol
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PARTY_SYMBOLS.map((s) => {
                const active = value.symbol === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange({ ...value, symbol: s.id })}
                    className={`cursor-pointer whitespace-nowrap rounded border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#f4c84d] bg-[#f4c84d]/15 text-[#f4c84d]'
                        : 'border-white/15 bg-white/5 text-[#cbd5e1] hover:border-white/35'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
