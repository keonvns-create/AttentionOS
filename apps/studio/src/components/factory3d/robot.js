// A realistic humanoid robot, our own design, built from code: a white clear-coated shell over graphite joints,
// a rounded white helmet with a glossy black visor and a glowing eye line, a segmented black abdomen, and fully
// jointed hands. Units are metres; the robot is about 1.78 m tall, standing on y = 0, facing +z.

import * as THREE from "three";

export function materials(tint = 0x58c7ff) {
  return {
    shell: new THREE.MeshPhysicalMaterial({ color: 0xf3f4f6, roughness: 0.28, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.12 }),
    shellShade: new THREE.MeshPhysicalMaterial({ color: 0xdfe2e7, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    joint: new THREE.MeshPhysicalMaterial({ color: 0x23262c, roughness: 0.38, metalness: 0.55, clearcoat: 0.4 }),
    black: new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, roughness: 0.18, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.85 }),
    glow: new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 2.2 }),
  };
}

/** A smooth, tapered limb shell from a list of [radius, height] points, turned on a lathe. */
function lathe(profile, mat, segments = 40) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const ball = (r, mat) => mesh(new THREE.SphereGeometry(r, 32, 20), mat);
const capsule = (r, len, mat) => mesh(new THREE.CapsuleGeometry(r, len, 8, 20), mat);

/** The finger segments of the robot being built, so each robot can curl its own fingers. */
let building = [];

/** A finger of three segments hanging down from its knuckle (pivot at the top). */
function finger(M, len, r, curl) {
  const root = new THREE.Group();
  let parent = root;
  const parts = [0.42, 0.33, 0.25];
  parts.forEach((f, i) => {
    const seg = new THREE.Group();
    const l = len * f;
    const c = capsule(r * (1 - i * 0.12), l, i === 2 ? M.black : M.joint);
    c.position.y = -l / 2;
    seg.add(c);
    seg.rotation.x = curl * (i === 0 ? 0.6 : 1);
    seg.userData.curlK = i === 0 ? 0.6 : 1;
    building.push(seg);
    parent.add(seg);
    const next = new THREE.Group();
    next.position.y = -l;
    seg.add(next);
    parent = next;
  });
  return root;
}

/** A hand, palm hanging down from the wrist pivot. side: -1 left, 1 right. */
function hand(M, side, curl) {
  const g = new THREE.Group();
  const palm = mesh(new THREE.BoxGeometry(0.07, 0.085, 0.03, 2, 2, 2), M.joint);
  palm.position.y = -0.05;
  g.add(palm);
  const back = mesh(new THREE.BoxGeometry(0.064, 0.07, 0.012), M.shellShade);
  back.position.set(0, -0.048, -0.019);
  g.add(back);
  [-0.026, -0.009, 0.009, 0.026].forEach((x, i) => {
    const f = finger(M, [0.075, 0.085, 0.08, 0.065][i], 0.0075, curl);
    f.position.set(x, -0.094, 0.002);
    g.add(f);
  });
  const thumb = finger(M, 0.06, 0.008, curl * 0.8);
  thumb.position.set(side * -0.036, -0.04, 0.014);
  thumb.rotation.z = side * -0.7;
  g.add(thumb);
  return g;
}

/**
 * Build the robot. Returns { root, joints } where joints holds every pivot by name, so a pose is just a set of
 * rotations.
 */
export function buildRobot(M, opts = {}) {
  const face = opts.face || "mirror";
  building = [];
  const root = new THREE.Group();
  const J = {};

  // Pelvis and abdomen.
  const hips = new THREE.Group();
  hips.position.y = 0.93;
  root.add(hips);
  J.hips = hips;
  const pelvis = lathe([[0.0, -0.06], [0.11, -0.06], [0.135, -0.02], [0.14, 0.03], [0.12, 0.06], [0.0, 0.06]], M.joint);
  pelvis.scale.z = 0.72;
  hips.add(pelvis);
  [-1, 1].forEach((s) => {
    const plate = ball(0.06, M.shell);
    plate.scale.set(0.7, 1, 1.2);
    plate.position.set(s * 0.125, -0.005, 0);
    hips.add(plate);
  });

  const spine = new THREE.Group();
  spine.position.y = 0.06;
  hips.add(spine);
  J.spine = spine;
  const core = mesh(new THREE.CylinderGeometry(0.078, 0.09, 0.2, 40), M.joint);
  core.scale.z = 0.72;
  core.position.y = 0.1;
  spine.add(core);
  for (let i = 0; i < 4; i++) {
    const ring = mesh(new THREE.CylinderGeometry(0.096 - i * 0.003, 0.1 - i * 0.003, 0.026, 44), M.black);
    ring.scale.z = 0.72;
    ring.position.y = 0.025 + i * 0.045;
    spine.add(ring);
  }

  // Chest shell.
  const chest = new THREE.Group();
  chest.position.y = 0.19;
  spine.add(chest);
  J.chest = chest;
  const torso = lathe(
    [[0, 0], [0.105, 0], [0.13, 0.04], [0.16, 0.11], [0.19, 0.2], [0.195, 0.255], [0.17, 0.3], [0.1, 0.33], [0.05, 0.338], [0, 0.338]],
    M.shell,
    56,
  );
  torso.scale.z = 0.66;
  chest.add(torso);
  const pec = lathe([[0, 0], [0.16, 0], [0.175, 0.05], [0.15, 0.1], [0, 0.1]], M.shellShade);
  pec.scale.set(1, 1, 0.68);
  pec.position.y = 0.17;
  chest.add(pec);
  [-1, 1].forEach((s) => {
    const trap = ball(0.07, M.shellShade);
    trap.scale.set(1.3, 0.55, 0.9);
    trap.position.set(s * 0.1, 0.315, -0.01);
    chest.add(trap);
  });
  const light = mesh(new THREE.BoxGeometry(0.09, 0.012, 0.01), M.glow);
  light.position.set(0, 0.12, 0.118);
  chest.add(light);
  const seam = mesh(new THREE.BoxGeometry(0.004, 0.25, 0.01), M.joint);
  seam.position.set(0, 0.16, 0.122);
  chest.add(seam);

  // Neck and head.
  const neck = new THREE.Group();
  neck.position.y = 0.335;
  chest.add(neck);
  J.neck = neck;
  for (let i = 0; i < 3; i++) {
    const r = capsule(0.042 - i * 0.002, 0.004, M.joint);
    r.position.y = 0.012 + i * 0.022;
    neck.add(r);
  }
  const head = new THREE.Group();
  head.position.y = 0.08;
  neck.add(head);
  J.head = head;
  const helmet = ball(0.115, M.shell);
  helmet.scale.set(0.92, 1.12, 1.02);
  helmet.position.y = 0.11;
  head.add(helmet);
  // The face. "mirror": one glossy black dome over the whole front and crown. "eyes": a black visor with two round
  // glowing eyes. "bar": a black visor with a glowing eye line.
  const wide = face === "mirror";
  const visorGeo = new THREE.SphereGeometry(
    0.118,
    56,
    36,
    Math.PI / 2 - Math.PI * (wide ? 0.46 : 0.34),
    Math.PI * (wide ? 0.92 : 0.68),
    wide ? 0.02 : Math.PI * 0.28,
    Math.PI * (wide ? 0.66 : 0.4),
  );
  const visor = mesh(visorGeo, M.black);
  visor.scale.set(0.93, 1.13, 1.04);
  visor.position.y = 0.11;
  head.add(visor);
  if (face === "bar") {
    const eyes = mesh(new THREE.BoxGeometry(0.085, 0.009, 0.012), M.glow);
    eyes.position.set(0, 0.128, 0.118);
    head.add(eyes);
  } else if (face === "eyes") {
    [-1, 1].forEach((s) => {
      const eye = ball(0.014, M.glow);
      eye.scale.set(1, 1, 0.4);
      eye.position.set(s * 0.034, 0.126, 0.121);
      head.add(eye);
    });
  }
  [-1, 1].forEach((s) => {
    const ear = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 28), M.joint);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(s * 0.106, 0.11, -0.005);
    head.add(ear);
  });

  // Arms.
  [-1, 1].forEach((s) => {
    const k = s < 0 ? "L" : "R";
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.215, 0.27, 0);
    chest.add(shoulder);
    J[`shoulder${k}`] = shoulder;
    const cap = ball(0.068, M.shell);
    cap.scale.set(1, 0.95, 1);
    shoulder.add(cap);
    const upperG = lathe([[0, -0.29], [0.042, -0.29], [0.05, -0.24], [0.056, -0.1], [0.05, -0.04], [0, -0.04]], M.shell);
    shoulder.add(upperG);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    J[`elbow${k}`] = elbow;
    elbow.add(ball(0.04, M.joint));
    const fore = lathe([[0, -0.25], [0.034, -0.25], [0.045, -0.15], [0.048, -0.05], [0.04, -0.02], [0, -0.02]], M.shell);
    elbow.add(fore);
    const foreBand = lathe([[0, -0.26], [0.036, -0.26], [0.036, -0.235], [0, -0.235]], M.joint);
    elbow.add(foreBand);
    const wrist = new THREE.Group();
    wrist.position.y = -0.27;
    elbow.add(wrist);
    J[`wrist${k}`] = wrist;
    wrist.add(ball(0.026, M.joint));
    const h = hand(M, s, 0.5);
    h.position.y = -0.012;
    wrist.add(h);
    J[`hand${k}`] = h;
  });

  // Legs.
  [-1, 1].forEach((s) => {
    const k = s < 0 ? "L" : "R";
    const hip = new THREE.Group();
    hip.position.set(s * 0.095, -0.05, 0);
    hips.add(hip);
    J[`hip${k}`] = hip;
    hip.add(ball(0.058, M.joint));
    const thigh = lathe([[0, -0.4], [0.052, -0.4], [0.066, -0.3], [0.078, -0.14], [0.072, -0.04], [0, -0.03]], M.shell);
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);
    J[`knee${k}`] = knee;
    knee.add(ball(0.05, M.joint));
    const kneecap = ball(0.04, M.shellShade);
    kneecap.scale.set(1, 1.1, 0.6);
    kneecap.position.set(0, 0, 0.04);
    knee.add(kneecap);
    const shin = lathe([[0, -0.4], [0.038, -0.4], [0.05, -0.3], [0.062, -0.14], [0.055, -0.04], [0, -0.03]], M.shell);
    knee.add(shin);
    const ankle = new THREE.Group();
    ankle.position.y = -0.42;
    knee.add(ankle);
    J[`ankle${k}`] = ankle;
    ankle.add(ball(0.034, M.joint));
    const foot = capsule(0.048, 0.15, M.black);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1, 1, 0.62);
    foot.position.set(0, -0.045, 0.05);
    ankle.add(foot);
    const sole = mesh(new THREE.BoxGeometry(0.096, 0.018, 0.23), M.rubber);
    sole.position.set(0, -0.072, 0.05);
    ankle.add(sole);
  });

  return { root, joints: J, fingers: building };
}

/** Named poses: rotations in radians for each joint. */
export const POSES = {
  stand: { shoulderL: [0, 0, -0.08], shoulderR: [0, 0, 0.08], elbowL: [-0.15, 0, 0], elbowR: [-0.15, 0, 0] },
  work: {
    shoulderL: [-0.5, 0, -0.18],
    shoulderR: [-0.5, 0, 0.18],
    elbowL: [-1.05, 0, 0.1],
    elbowR: [-1.05, 0, -0.1],
    wristL: [0.4, 0, 0],
    wristR: [0.4, 0, 0],
    head: [0.15, 0, 0],
  },
  walkA: {
    hipL: [-0.42, 0, 0], kneeL: [0.25, 0, 0], ankleL: [0.15, 0, 0],
    hipR: [0.32, 0, 0], kneeR: [0.55, 0, 0], ankleR: [-0.2, 0, 0],
    shoulderL: [0.35, 0, -0.08], shoulderR: [-0.35, 0, 0.08], elbowL: [-0.2, 0, 0], elbowR: [-0.55, 0, 0],
  },
  walkB: {
    hipL: [0.32, 0, 0], kneeL: [0.55, 0, 0], ankleL: [-0.2, 0, 0],
    hipR: [-0.42, 0, 0], kneeR: [0.25, 0, 0], ankleR: [0.15, 0, 0],
    shoulderL: [-0.35, 0, -0.08], shoulderR: [0.35, 0, 0.08], elbowL: [-0.55, 0, 0], elbowR: [-0.2, 0, 0],
  },
};

/** Set a pose: joint rotations, plus `curl` for the fingers when `fingers` is given. */
export function applyPose(joints, pose, fingers = []) {
  for (const g of Object.values(joints)) g.rotation.set(0, 0, 0);
  for (const [name, r] of Object.entries(pose)) if (Array.isArray(r)) joints[name]?.rotation.set(r[0], r[1], r[2]);
  if (typeof pose.curl === "number") for (const seg of fingers) seg.rotation.x = pose.curl * seg.userData.curlK;
}
