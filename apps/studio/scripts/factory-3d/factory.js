// The factory in real 3D, built from the room's own layout (layout.json, in floor tiles). three.x = tile x,
// three.z = tile y, three.y = height in tiles. One tile is about 0.42 m, so the robot model (in metres) is scaled up.

import * as THREE from "three";
import { buildRobot, materials, applyPose } from "./robot.js";
import * as ANIM from "./anim.js";

const M_TO_TILE = 2.25;

function std(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o });
}
function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const darken = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

/** A text label drawn to a canvas, as a texture. */
function textTexture(text, { size = 64, color = "#ffffff", bg = null, font = "700", w = 512, h = 128, align = "left" } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = color;
  g.font = `${font} ${size}px "DejaVu Sans Mono", monospace`;
  g.textBaseline = "middle";
  g.textAlign = align;
  g.fillText(text, align === "center" ? w / 2 : 12, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A flat label lying on the floor at (x, z), reading along +x. */
function floorText(text, x, z, y, width, opts = {}) {
  const tex = textTexture(text, opts);
  const aspect = (opts.w || 512) / (opts.h || 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / aspect), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x + width / 2, y, z);
  return m;
}

function ribbon(points, width, y, mat) {
  const g = new THREE.Group();
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + width, 0.04, width), mat);
    m.position.set((ax + bx) / 2, y, (az + bz) / 2);
    m.rotation.y = -Math.atan2(bz - az, bx - ax);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** A raised conveyor along a path: steel legs, a black belt with rollers, yellow rails. */
function conveyor(points, mats) {
  const g = new THREE.Group();
  const BZ = 1.9;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    const ang = -Math.atan2(bz - az, bx - ax);
    const seg = new THREE.Group();
    seg.position.set((ax + bx) / 2, 0, (az + bz) / 2);
    seg.rotation.y = ang;
    const frame = box(len + 1.4, 0.35, 1.4, mats.frame);
    frame.position.y = BZ - 0.2;
    seg.add(frame);
    const belt = box(len + 1.4, 0.06, 1.2, mats.belt);
    belt.position.y = BZ;
    seg.add(belt);
    for (let r = -len / 2; r <= len / 2; r += 0.5) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.22, 8), mats.roller);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(r, BZ + 0.02, 0);
      seg.add(roller);
    }
    [-0.72, 0.72].forEach((s) => {
      const rail = box(len + 1.4, 0.06, 0.06, mats.rail);
      rail.position.set(0, BZ + 0.45, s);
      seg.add(rail);
      const stripe = box(len + 1.4, 0.08, 0.02, mats.hazard);
      stripe.position.set(0, BZ - 0.2, s + Math.sign(s) * 0.01);
      seg.add(stripe);
    });
    for (let l = -len / 2; l <= len / 2 + 0.01; l += 2.6) {
      [-0.6, 0.6].forEach((s) => {
        const leg = box(0.12, BZ - 0.3, 0.12, mats.leg);
        leg.position.set(l, (BZ - 0.3) / 2, s);
        seg.add(leg);
        const post = box(0.05, 0.45, 0.05, mats.rail);
        post.position.set(l, BZ + 0.22, s * 1.2);
        seg.add(post);
      });
    }
    g.add(seg);
  }
  return { group: g, beltY: BZ + 0.05 };
}

function along(points, d) {
  let left = d;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (left <= len || i === points.length - 1) {
      const t = Math.min(1, left / len);
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, ang: -Math.atan2(bz - az, bx - ax) };
    }
    left -= len;
  }
}
const pathLen = (p) => p.slice(1).reduce((n, b, i) => n + Math.hypot(b[0] - p[i][0], b[1] - p[i][1]), 0);

export function buildFactory(L, { time = 0.3 } = {}) {
  const scene = new THREE.Group();
  const tint = Object.fromEntries(L.TEAMS.map((t) => [t.id, t.tint]));
  const mats = {
    floor: std(0x3a3e46, { roughness: 0.92 }),
    slab: std(0x15171b),
    wall: std(0x24272e, { roughness: 0.85 }),
    wallTrim: std(0x30343d),
    frame: std(0x2c3038, { metalness: 0.4, roughness: 0.5 }),
    belt: std(0x111216, { roughness: 0.6 }),
    roller: std(0x5a606b, { metalness: 0.7, roughness: 0.35 }),
    rail: std(0xf5c518, { roughness: 0.45, metalness: 0.2 }),
    hazard: std(0xf5c518, { roughness: 0.5 }),
    leg: std(0x6a707c, { metalness: 0.6, roughness: 0.4 }),
    desk: std(0x2f333b, { roughness: 0.55, metalness: 0.25 }),
    deskTop: std(0x40454f, { roughness: 0.4, metalness: 0.2 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.25, metalness: 0.3 }),
    pole: std(0x5a606b, { metalness: 0.6, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1b2a4c, emissive: 0x16284d, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.3 }),
    mullion: std(0x1a1c21, { metalness: 0.5 }),
  };

  // Floor slab and concrete with a grid and a yellow safety line round the edge.
  const slab = box(L.W, 0.6, L.D, mats.slab);
  slab.position.set(L.W / 2, -0.3, L.D / 2);
  scene.add(slab);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.W, L.D), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(L.W / 2, 0.001, L.D / 2);
  floor.receiveShadow = true;
  scene.add(floor);
  const gridMat = new THREE.LineBasicMaterial({ color: 0x2c3037 });
  const gp = [];
  for (let x = 4; x < L.W; x += 4) gp.push(x, 0.01, 0, x, 0.01, L.D);
  for (let z = 4; z < L.D; z += 4) gp.push(0, 0.01, z, L.W, 0.01, z);
  const gg = new THREE.BufferGeometry();
  gg.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3));
  scene.add(new THREE.LineSegments(gg, gridMat));
  const edge = [[0.6, 0.6], [L.W - 0.6, 0.6], [L.W - 0.6, L.D - 0.6], [0.6, L.D - 0.6], [0.6, 0.6]];
  for (let i = 1; i < edge.length; i++) {
    const [ax, az] = edge[i - 1];
    const [bx, bz] = edge[i];
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < len; d += 1.2) {
      const t = d / len;
      const dash = box(0.7, 0.02, 0.12, mats.hazard);
      dash.position.set(ax + (bx - ax) * t, 0.02, az + (bz - az) * t);
      dash.rotation.y = -Math.atan2(bz - az, bx - ax);
      dash.castShadow = false;
      scene.add(dash);
    }
  }

  // Back walls with tall paned windows.
  const wallR = box(L.W, L.H, 0.3, mats.wall);
  wallR.position.set(L.W / 2, L.H / 2, -0.15);
  scene.add(wallR);
  const wallL = box(0.3, L.H, L.D, mats.wall);
  wallL.position.set(-0.15, L.H / 2, L.D / 2);
  scene.add(wallL);
  const windowAt = (x0, x1, onLeft) => {
    const w = x1 - x0;
    const g = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, 5.6), mats.glass);
    pane.position.set(0, 0, 0.01);
    g.add(pane);
    for (let i = 1; i < Math.round(w / 1.1); i++) {
      const m = box(0.08, 5.6, 0.08, mats.mullion);
      m.position.set(-w / 2 + (i * w) / Math.round(w / 1.1), 0, 0.03);
      g.add(m);
    }
    for (let j = 1; j < 5; j++) {
      const m = box(w, 0.08, 0.08, mats.mullion);
      m.position.set(0, -2.8 + j * 1.12, 0.03);
      g.add(m);
    }
    const sill = box(w + 0.3, 0.12, 0.25, mats.wallTrim);
    sill.position.set(0, -2.86, 0.1);
    g.add(sill);
    if (onLeft) {
      g.rotation.y = Math.PI / 2;
      g.position.set(0.01, 4.9, (x0 + x1) / 2);
    } else g.position.set((x0 + x1) / 2, 4.9, 0.01);
    scene.add(g);
  };
  [[33.4, 38.6], [39.2, 44.4], [45, 50.2], [14, 19.2], [19.8, 25]].forEach(([a, b]) => windowAt(a, b, false));
  [[29.6, 34.4]].forEach(([a, b]) => windowAt(a, b, true));

  // Team bays: coloured floors edged in safety paint, with big bay numbers.
  const numbers = Object.fromEntries(L.PIPE_STAGES.map((s) => [s.team, s.n]));
  for (const t of L.TEAMS) {
    const row = L.ROWS[t.id];
    const xs = row.pad.map((p) => p[0]);
    const zs = row.pad.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const pad = box(x1 - x0, 0.12, z1 - z0, std(darken(t.tint, 0.42), { roughness: 0.85 }));
    pad.position.set((x0 + x1) / 2, 0.06, (z0 + z1) / 2);
    pad.castShadow = false;
    scene.add(pad);
    [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]].forEach(([ax, az, bx, bz]) => {
      const len = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d < len; d += 0.8) {
        const t2 = (d + 0.25) / len;
        const dash = box(0.45, 0.02, 0.14, mats.hazard);
        dash.position.set(ax + (bx - ax) * t2, 0.13, az + (bz - az) * t2);
        dash.rotation.y = -Math.atan2(bz - az, bx - ax);
        dash.castShadow = false;
        scene.add(dash);
      }
    });
    const label = `${numbers[t.id] ? `${numbers[t.id]}  ` : ""}${t.name.toUpperCase()}`;
    scene.add(floorText(label, x0 + 0.4, z1 - 0.55, 0.14, 5.2, { size: 54, color: t.tint, w: 1024, h: 128 }));
    if (numbers[t.id]) scene.add(floorText(numbers[t.id], x0 + 4.4, z0 + 2.3, 0.14, 3, { size: 120, color: "rgba(255,255,255,0.22)", w: 256, h: 160 }));
  }

  // Floor belts from each bay to the Brand Brain.
  for (const t of L.TEAMS) scene.add(ribbon(L.ROWS[t.id].link, 0.42, 0.03, std(darken(t.tint, 0.7), { emissive: t.tint, emissiveIntensity: 0.25 })));
  scene.add(ribbon(L.CHIEF_LINK, 0.42, 0.03, std(0x7a2d5c, { emissive: 0xff4fa3, emissiveIntensity: 0.25 })));

  // The two production line conveyors, with phone cards and parcels riding them.
  const lineA = conveyor(L.PIPE, mats);
  const lineB = conveyor(L.PIPE_B, mats);
  scene.add(lineA.group, lineB.group);
  const cardMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.3 });
  const lenA = pathLen(L.PIPE);
  for (let d = 1; d < lenA - 1; d += 3.2) {
    const p = along(L.PIPE, (d + time * 7) % lenA);
    let c = 0xe8eaf0;
    for (const s of L.PIPE_STAGES) if (p.x >= s.at[0] - 0.01 || p.z > L.PIPE[1][1] + 0.1) c = new THREE.Color(tint[s.team]).getHex();
    const phone = new THREE.Group();
    const body = box(0.55, 0.95, 0.08, std(0x0c0d10, { roughness: 0.3 }));
    phone.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.8), cardMat(c));
    scr.position.z = 0.045;
    phone.add(scr);
    phone.position.set(p.x, lineA.beltY + 0.5, p.z);
    phone.rotation.y = Math.PI / 4;
    scene.add(phone);
  }
  const lenB = pathLen(L.PIPE_B);
  for (let d = 1; d < lenB - 1; d += 3.2) {
    const p = along(L.PIPE_B, (d + time * 7) % lenB);
    const parcel = box(0.8, 0.6, 0.7, std(0xa77b50, { roughness: 0.85 }));
    parcel.position.set(p.x, lineB.beltY + 0.3, p.z);
    parcel.rotation.y = 0.2;
    scene.add(parcel);
    const tape = box(0.82, 0.04, 0.12, std(0xd9c39a));
    tape.position.set(p.x, lineB.beltY + 0.61, p.z);
    tape.rotation.y = 0.2;
    scene.add(tape);
  }

  // Desks, hanging screens and robots.
  const robotMats = materials(0xbfe6ff);
  const robots = [];
  let k = 0;
  for (const [id, s] of Object.entries(L.SPOTS)) {
    const t = tint[s.team];
    const desk = new THREE.Group();
    const top = box(2.3, 0.12, 0.95, mats.deskTop);
    top.position.y = 2.0;
    desk.add(top);
    const body = box(2.2, 1.8, 0.85, mats.desk);
    body.position.y = 0.95;
    desk.add(body);
    const strip = box(2.2, 0.06, 0.02, std(t, { emissive: t, emissiveIntensity: 1.4 }));
    strip.position.set(0, 1.85, 0.44);
    desk.add(strip);
    const kb = box(1.0, 0.05, 0.35, std(0x15171b));
    kb.position.set(0, 2.08, 0.15);
    desk.add(kb);
    desk.position.set(s.cx, 0.12, s.cy);
    scene.add(desk);

    const sy = s.cy - L.SCREEN.back;
    const pole = box(0.12, 4.6, 0.12, mats.pole);
    pole.position.set(s.cx, 2.3 + 0.12, sy);
    scene.add(pole);
    const screen = box(2.6, 1.6, 0.12, mats.screen);
    screen.position.set(s.cx, 5.5, sy);
    scene.add(screen);
    const label = textTexture(L.NAMES[id] || id, { size: 46, color: t, bg: "#0a0c12", w: 512, h: 300, align: "center" });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 1.45), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 1.1, roughness: 0.3 }));
    glow.position.set(s.cx, 5.5, sy + 0.065);
    scene.add(glow);
    const bezel = box(2.66, 0.06, 0.14, std(t, { emissive: t, emissiveIntensity: 1.2 }));
    bezel.position.set(s.cx, 4.68, sy);
    scene.add(bezel);

    const { root, joints } = buildRobot(robotMats, { face: "mirror" });
    const working = k % 3 !== 1;
    const a = (working ? ANIM.work : ANIM.idle)(((k * 0.37) % 1));
    applyPose(joints, a.pose);
    root.scale.setScalar(M_TO_TILE);
    root.position.set(s.cx, 0.12, s.cy + 0.95);
    root.rotation.y = 0;
    scene.add(root);
    robots.push(root);
    k++;
  }

  // Chief of Staff on a raised dais.
  const [d0, d1] = L.CHIEF.dais;
  const dais = box(d1 - d0, 0.5, d1 - d0, std(0x2a2340, { roughness: 0.5 }));
  dais.position.set((d0 + d1) / 2, 0.25, (d0 + d1) / 2);
  scene.add(dais);
  const edgeMat = std(0xff4fa3, { emissive: 0xff4fa3, emissiveIntensity: 1.2 });
  const w = d1 - d0;
  [[(d0 + d1) / 2, d0, w, 0.1], [(d0 + d1) / 2, d1, w, 0.1], [d0, (d0 + d1) / 2, 0.1, w], [d1, (d0 + d1) / 2, 0.1, w]].forEach(([x, z, sx, sz]) => {
    const e = box(sx, 0.08, sz, edgeMat);
    e.position.set(x, 0.52, z);
    scene.add(e);
  });
  const chief = buildRobot(robotMats, { face: "mirror" });
  applyPose(chief.joints, ANIM.idle(0.2).pose);
  chief.root.scale.setScalar(M_TO_TILE * 1.25);
  chief.root.position.set(L.CHIEF.x, 0.53, L.CHIEF.y);
  chief.root.rotation.y = Math.PI / 4;
  scene.add(chief.root);

  // The Brand Brain: a glowing core on a pedestal.
  const ped = box(3, 0.6, 3, std(0x231c36, { roughness: 0.4 }));
  ped.position.set(L.CORE.x, 0.3, L.CORE.y);
  scene.add(ped);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 3), new THREE.MeshPhysicalMaterial({ color: 0x9b6bff, emissive: 0x7a3dff, emissiveIntensity: 1.6, roughness: 0.15, transmission: 0.2, clearcoat: 1 }));
  core.position.set(L.CORE.x, 3.2, L.CORE.y);
  scene.add(core);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.06, 12, 64), new THREE.MeshStandardMaterial({ color: 0xff4fa3, emissive: 0xff4fa3, emissiveIntensity: 1.5 }));
  ring.rotation.x = Math.PI / 2.3;
  ring.position.copy(core.position);
  scene.add(ring);
  const coreLight = new THREE.PointLight(0x8a5bff, 40, 18, 1.6);
  coreLight.position.set(L.CORE.x, 3.5, L.CORE.y);
  scene.add(coreLight);

  // Schedule board at the end of the content line.
  const board = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.4), new THREE.MeshStandardMaterial({ map: textTexture("06  SCHEDULE", { size: 70, color: "#111318", bg: "#f5c518", w: 1024, h: 470 }), roughness: 0.6 }));
  board.position.set(L.W - 1.2, 3.2, L.PIPE[1][1] + 5.1);
  board.rotation.y = Math.PI / 2;
  scene.add(board);

  // Warm work lights over each bay.
  for (const t of L.TEAMS) {
    const row = L.ROWS[t.id];
    const [cx, cy] = row.at[1];
    const lamp = new THREE.PointLight(0xffc27a, 14, 10, 1.8);
    lamp.position.set(cx, 7.5, cy + 0.5);
    scene.add(lamp);
  }
  return { scene, robots };
}
