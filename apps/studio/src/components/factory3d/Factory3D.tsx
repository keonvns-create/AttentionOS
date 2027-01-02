"use client";

// The factory in real 3D: the two-floor building from scene.js, lit with real light and shadows, driven by the same
// live room state as the flat view. Robots work at their desks while their agent works and idle otherwise; every
// handoff sends a courier robot walking the route, up and down the stairs when the floors differ; content cards ride
// the video belt; the camera follows the tour.

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ROBOT_NAME, TEAMS, type RobotId } from "../worker-room/cast";
import type { StopId } from "../worker-room/layout";
import type { LiveRoom } from "../worker-room/use-live-room";
import type { Flight } from "../worker-room/types";
// The 3D model and building are plain JavaScript modules (shared with the picture renderer in scripts/).
import * as ANIM from "./anim.js";
import { applyPose, buildRobot, materials } from "./robot.js";
import { ANNEX, BD, BW, buildFactory2, FRONT_Z, MEZZ_D, plan, UP_Y } from "./scene.js";

type V3 = THREE.Vector3;
interface Handle {
  root: THREE.Object3D;
  joints: Record<string, THREE.Object3D>;
  fingers: THREE.Object3D[];
  phase: number;
  team: string;
  home: V3;
  door: V3;
}
interface Walker {
  id: string;
  bot: { root: THREE.Object3D; joints: Record<string, THREE.Object3D>; fingers: THREE.Object3D[] };
  route: V3[];
  length: number;
  start: number;
  card: THREE.Mesh;
}

const M_TO_TILE = 2.25;
const WALK_SPEED = 7; // tiles per second
const WALKS: ReadonlySet<Flight["kind"]> = new Set(["job", "pass", "done"]);
const TOP_AISLE = 26.8;
const BOTTOM_AISLE = 34.2;
const SIDE_X = 50.5;
const BALCONY = MEZZ_D - 1;
const STAIRS = [2.1, BW - 2.1];
const STAIR_FOOT = MEZZ_D + 8.8;

/** The floor route between two places, as points: out of the start's door, along the aisles, up or down the nearest
 * stair, and in at the end's door. */
function routeBetween(a: Handle, b: Handle): V3[] {
  const pts: V3[] = [a.home.clone(), a.door.clone()];
  const up = (h: Handle) => h.door.y > UP_Y / 2;
  const toTop = (h: Handle, from: V3) => {
    // From a ground door to the top aisle (the bottom row goes round by the side passage).
    if (h.door.z > 30) {
      pts.push(new THREE.Vector3(from.x, 0.13, BOTTOM_AISLE), new THREE.Vector3(SIDE_X, 0.13, BOTTOM_AISLE), new THREE.Vector3(SIDE_X, 0.13, TOP_AISLE));
    } else pts.push(new THREE.Vector3(from.x, 0.13, TOP_AISLE));
  };
  if (!up(a) && !up(b)) {
    const sameRow = a.door.z > 30 === b.door.z > 30;
    if (sameRow) {
      const z = a.door.z > 30 ? BOTTOM_AISLE : TOP_AISLE;
      pts.push(new THREE.Vector3(a.door.x, 0.13, z), new THREE.Vector3(b.door.x, 0.13, z));
    } else {
      toTop(a, a.door);
      if (b.door.z > 30) pts.push(new THREE.Vector3(SIDE_X, 0.13, TOP_AISLE), new THREE.Vector3(SIDE_X, 0.13, BOTTOM_AISLE), new THREE.Vector3(b.door.x, 0.13, BOTTOM_AISLE));
      else pts.push(new THREE.Vector3(b.door.x, 0.13, TOP_AISLE));
    }
  } else if (up(a) && up(b)) {
    pts.push(new THREE.Vector3(a.door.x, a.door.y, BALCONY), new THREE.Vector3(b.door.x, b.door.y, BALCONY));
  } else {
    const ground = up(a) ? b : a;
    const top = up(a) ? a : b;
    const sx = Math.abs(STAIRS[0]! - ground.door.x) + Math.abs(STAIRS[0]! - top.door.x) < Math.abs(STAIRS[1]! - ground.door.x) + Math.abs(STAIRS[1]! - top.door.x) ? STAIRS[0]! : STAIRS[1]!;
    const climb = [new THREE.Vector3(sx, 0.13, TOP_AISLE), new THREE.Vector3(sx, 0.13, STAIR_FOOT), new THREE.Vector3(sx, UP_Y + 0.1, MEZZ_D + 0.2), new THREE.Vector3(sx, UP_Y + 0.1, BALCONY)];
    if (up(a)) {
      pts.push(new THREE.Vector3(a.door.x, a.door.y, BALCONY), ...climb.reverse());
      if (b.door.z > 30) pts.push(new THREE.Vector3(SIDE_X, 0.13, TOP_AISLE), new THREE.Vector3(SIDE_X, 0.13, BOTTOM_AISLE), new THREE.Vector3(b.door.x, 0.13, BOTTOM_AISLE));
      else pts.push(new THREE.Vector3(b.door.x, 0.13, TOP_AISLE));
    } else {
      toTop(a, a.door);
      pts.push(...climb, new THREE.Vector3(b.door.x, b.door.y, BALCONY));
    }
  }
  pts.push(b.door.clone(), b.home.clone());
  return pts;
}

/** Where the main floor meets the annex link, on the top aisle. */
const HUB = new THREE.Vector3(55, 0.13, TOP_AISLE);
const inAnnex = (h: Handle) => h.door.x > ANNEX.x0 - 1;

/** From the lift's ground stop up to a room in the annex: ride to its floor, walk its corridor, in at its door. */
function annexLeg(h: Handle): V3[] {
  const level = ANNEX.levels.reduce((best, y, i) => (Math.abs(y - h.door.y) < Math.abs(ANNEX.levels[best]! - h.door.y) ? i : best), 0);
  const y = h.door.y;
  const cz = ANNEX.corridor[level]!;
  const pts = [new THREE.Vector3(ANNEX.lift.x, 0.13, ANNEX.lift.z)];
  if (level) pts.push(new THREE.Vector3(ANNEX.lift.x, y, ANNEX.lift.z));
  pts.push(new THREE.Vector3(ANNEX.lift.x, y, cz), new THREE.Vector3(h.door.x, y, cz), h.door.clone(), h.home.clone());
  return pts;
}

/** Any route, including into and out of the annex: main floor to the link, along to the lift, up, along, in. */
function route(a: Handle, b: Handle): V3[] {
  const inA = inAnnex(a);
  const inB = inAnnex(b);
  if (!inA && !inB) return routeBetween(a, b);
  const hub: Handle = { ...a, home: HUB.clone(), door: HUB.clone() };
  const link = new THREE.Vector3(ANNEX.lift.x, 0.13, TOP_AISLE);
  const out = inA ? annexLeg(a).reverse() : routeBetween(a, hub);
  const into = inB ? annexLeg(b) : routeBetween(hub, b).slice(2);
  if (inA && inB) return [...out, ...into];
  return inA ? [...out, link, HUB.clone(), ...into] : [...out, link, ...into];
}

function lengthOf(pts: V3[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += pts[i]!.distanceTo(pts[i - 1]!);
  return n;
}

function pointAt(pts: V3[], d: number): { at: V3; dir: V3 } {
  let left = d;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = a.distanceTo(b);
    if (left <= seg || i === pts.length - 1) {
      const t = seg ? Math.min(1, left / seg) : 1;
      return { at: a.clone().lerp(b, t), dir: b.clone().sub(a) };
    }
    left -= seg;
  }
  return { at: pts[pts.length - 1]!.clone(), dir: new THREE.Vector3(1, 0, 0) };
}

/** Where the camera looks for each tour stop, and how wide (half the view height, in tiles). */
function framing(stop: StopId): { at: V3; size: number } {
  if (stop === "chief") return { at: new THREE.Vector3(5.5, UP_Y + 2, 6.5), size: 7 };
  if (stop === "brain") return { at: new THREE.Vector3(52, 3, 41), size: 7 };
  const s = plan({ TEAMS }).find((p: { team: { id: string } }) => p.team.id === stop);
  if (s) return { at: new THREE.Vector3((s.x0 + s.x1) / 2, s.y + 2.5, (s.z0 + s.z1) / 2 + 1), size: 9 };
  return { at: new THREE.Vector3(ANNEX.x1 / 2 + 1, 5, BD / 2), size: 33 };
}

export function Factory3D({ room, stop, onFail, outside = false, name }: { room: LiveRoom; stop: StopId; onFail: () => void; outside?: boolean; name?: string }) {
  const outsideRef = useRef(outside);
  outsideRef.current = outside;
  const box = useRef<HTMLDivElement>(null);
  const roomRef = useRef(room);
  const stopRef = useRef(stop);
  roomRef.current = room;
  stopRef.current = stop;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      onFail();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1e24);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.8;
    const hemi = new THREE.HemisphereLight(0xf2f6ff, 0x6a706c, 1.3);
    scene.add(hemi);
    const dayBg = new THREE.Color(0x1b1e24);
    const nightBg = new THREE.Color(0x05070d);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(ANNEX.x1 / 2 + 8, 60, BD / 2 + 14);
    sun.target.position.set(ANNEX.x1 / 2, 0, BD / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 56, bottom: -56, near: 1, far: 170 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);

    const L = { TEAMS, NAMES: ROBOT_NAME };
    const built = buildFactory2(L, { time: 0, signText: name?.trim() || "AttentionOS" });
    scene.add(built.scene);
    const robots = built.robots as unknown as Record<string, Handle>;
    const signs = built.signs as unknown as Record<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | undefined>;
    const content = plan(L).slice(0, 5) as { team: { id: string; tint: string }; x0: number; x1: number; z0: number }[];

    // A pool of courier robots for handoffs, each carrying a phone card.
    const mats = materials(0xbfe6ff);
    const pool = Array.from({ length: 6 }, () => {
      const b = buildRobot(mats, { face: "mirror" }) as unknown as { root: THREE.Group; joints: Record<string, THREE.Object3D>; fingers: THREE.Object3D[] };
      b.root.scale.setScalar(M_TO_TILE);
      b.root.visible = false;
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.04), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.5 }));
      card.position.set(0, 1.0, 0.22);
      b.root.add(card);
      scene.add(b.root);
      return { ...b, card, busy: false };
    });
    const walkers = new Map<string, Walker>();
    const seen = new Set<string>();

    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
    const look = framing(stopRef.current);
    const camAt = look.at.clone();
    let camSize = look.size;
    const fit = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h);
      const a = w / h;
      cam.left = -camSize * a;
      cam.right = camSize * a;
      cam.top = camSize;
      cam.bottom = -camSize;
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();

    const el30 = Math.PI / 6;
    const insideDir = new THREE.Vector3(Math.cos(el30) / Math.SQRT2, Math.sin(el30), Math.cos(el30) / Math.SQRT2);
    // Outside: standing in the parking lot, a little to the right, looking up at the front at night.
    const el12 = (12 * Math.PI) / 180;
    const az = (14 * Math.PI) / 180;
    const outsideDir = new THREE.Vector3(Math.cos(el12) * Math.sin(az), Math.sin(el12), Math.cos(el12) * Math.cos(az));
    const dirToCam = insideDir.clone();
    const campus = built.campus as THREE.Group;
    let shownOutside = false;
    let raf = 0;
    const t0 = performance.now();

    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      const live = roomRef.current;

      // Camera: ease toward the tour stop.
      const out = outsideRef.current;
      if (out !== shownOutside) {
        shownOutside = out;
        campus.visible = out;
        scene.background = out ? nightBg : dayBg;
        hemi.intensity = out ? 0.35 : 1.3;
        sun.intensity = out ? 0.35 : 2.6;
        scene.environmentIntensity = out ? 0.25 : 0.8;
      }
      dirToCam.lerp(out ? outsideDir : insideDir, 0.06).normalize();
      const want = out ? { at: new THREE.Vector3(42, 12, FRONT_Z), size: 27 } : framing(stopRef.current);
      camAt.lerp(want.at, 0.06);
      const nextSize = camSize + (want.size - camSize) * 0.06;
      if (Math.abs(nextSize - camSize) > 0.001) {
        camSize = nextSize;
        fit();
      }
      cam.position.copy(camAt).addScaledVector(dirToCam, 120);
      cam.lookAt(camAt);

      // Robots at their desks: the work loop while their agent works, the idle loop otherwise.
      for (const [id, h] of Object.entries(robots)) {
        const status = id === "chief" ? live.chief.status : live.desks[id as RobotId]?.status;
        const working = status === "work" || status === "send";
        const loop = working ? ANIM.work : ANIM.idle;
        const period = working ? 1.6 : 4.2;
        const { pose } = loop(((t / period + h.phase) % 1 + 1) % 1);
        applyPose(h.joints, pose, h.fingers);
      }
      for (const t2 of TEAMS) {
        const sign = signs[t2.id];
        const st = live.teams[t2.id]?.state;
        if (sign) sign.material.emissiveIntensity = st === "working" ? 1.2 + 0.35 * Math.sin(t * 4) : st === "waiting" ? 1.1 : 0.8;
      }

      // Handoffs: a courier walks every new job, pass and done.
      for (const f of live.flights) {
        if (seen.has(f.id) || !WALKS.has(f.kind)) continue;
        seen.add(f.id);
        const a = robots[f.from as string];
        const b = robots[f.to as string];
        const bot = pool.find((p) => !p.busy);
        if (!a || !b || !bot) continue;
        bot.busy = true;
        bot.root.visible = true;
        (bot.card.material as THREE.MeshStandardMaterial).color.set(f.kind === "done" ? "#ffffff" : f.tint);
        (bot.card.material as THREE.MeshStandardMaterial).emissive.set(f.kind === "done" ? "#ffffff" : f.tint);
        const path = route(a, b);
        walkers.set(f.id, { id: f.id, bot, route: path, length: lengthOf(path), start: t, card: bot.card });
      }
      for (const w of walkers.values()) {
        const d = (t - w.start) * WALK_SPEED;
        if (d >= w.length) {
          w.bot.root.visible = false;
          (pool.find((p) => p.root === w.bot.root) as { busy: boolean }).busy = false;
          walkers.delete(w.id);
          continue;
        }
        const { at, dir } = pointAt(w.route, d);
        w.bot.root.position.copy(at);
        if (dir.x || dir.z) w.bot.root.rotation.y = Math.atan2(dir.x, dir.z);
        const { pose, y } = ANIM.walk((d / 2.2) % 1);
        applyPose(w.bot.joints, pose, w.bot.fingers);
        w.bot.joints.shoulderR?.rotation.set(-0.9, 0, 0.1);
        w.bot.joints.elbowR?.rotation.set(-0.9, 0, 0);
        w.bot.root.position.y += y * M_TO_TILE;
      }
      if (seen.size > 500) seen.clear();

      // Content cards ride the belt, faster while any content team works, taking the colour of the last section
      // they passed.
      const busy = content.some((s) => live.teams[s.team.id as keyof typeof live.teams]?.state === "working");
      const shift = t * (busy ? 2.2 : 0.7);
      for (const c of built.cards as { mesh: THREE.Object3D; screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>; offset: number }[]) {
        const dd = (c.offset + shift) % built.beltLength;
        const [x, z, seg] = built.along(dd) as [number, number, number];
        c.mesh.position.set(x, built.BZ + 0.55, z);
        let tint = "#e8eaf0";
        for (const s of content) {
          const past = seg === 1 ? s.z0 < 30 && x > s.x0 + 2 : s.z0 < 30 || x < s.x1 - 2;
          if (past) tint = s.team.tint;
        }
        c.screen.material.color.set(tint);
        c.screen.material.emissive.set(tint);
      }

      built.core.rotation.y = t * 0.3;
      built.ring.rotation.z = t * 0.6;
      renderer.render(scene, cam);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      pmrem.dispose();
      renderer.domElement.remove();
    };
    // The scene is built once; live state and the tour stop are read through refs every frame.
  }, []);

  return <div ref={box} className="wr-3d" aria-hidden />;
}
