import type { FlagDesign, PartySymbol } from '../game/types';
import { DEFAULT_FLAG_DESIGN } from '../game/flags';

interface FlagBadgeProps {
  design?: FlagDesign;
  fallbackColor?: string;
  width?: number;
  height?: number;
  className?: string;
}

function renderSymbolSvg(symbol: PartySymbol, cx: number, cy: number, r: number, color: string) {
  const sw = Math.max(2, r * 0.14);
  switch (symbol) {
    case 'sun':
      return (
        <g transform={`translate(${cx},${cy})`} fill={color} stroke={color} strokeWidth={sw}>
          <circle cx={0} cy={0} r={r * 0.48} stroke="none" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={Math.cos(a) * r * 0.6}
                y1={Math.sin(a) * r * 0.6}
                x2={Math.cos(a) * r * 0.98}
                y2={Math.sin(a) * r * 0.98}
              />
            );
          })}
        </g>
      );
    case 'mountain':
      return (
        <polygon
          transform={`translate(${cx},${cy})`}
          fill={color}
          points={`${-r * 0.9},${r * 0.65} ${-r * 0.18},${-r * 0.72} ${r * 0.22},${r * 0.05} ${r * 0.48},${-r * 0.45} ${r * 0.95},${r * 0.65}`}
        />
      );
    case 'diamond':
      return (
        <polygon
          transform={`translate(${cx},${cy})`}
          fill={color}
          points={`0,${-r * 0.85} ${r * 0.7},0 0,${r * 0.85} ${-r * 0.7},0`}
        />
      );
    case 'lotus':
      return (
        <g transform={`translate(${cx},${cy})`} fill={color}>
          {[-37, 0, 37].map((deg) => (
            <ellipse key={deg} cx={0} cy={-r * 0.15} rx={r * 0.28} ry={r * 0.62} transform={`rotate(${deg})`} />
          ))}
          <rect x={-r * 0.62} y={r * 0.42} width={r * 1.24} height={r * 0.16} />
        </g>
      );
    case 'kettle':
      return (
        <g transform={`translate(${cx},${cy})`} fill={color} stroke={color} strokeWidth={sw}>
          <circle cx={0} cy={r * 0.12} r={r * 0.5} stroke="none" />
          <rect x={-r * 0.26} y={-r * 0.55} width={r * 0.52} height={r * 0.22} stroke="none" />
          <line x1={r * 0.42} y1={r * 0.05} x2={r * 0.9} y2={-r * 0.25} />
          <path
            d={`M ${-r * 0.46} ${r * 0.34} A ${r * 0.26} ${r * 0.26} 0 1 1 ${-r * 0.46} ${-r * 0.18}`}
            fill="none"
          />
        </g>
      );
    case 'megaphone':
      return (
        <g transform={`translate(${cx},${cy})`} fill={color} stroke={color} strokeWidth={sw}>
          <polygon
            stroke="none"
            points={`${-r * 0.75},${-r * 0.18} ${r * 0.45},${-r * 0.68} ${r * 0.45},${r * 0.52} ${-r * 0.75},${r * 0.18}`}
          />
          <rect x={-r * 0.6} y={r * 0.15} width={r * 0.22} height={r * 0.58} stroke="none" />
          <path
            d={`M ${r * 0.65 + Math.cos(-0.7) * r * 0.28} ${-r * 0.06 + Math.sin(-0.7) * r * 0.28} A ${r * 0.28} ${r * 0.28} 0 0 1 ${r * 0.65 + Math.cos(0.7) * r * 0.28} ${-r * 0.06 + Math.sin(0.7) * r * 0.28}`}
            fill="none"
          />
        </g>
      );
    case 'drum':
      return (
        <g transform={`translate(${cx},${cy})`}>
          <ellipse cx={0} cy={0} rx={r * 0.78} ry={r * 0.44} fill={color} />
          <rect x={-r * 0.35} y={-r * 0.42} width={r * 0.1} height={r * 0.84} fill="#111820" />
          <rect x={r * 0.25} y={-r * 0.42} width={r * 0.1} height={r * 0.84} fill="#111820" />
        </g>
      );
    case 'marigold':
      return (
        <g transform={`translate(${cx},${cy})`} fill={color}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const a = (i / 8) * Math.PI * 2;
            return <circle key={i} cx={Math.cos(a) * r * 0.48} cy={Math.sin(a) * r * 0.48} r={r * 0.28} />;
          })}
        </g>
      );
  }
}

export function FlagBadge({
  design,
  fallbackColor,
  width = 32,
  height = 20,
  className = '',
}: FlagBadgeProps) {
  const effective: FlagDesign = design ?? {
    ...DEFAULT_FLAG_DESIGN,
    primaryHex: fallbackColor ?? DEFAULT_FLAG_DESIGN.primaryHex,
  };
  const w = 256;
  const h = 160;
  const cx = effective.pattern === 'chevron' ? w * 0.22 : w * 0.44;
  const cy = effective.pattern === 'bicolor' ? h * 0.36 : h * 0.5;
  const symColor =
    effective.pattern === 'chevron' || effective.pattern === 'tricolor' ? effective.primaryHex : effective.accentHex;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${w} ${h}`}
      className={`shrink-0 rounded-[2px] border border-white/25 ${className}`}
      aria-label="Party flag"
    >
      <rect width={w} height={h} fill={effective.primaryHex} />
      {effective.pattern === 'bicolor' && (
        <rect x={0} y={h * 0.52} width={w} height={h * 0.48} fill={effective.accentHex} />
      )}
      {effective.pattern === 'tricolor' && (
        <>
          <rect x={0} y={h * 0.33} width={w} height={h * 0.34} fill={effective.accentHex} />
          <rect x={0} y={h * 0.67} width={w} height={h * 0.33} fill="#141d26" />
        </>
      )}
      {effective.pattern === 'stripes' && (
        <>
          {[1, 3, 5].map((i) => (
            <rect key={i} x={0} y={(i * h) / 6} width={w} height={h / 6} fill={effective.accentHex} />
          ))}
          <circle cx={cx} cy={cy} r={42} fill={effective.primaryHex} />
        </>
      )}
      {effective.pattern === 'chevron' && (
        <polygon points={`0,0 ${w * 0.52},${h * 0.5} 0,${h}`} fill={effective.accentHex} />
      )}
      {effective.pattern === 'pennant' && (
        <rect
          x={7}
          y={7}
          width={w - 14}
          height={h - 14}
          fill="none"
          stroke={effective.accentHex}
          strokeWidth={14}
        />
      )}
      {renderSymbolSvg(effective.symbol, cx, cy, 34, symColor)}
    </svg>
  );
}
