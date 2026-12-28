// Stores screens: the evening store check, a customer email getting a draft reply, an order being looked up.

import { at, Bubble, Check, CELL, EDGE, INK, LILAC, Lines, PINK, VIOLET, type SceneProps } from "./bits";

export function StoreCheck({ tint }: SceneProps) {
  const bars = [14, 22, 17, 30, 24, 36, 28];
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      <path d="M8,42 H64" stroke={EDGE} strokeWidth={0.6} />
      {bars.map((h, i) => (
        <rect key={i} className="i-grow" style={at(0.06 + i * 0.08, 0.12)} x={10 + i * 7.6} y={42 - h} width={4.8} height={h} rx={1} fill={i === bars.length - 1 ? PINK : tint} />
      ))}
      <Check cx={61} cy={11} r={3.4} d={0.78} />
    </g>
  );
}

export function CustomerService({ tint }: SceneProps) {
  return (
    <g>
      <g className="i-pop" style={at(0.04)}>
        <rect x={4} y={6} width={28} height={20} rx={2.2} fill="#f4eeff" />
        <path d="M4.6,7 L18,17.4 L31.4,7" fill="none" stroke={VIOLET} strokeWidth={1.4} strokeLinejoin="round" />
      </g>
      <Lines x={6} y={31} widths={[24, 18, 21]} gap={4.4} d0={0.2} step={0.08} />
      <path className="i-grow" style={at(0.4, 0.1)} d="M34,26 H39.6 M37.4,23.6 L39.8,26 L37.4,28.4" fill="none" stroke={INK} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={42} y={4} width={26} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      <rect x={42} y={4} width={26} height={5.4} rx={2.4} fill={EDGE} />
      <Bubble x={45} y={13} w={20} h={7} fill={tint} d={0.52} ink="#fff" />
      <Bubble x={45} y={23} w={16} h={7} fill={tint} d={0.64} ink="#fff" />
      <g className="i-fade" style={at(0.82)}>
        <rect x={45} y={36} width={20} height={6.4} rx={3.2} fill={CELL} stroke={EDGE} strokeWidth={0.5} />
        <rect x={49} y={38.4} width={12} height={1.6} rx={0.8} fill={LILAC} />
      </g>
    </g>
  );
}

export function OrderLookup({ tint }: SceneProps) {
  return (
    <g>
      <rect x={4} y={4} width={40} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      {[0, 1, 2, 3, 4].map((i) => {
        const y = 9 + i * 8;
        const hit = i === 2;
        return (
          <g key={i}>
            {hit && <rect className="i-grow" style={at(0.36, 0.14)} x={5} y={y - 1.6} width={38} height={6.4} rx={1.2} fill={tint} opacity={0.55} />}
            <rect x={8} y={y} width={8} height={2.2} rx={1.1} fill={hit ? "#fff" : LILAC} opacity={hit ? 1 : 0.6} />
            <rect x={19} y={y} width={13} height={2.2} rx={1.1} fill={hit ? "#fff" : CELL} stroke={hit ? "none" : EDGE} strokeWidth={0.4} />
            <rect x={35} y={y} width={5} height={2.2} rx={1.1} fill={hit ? PINK : CELL} stroke={hit ? "none" : EDGE} strokeWidth={0.4} />
          </g>
        );
      })}
      <g className="i-pop" style={at(0.56)}>
        <circle cx={55} cy={22} r={8.4} fill="none" stroke={INK} strokeWidth={2} />
        <path d="M61,28 L67,34" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
      </g>
      <Check cx={56} cy={42} r={3.4} d={0.8} />
    </g>
  );
}
