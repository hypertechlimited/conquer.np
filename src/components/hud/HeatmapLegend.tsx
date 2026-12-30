import React from 'react';
import { WEATHER_INFO } from '../../game/config';
import type { HeatmapLens, WeatherType } from '../../game/types';

interface HeatmapLegendProps {
  heatmapLens: HeatmapLens;
  weather: WeatherType;
  onSetHeatmapLens: (lens: HeatmapLens) => void;
}

const LENSES: { id: HeatmapLens; label: string }[] = [
  { id: 'sentiment', label: 'Sentiment' },
  { id: 'turnout', label: 'Turnout' },
  { id: 'weather', label: 'Weather' },
  { id: 'logistics', label: 'Supply' },
];

export const HeatmapLegend: React.FC<HeatmapLegendProps> = ({
  heatmapLens,
  weather,
  onSetHeatmapLens,
}) => {
  if (heatmapLens === 'off') return null;

  const wInfo = WEATHER_INFO[weather];

  return (
    <div className="pointer-events-auto absolute bottom-4 right-4 z-10 w-64 rounded-lg border border-[#f5f2eb]/16 bg-[#111820]/94 p-3 shadow-xl">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[#f5f2eb]">Map overlay</span>
        <button
          onClick={() => onSetHeatmapLens('off')}
          className="text-[10px] font-medium text-[#f5f2eb]/55 hover:text-[#f5f2eb] cursor-pointer"
        >
          Close (M)
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1 text-[10px]">
        {LENSES.map((lens) => (
          <button
            key={lens.id}
            onClick={() => onSetHeatmapLens(lens.id)}
            className={`rounded py-1 font-medium whitespace-nowrap cursor-pointer transition-colors ${
              heatmapLens === lens.id
                ? 'bg-[#f4c84d] text-[#111820]'
                : 'bg-[#f5f2eb]/8 text-[#f5f2eb]/80 hover:bg-[#f5f2eb]/16'
            }`}
          >
            {lens.label}
          </button>
        ))}
      </div>

      <div className="mt-2.5 space-y-1 text-[10px] text-[#f5f2eb]/75">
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
              <span>Low turnout</span>
              <span>Peak surge</span>
            </div>
          </>
        )}
        {heatmapLens === 'weather' && (
          <div className="leading-snug">
            <span className="font-semibold" style={{ color: wInfo.colorHex }}>
              {wInfo.label}:
            </span>{' '}
            {wInfo.effect}
          </div>
        )}
        {heatmapLens === 'logistics' && (
          <>
            <div className="h-2 w-full rounded bg-gradient-to-r from-[#e84c3d] via-[#f4c84d] to-[#40d17e]" />
            <div className="flex justify-between">
              <span>Cut off</span>
              <span>Low</span>
              <span>Stocked</span>
            </div>
            <p className="text-[10px] leading-snug text-[#f5f2eb]/60">
              Watchpost intel rings, foxhole cover rings, and live convoy routes.
            </p>
          </>
        )}
      </div>
    </div>
  );
};
