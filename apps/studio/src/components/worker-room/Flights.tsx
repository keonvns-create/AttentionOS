// Everything that moves, each one caused by something real. Handoffs go on foot: a robot courier carries the box
// from station to station along the belts (work handed to an agent, desk to desk, and the check back to the Chief).
// Sparks from the brain, posts out to the feed and comments in to the Inbox still fly. Each mover places itself from
// the shared clock, so React only mounts and unmounts them.

import { memo, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Ticket } from "./ChiefDais";
import type { Clock } from "./clock";
import { arcControl, bezier, type Pt } from "./iso";
import { alongPath, anchor, FLOOR_Z, pathLength, WALKS, walkPath } from "./layout";
import { iso } from "./iso";
import { Sprite, SPRITE_HANDS, SPRITE_HEAD } from "./Robot";
import { P } from "./palette";
import type { Flight, FlightKind } from "./types";

const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const SMALL: readonly FlightKind[] = ["read", "scan"];

function arcPath(a: Pt, c: Pt, b: Pt): string {
  return `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
}

function Packet({ flight }: { flight: Flight }): ReactNode {
  const { kind, tint } = flight;
  if (kind === "read" || kind === "scan") {
    return (
      <g>
        <circle r={9} fill="url(#wr-glow-pink)" />
        <circle r={2.8} fill={kind === "scan" ? P.lilac : "#fff"} />
      </g>
    );
  }
  if (kind === "job") {
    return (
      <g>
        <circle r={22} fill="url(#wr-glow-pink)" opacity={0.5} />
        <Ticket label={flight.label ?? "Brief"} tint={tint} />
      </g>
    );
  }
  if (kind === "done") {
    return (
      <g>
        <circle r={18} fill="url(#wr-glow-pink)" opacity={0.6} />
        <circle r={8.4} fill="#fff" stroke={tint} strokeWidth={1.6} />
        <path d="M-3.6,0.3 L-1,3 L4,-3" fill="none" stroke={P.magenta} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  if (kind === "comment") {
    return (
      <g>
        <circle r={17} fill="url(#wr-glow-pink)" opacity={0.55} />
        <path d="M-9,-7 h18 a3,3 0 0 1 3,3 v7 a3,3 0 0 1 -3,3 h-9 l-5,4 v-4 h-4 a3,3 0 0 1 -3,-3 v-7 a3,3 0 0 1 3,-3 Z" fill="#fff" />
        <path d="M0,3.4 C-5,-0.4 -2.6,-4.2 0,-1.6 C2.6,-4.2 5,-0.4 0,3.4 Z" fill={P.magenta} />
      </g>
    );
  }
  const post = kind === "post";
  return (
    <g>
      <circle r={post ? 24 : 16} fill="url(#wr-glow-pink)" opacity={post ? 0.75 : 0.5} />
      <rect x={-6.5} y={-10.5} width={13} height={21} rx={3} fill={post ? "#fff" : tint} stroke="#fff" strokeWidth={1.2} />
      <path d="M-2.4,-3.6 L3.4,0 L-2.4,3.6 Z" fill={post ? P.magenta : "#fff"} />
    </g>
  );
}

const FlightView = memo(
  function FlightView({ flight, clock }: { flight: Flight; clock: Clock }) {
    const ref = useRef<SVGGElement>(null);
    const trail = useRef<SVGPathElement>(null);
    const small = SMALL.includes(flight.kind);
    const a = anchor(flight.from, flight.phone ?? 0);
    const b = anchor(flight.to, flight.phone ?? 0);
    const c = arcControl(a, b, small ? 0.45 : 1);

    useEffect(() => {
      const draw = (t: number) => {
        const p = clamp01((t - flight.start) / flight.dur);
        const [x, y] = bezier(a, c, b, ease(p));
        ref.current?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        if (trail.current) trail.current.style.opacity = String(Math.max(0, Math.min(p / 0.15, (1 - p) / 0.2, 1)) * (small ? 0.4 : 0.7));
      };
      draw(clock.now());
      return clock.subscribe(draw);
      // A flight never changes once it is in the air, so this runs once.
    }, []);

    return (
      <g pointerEvents="none">
        <path ref={trail} d={arcPath(a, c, b)} fill="none" stroke={small ? P.pink : flight.tint} strokeWidth={small ? 1 : 1.7} strokeDasharray={small ? "1 5" : "2 6"} strokeLinecap="round" style={{ opacity: 0 }} />
        <g ref={ref} transform={`translate(${a[0]} ${a[1]})`}>
          <Packet flight={flight} />
        </g>
      </g>
    );
  },
  (prev, next) => prev.flight.id === next.flight.id,
);

const WALK_SCALE = 1.1;

/** A courier robot running a box along the floor route, facing the way it goes. */
const WalkerView = memo(
  function WalkerView({ flight, clock, route }: { flight: Flight; clock: Clock; route: readonly (readonly [number, number])[] }) {
    const ref = useRef<SVGGElement>(null);
    const down = useRef<SVGGElement>(null);
    const up = useRef<SVGGElement>(null);
    const total = pathLength(route);
    const start = iso(route[0]![0], route[0]![1], FLOOR_Z);

    useEffect(() => {
      const draw = (t: number) => {
        const p = clamp01((t - flight.start) / flight.dur);
        const { at, dir } = alongPath(route, total * p);
        const [x, y] = iso(at[0], at[1], FLOOR_Z);
        ref.current?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        // On screen: right if x grows faster than y, down (toward the viewer) if their sum grows.
        const right = dir[0] - dir[1] >= 0;
        const toward = dir[0] + dir[1] >= 0;
        // The "down" art walks toward the lower right, the "up" art toward the upper right; mirror for the left.
        const flip = toward ? !right : right ? false : true;
        const show = toward ? down.current : up.current;
        const hide = toward ? up.current : down.current;
        if (show) {
          show.style.display = "";
          show.setAttribute("transform", flip ? "scale(-1 1)" : "");
        }
        if (hide) hide.style.display = "none";
        if (ref.current) ref.current.style.opacity = String(Math.min(1, p / 0.06, (1 - p) / 0.06));
      };
      draw(clock.now());
      return clock.subscribe(draw);
      // A walk never changes once it has started, so this runs once.
    }, []);

    const label = flight.kind === "job" ? flight.label : flight.kind === "done" ? "Done" : undefined;
    const k = WALK_SCALE;
    return (
      <g ref={ref} transform={`translate(${start[0]} ${start[1]})`} pointerEvents="none" style={{ opacity: 0 }}>
        <g className="bot st-work bot-walk" style={{ "--tint": flight.tint } as CSSProperties}>
          <g ref={down}>
            <Sprite sheet="walk-down" scale={k} dur={0.9} />
          </g>
          <g ref={up} style={{ display: "none" }}>
            <Sprite sheet="walk-up" scale={k} dur={0.9} />
          </g>
          <g className="bot-cargo" transform={`translate(0 ${(-SPRITE_HANDS * k).toFixed(1)}) scale(1.6)`}>
            <rect x={-3.8} y={-6.2} width={7.6} height={12.4} rx={1.4} fill="#0c0d10" stroke="#3b404b" strokeWidth={0.6} />
            <rect x={-2.9} y={-5.2} width={5.8} height={8.6} rx={0.7} fill={flight.kind === "done" ? "#fff" : flight.tint} />
            {flight.kind === "done" ? <path d="M-1.8,-1 L-0.5,0.3 L2,-2.4" fill="none" stroke={P.magenta} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" /> : <path d="M-0.9,-2.2 L1.3,-0.9 L-0.9,0.4 Z" fill="#fff" opacity={0.85} />}
          </g>
        </g>
        {label ? (
          <g transform={`translate(0 ${(-SPRITE_HEAD * k - 18).toFixed(1)})`}>
            <rect x={-(label.length * 2.9 + 8)} y={-7} width={label.length * 5.8 + 16} height={14} rx={7} fill="#0c0d10" stroke={flight.tint} strokeWidth={1} />
            <text x={0} y={3.2} fontSize={8} fontWeight={700} fill="#fff" textAnchor="middle">
              {label}
            </text>
          </g>
        ) : null}
      </g>
    );
  },
  (prev, next) => prev.flight.id === next.flight.id,
);

export function Flights({ flights, clock }: { flights: readonly Flight[]; clock: Clock }) {
  return (
    <g>
      {flights.map((f) => {
        const route = WALKS.includes(f.kind) ? walkPath(f.from, f.to) : null;
        return route ? <WalkerView key={f.id} flight={f} clock={clock} route={route} /> : <FlightView key={f.id} flight={f} clock={clock} />;
      })}
    </g>
  );
}
