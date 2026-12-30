// Website screens: a map with pins lighting up where a business has no site, a web page building block by block, and
// a phone with the pitch text and the invoice waiting for the owner's yes.

import { at, Check, CELL, EDGE, INK, LILAC, PINK, type SceneProps } from "./bits";

export function MapScout({ tint }: SceneProps) {
  const pins: [number, number, boolean][] = [[16, 16, false], [30, 30, true], [44, 14, false], [54, 34, true], [22, 40, false], [60, 20, false]];
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#e9f3ea" stroke={EDGE} strokeWidth={0.8} />
      <path d="M4,26 C20,22 30,34 68,28 M26,4 C28,20 22,34 30,48.6 M50,4 C46,18 56,34 52,48.6" stroke="#ffffff" strokeWidth={2.2} fill="none" />
      {pins.map(([x, y, lit], i) => (
        <g key={i} className="i-pop" style={at(0.06 + i * 0.1)}>
          <path d={`M${x},${y} c-3,-4 -3,-8 0,-8 c3,0 3,4 0,8z`} fill={lit ? tint : CELL} stroke={lit ? "none" : EDGE} strokeWidth={0.4} />
          <circle cx={x} cy={y - 5} r={1.1} fill={lit ? "#fff" : LILAC} />
        </g>
      ))}
    </g>
  );
}

export function SiteBuilder({ tint }: SceneProps) {
  return (
    <g>
      <rect x={4} y={4} width={64} height={44.6} rx={2.4} fill="#ffffff" stroke={EDGE} strokeWidth={0.8} />
      <rect x={4} y={4} width={64} height={5} rx={2.4} fill="#e6e7ee" />
      <rect className="i-grow" style={at(0.08, 0.12)} x={8} y={12} width={56} height={13} rx={1.6} fill={INK} />
      <rect className="i-pop" style={at(0.22)} x={12} y={15.4} width={28} height={2.6} rx={1.2} fill="#ffffff" />
      <rect className="i-pop" style={at(0.3)} x={12} y={20} width={11} height={3} rx={1.4} fill={tint} />
      {[0, 1, 2].map((i) => (
        <rect key={i} className="i-pop" style={at(0.42 + i * 0.1)} x={8 + i * 19} y={29} width={17} height={10} rx={1.4} fill={CELL} stroke={EDGE} strokeWidth={0.4} />
      ))}
      <rect className="i-grow" style={at(0.74, 0.12)} x={8} y={42} width={56} height={3.4} rx={1.6} fill={tint} opacity={0.85} />
    </g>
  );
}

export function PitchInvoice({ tint }: SceneProps) {
  return (
    <g>
      <rect x={20} y={3} width={32} height={47} rx={4} fill="#1d1236" stroke={EDGE} strokeWidth={0.8} />
      <rect x={23} y={8} width={26} height={37} rx={1.6} fill="#f4eeff" />
      <rect className="i-pop" style={at(0.1)} x={25} y={11} width={19} height={8} rx={2.4} fill={CELL} />
      <rect className="i-pop" style={at(0.28)} x={30} y={21.5} width={17} height={7} rx={2.4} fill={tint} />
      <rect className="i-pop" style={at(0.46)} x={25} y={31} width={20} height={10} rx={1.4} fill="#ffffff" stroke={EDGE} strokeWidth={0.4} />
      <rect className="i-pop" style={at(0.5)} x={27} y={33.4} width={10} height={1.8} rx={0.9} fill={INK} opacity={0.8} />
      <rect className="i-pop" style={at(0.56)} x={27} y={37} width={14} height={1.8} rx={0.9} fill={PINK} />
      <Check cx={48} cy={42} r={3.2} d={0.8} />
    </g>
  );
}
