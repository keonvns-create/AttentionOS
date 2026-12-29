// Sports screens: lines ticking on a board, a pick lighting up when the books agree, a parlay slip filling in.

import { at, Check, CELL, EDGE, INK, LILAC, PINK, type SceneProps } from "./bits";

export function LineWatch({ tint }: SceneProps) {
  const rows = [0, 1, 2, 3, 4];
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      {rows.map((i) => {
        const y = 8.4 + i * 8;
        return (
          <g key={i}>
            <rect x={8} y={y} width={18} height={2.4} rx={1.2} fill={LILAC} opacity={0.6} />
            <rect className="i-pop" style={at(0.08 + i * 0.1)} x={31} y={y - 1} width={14} height={4.4} rx={1.2} fill={CELL} stroke={EDGE} strokeWidth={0.4} />
            <rect className="i-pop" style={at(0.14 + i * 0.1)} x={49} y={y - 1} width={14} height={4.4} rx={1.2} fill={i === 1 ? tint : CELL} stroke={i === 1 ? "none" : EDGE} strokeWidth={0.4} />
          </g>
        );
      })}
    </g>
  );
}

export function EdgeFinder({ tint }: SceneProps) {
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      <path d="M8,42 H64" stroke={EDGE} strokeWidth={0.6} />
      <path d="M8,30 H64" stroke={PINK} strokeWidth={0.7} strokeDasharray="2 2" opacity={0.8} />
      {[22, 14, 26, 9, 31, 18].map((h, i) => (
        <rect key={i} className="i-grow" style={at(0.06 + i * 0.08, 0.12)} x={10 + i * 9} y={42 - h} width={5.6} height={h} rx={1} fill={42 - h < 30 ? tint : CELL} />
      ))}
      <Check cx={60} cy={11} r={3.4} d={0.78} />
    </g>
  );
}

export function ParlayBuilder({ tint }: SceneProps) {
  return (
    <g>
      <rect x={10} y={3} width={52} height={46} rx={2.6} fill="#f4eeff" />
      <rect x={10} y={3} width={52} height={7} rx={2.6} fill={tint} />
      {[0, 1, 2].map((i) => (
        <g key={i} className="i-pop" style={at(0.12 + i * 0.18)}>
          <circle cx={17} cy={17 + i * 9} r={2.4} fill={tint} />
          <rect x={22} y={15.8 + i * 9} width={i === 2 ? 22 : 30} height={2.4} rx={1.2} fill={INK} opacity={0.85} />
        </g>
      ))}
      <rect className="i-grow" style={at(0.72, 0.12)} x={16} y={42} width={40} height={4} rx={2} fill={PINK} />
    </g>
  );
}
