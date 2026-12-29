// Marketing screens: products being picked, post ideas stacking up, a promo email being written.

import { at, Bubble, Check, CELL, EDGE, INK, LILAC, Lines, PINK, Star, type SceneProps } from "./bits";

export function ProductPicks({ tint }: SceneProps) {
  return (
    <g>
      {[0, 1, 2].map((i) => {
        const x = 5 + i * 21.6;
        const picked = i === 1;
        return (
          <g key={i} className="i-pop" style={at(0.04 + i * 0.14)}>
            <rect x={x} y={8} width={18} height={30} rx={2.4} fill={picked ? "#f4eeff" : "#1d1236"} stroke={picked ? tint : EDGE} strokeWidth={picked ? 1.4 : 0.8} />
            <rect x={x + 3} y={11} width={12} height={12} rx={1.6} fill={picked ? tint : CELL} />
            <rect x={x + 3} y={26.5} width={12} height={2} rx={1} fill={picked ? "#6d5b96" : LILAC} opacity={picked ? 1 : 0.5} />
            <rect x={x + 5} y={31} width={8} height={2.4} rx={1.2} fill={picked ? PINK : CELL} />
          </g>
        );
      })}
      <g className="i-pop" style={at(0.62)}>
        <Star cx={39} cy={6.4} s={1.1} fill={tint} />
      </g>
      <Check cx={36} cy={45} r={3.4} d={0.8} />
    </g>
  );
}

export function PostIdeas({ tint }: SceneProps) {
  return (
    <g>
      {[0, 1, 2].map((i) => {
        const y = 5 + i * 14.6;
        return (
          <g key={i} className="i-pop" style={at(0.06 + i * 0.2)}>
            <rect x={6} y={y} width={60} height={11.4} rx={2.2} fill="#1d1236" stroke={EDGE} strokeWidth={0.7} />
            <rect x={8.6} y={y + 2.2} width={7} height={7} rx={1.4} fill={i === 2 ? tint : CELL} />
            <rect x={19} y={y + 2.8} width={i === 1 ? 30 : 38} height={2} rx={1} fill={INK} opacity={0.9} />
            <rect x={19} y={y + 6.6} width={22} height={2} rx={1} fill={LILAC} opacity={0.55} />
            {i === 2 ? <rect className="i-grow" style={at(0.72, 0.12)} x={52} y={y + 3} width={11} height={5.4} rx={2.7} fill={PINK} /> : null}
          </g>
        );
      })}
    </g>
  );
}

export function PromoEmail({ tint }: SceneProps) {
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      <rect x={4} y={4} width={64} height={5.4} rx={2.4} fill={EDGE} />
      <Bubble x={8} y={12} w={30} h={6.4} fill={tint} d={0.1} ink="#fff" />
      <Lines x={8} y={22} widths={[52, 46, 50, 30]} gap={4.2} d0={0.24} step={0.08} />
      <g className="i-pop" style={at(0.66)}>
        <rect x={8} y={39.4} width={20} height={6} rx={3} fill={PINK} />
        <rect x={12} y={41.6} width={12} height={1.6} rx={0.8} fill="#fff" />
      </g>
      <Check cx={60} cy={42.4} r={3.2} d={0.84} />
    </g>
  );
}
