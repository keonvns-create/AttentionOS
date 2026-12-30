// The factory floor: concrete slab with a tile grid, light pools, the conveyor belts that run from every station bay
// to the Brand Brain, and one raised bay per team edged in safety paint with its name painted on it. A team's belt
// runs, carrying boxes in the team's colour, only while its agent is working.

import { memo } from "react";
import type { AgentState } from "@/lib/live";
import { TEAMS, type TeamId } from "./cast";
import { box, floorPlane, iso, poly, S, shade } from "./iso";
import { CHIEF, CHIEF_LINK, CORE, D, ROWS, SLAB, W } from "./layout";
import { PIPE_STAGES, stageNumber } from "./Pipeline";
import { P } from "./palette";

const PAD_H = 0.14;

type LinkId = TeamId | "chief";

const tintOf = (id: LinkId): string => (id === "chief" ? P.pink : (TEAMS.find((t) => t.id === id)?.tint ?? P.pink));

function Link({ id, state }: { id: LinkId; state: AgentState }) {
  const pts = id === "chief" ? CHIEF_LINK : ROWS[id].link;
  const d = `M${pts.map(([x, y]) => `${x * S},${y * S}`).join("L")}`;
  const [ex, ey] = pts[pts.length - 1]!;
  const tint = state === "waiting" ? P.amber : state === "blocked" ? P.red : tintOf(id);
  const on = state === "working";
  return (
    <g className={`wr-link wr-link-${state}`}>
      <path d={d} stroke={P.rail} strokeWidth={13} strokeLinecap="butt" />
      <path d={d} stroke={tint} strokeWidth={13} opacity={on ? 0.55 : 0.2} className="wr-link-line" strokeLinecap="butt" />
      <path d={d} stroke={P.belt} strokeWidth={10} strokeLinecap="butt" />
      <path d={d} stroke="#3a3f4b" strokeWidth={10} className="wr-belt-rollers" strokeLinecap="butt" />
      <path d={d} stroke={tint} strokeWidth={6} className="wr-belt-boxes" strokeLinecap="butt" />
      <rect x={ex * S - 6} y={ey * S - 6} width={12} height={12} rx={1.5} fill={tint} className="wr-link-end" />
    </g>
  );
}

function Pad({ team, state }: { team: TeamId; state: AgentState }) {
  const row = ROWS[team];
  const base = tintOf(team);
  const tint = state === "waiting" ? P.amber : state === "blocked" ? P.red : base;
  const top = row.pad.map(([x, y]) => iso(x, y, PAD_H));
  const sides = row.pad.map(([x, y], i) => {
    const [nx, ny] = row.pad[(i + 1) % row.pad.length]!;
    const lit = ny - y < 0 || nx - x > 0;
    return { d: poly([iso(x, y, 0), iso(nx, ny, 0), iso(nx, ny, PAD_H), iso(x, y, PAD_H)]), lit };
  });
  const n = stageNumber(team);
  const name = `${n ? `${n} · ` : ""}${TEAMS.find((t) => t.id === team)?.name ?? ""}`;
  const { x, y, along } = row.label;
  return (
    <g className={`wr-pad wr-pad-${state}`}>
      {sides.map((s, i) => (
        <path key={i} d={s.d} fill={shade(base, s.lit ? 0.35 : 0.6)} />
      ))}
      <path d={poly(top)} fill={shade(base, 0.62)} />
      <path d={poly(top)} fill={P.pad} opacity={0.35} />
      <path d={poly(top)} fill="none" stroke={tint} strokeWidth={6} strokeLinejoin="round" className="wr-pad-glow" />
      <path d={poly(top)} fill="none" stroke="#111216" strokeWidth={4} strokeLinejoin="round" />
      <path d={poly(top)} fill="none" stroke={P.hazard} strokeWidth={4} strokeDasharray="5 5" strokeLinejoin="round" opacity={0.85} />
      <path d={poly(top)} fill="none" stroke={tint} strokeWidth={1.2} strokeLinejoin="round" className="wr-pad-edge" />
      <g transform={floorPlane(PAD_H)}>
        {n ? (
          <text x={(row.pad[0]![0] + 0.5) * S} y={(row.pad[0]![1] + 3.2) * S} fontFamily="var(--font-mono)" fontSize={58} fontWeight={800} fill="#fff" opacity={0.16}>
            {n}
          </text>
        ) : null}
        <text
          transform={`translate(${x * S} ${y * S})${along === "y" ? " rotate(-90)" : along === "front" ? " rotate(-45)" : ""}`}
          fontFamily="var(--font-mono)"
          fontSize={along === "front" ? 14 : 11.5}
          fontWeight={600}
          letterSpacing={3.2}
          fill={tint}
          className="wr-pad-name"
        >
          {name.toUpperCase()}
        </text>
      </g>
    </g>
  );
}

/** Slab, floor, light pools, floor lines and team pads. Re-renders only when an agent changes state. */
export const Shell = memo(function Shell({ states, chief }: { states: Record<TeamId, AgentState>; chief: AgentState }) {
  const slab = box(0, 0, -SLAB, W, D, SLAB);
  const floor = poly([iso(0, 0), iso(W, 0), iso(W, D), iso(0, D)]);
  const [cx] = iso(CORE.x, CORE.y);
  return (
    <g>
      <ellipse cx={cx} cy={iso(W, D)[1] - 40} rx={W * S * 1.02} ry={W * S * 0.5} fill="url(#wr-glow-violet)" opacity={0.22} />
      <path d={slab.left} fill={P.slab} />
      <path d={slab.right} fill="#060409" />
      <path d={poly([iso(0, D, 0), iso(W, D, 0), iso(W, D, -0.1), iso(0, D, -0.1)])} fill={P.magenta} opacity={0.85} />
      <path d={poly([iso(W, 0, 0), iso(W, D, 0), iso(W, D, -0.1), iso(W, 0, -0.1)])} fill={P.violet} opacity={0.85} />
      <path d={floor} fill={P.floor} />
      <g transform={floorPlane(0)}>
        <circle cx={CORE.x * S} cy={CORE.y * S} r={14 * S} fill="url(#wr-glow-room)" />
        <circle cx={CHIEF.x * S} cy={CHIEF.y * S} r={6.5 * S} fill="url(#wr-glow-room)" />
        {PIPE_STAGES.map((st) => (
          <circle key={st.n} cx={st.at[0] * S} cy={st.at[1] * S} r={6 * S} fill="url(#wr-glow-lamp)" />
        ))}
        {Array.from({ length: Math.floor(W / 4) }, (_, i) => (
          <line key={`gx${i}`} x1={(i + 1) * 4 * S} y1={0} x2={(i + 1) * 4 * S} y2={D * S} stroke="#2e323a" strokeWidth={1} />
        ))}
        {Array.from({ length: Math.floor(D / 4) }, (_, i) => (
          <line key={`gy${i}`} x1={0} y1={(i + 1) * 4 * S} x2={W * S} y2={(i + 1) * 4 * S} stroke="#2e323a" strokeWidth={1} />
        ))}
        <rect x={0.5 * S} y={0.5 * S} width={(W - 1) * S} height={(D - 1) * S} fill="none" stroke={P.hazard} strokeWidth={2} strokeDasharray="10 10" opacity={0.5} />
        <circle cx={CORE.x * S} cy={CORE.y * S} r={3.6 * S} fill="none" stroke={P.magenta} strokeWidth={1.1} opacity={0.55} />
        <circle cx={CORE.x * S} cy={CORE.y * S} r={4.3 * S} fill="none" stroke={P.violet} strokeWidth={0.8} opacity={0.4} strokeDasharray="3 9" className="wr-core-orbit" />
      </g>
      <g transform={floorPlane(0)} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Link id="chief" state={chief} />
        {TEAMS.map((t) => (
          <Link key={t.id} id={t.id} state={states[t.id]} />
        ))}
      </g>
      {TEAMS.map((t) => (
        <Pad key={t.id} team={t.id} state={states[t.id]} />
      ))}
    </g>
  );
}, (a, b) => a.chief === b.chief && TEAMS.every((t) => a.states[t.id] === b.states[t.id]));
