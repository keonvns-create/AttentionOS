// Email screens: an inbox sorting into coloured piles, a reply being typed into a draft, and a junk list waiting for a yes.

import { at, Check, CELL, EDGE, INK, LILAC, PINK, type SceneProps } from "./bits";

export function MailSorter({ tint }: SceneProps) {
  const fills = [tint, CELL, PINK, CELL, tint, LILAC];
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#ffffff" stroke={EDGE} strokeWidth={0.8} />
      {fills.map((f, i) => (
        <g key={i} className="i-pop" style={at(0.06 + i * 0.1)}>
          <rect x={8} y={8 + i * 6.6} width={5} height={4.2} rx={1} fill={f} />
          <rect x={16} y={9 + i * 6.6} width={i % 2 ? 30 : 40} height={2.2} rx={1.1} fill={INK} opacity={0.7} />
        </g>
      ))}
    </g>
  );
}

export function ReplyDrafter({ tint }: SceneProps) {
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#ffffff" stroke={EDGE} strokeWidth={0.8} />
      <rect x={4} y={4} width={64} height={6} rx={2.4} fill={tint} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} className="i-grow" style={at(0.1 + i * 0.14, 0.12)} x={9} y={15 + i * 6.4} width={i === 3 ? 26 : 50} height={2.4} rx={1.2} fill={INK} opacity={0.75} />
      ))}
      <rect className="i-pop" style={at(0.78)} x={48} y={40} width={15} height={5} rx={2} fill={tint} />
    </g>
  );
}

export function JunkList({ tint }: SceneProps) {
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} className="i-pop" style={at(0.06 + i * 0.1)}>
          <rect x={9} y={9 + i * 6.8} width={3.4} height={3.4} rx={0.8} fill={CELL} stroke={EDGE} strokeWidth={0.4} />
          <rect x={16} y={9.6 + i * 6.8} width={34} height={2.2} rx={1.1} fill={LILAC} opacity={0.55} />
        </g>
      ))}
      <rect className="i-pop" style={at(0.62)} x={46} y={41} width={18} height={4.6} rx={2} fill={tint} />
      <Check cx={60} cy={11} r={3.4} d={0.8} />
    </g>
  );
}
