// Procedural animation loops for the robot. Each returns a full pose (joint rotations) plus a root offset for a
// time t in [0, 1); every loop ends where it starts.

const TAU = Math.PI * 2;

export function walk(t) {
  const p = t * TAU;
  const s = Math.sin(p);
  const c = Math.cos(p);
  const swingL = Math.max(0, c);
  const swingR = Math.max(0, -c);
  return {
    pose: {
      hipL: [-0.42 * s, 0, 0.02],
      hipR: [0.42 * s, 0, -0.02],
      kneeL: [0.12 + 0.75 * swingL * (0.6 + 0.4 * Math.max(0, s)), 0, 0],
      kneeR: [0.12 + 0.75 * swingR * (0.6 + 0.4 * Math.max(0, -s)), 0, 0],
      ankleL: [0.18 * s - 0.1 * swingL, 0, 0],
      ankleR: [-0.18 * s - 0.1 * swingR, 0, 0],
      shoulderL: [0.38 * s, 0, -0.1],
      shoulderR: [-0.38 * s, 0, 0.1],
      elbowL: [-0.35 - 0.25 * Math.max(0, -s), 0, 0],
      elbowR: [-0.35 - 0.25 * Math.max(0, s), 0, 0],
      wristL: [0.1, 0, 0],
      wristR: [0.1, 0, 0],
      hips: [0.04, 0.12 * s, 0.03 * c],
      spine: [0.03, -0.1 * s, -0.02 * c],
      chest: [0.02, -0.06 * s, 0],
      head: [0.04, 0.06 * s, 0],
      curl: 0.55,
    },
    y: -0.022 * Math.abs(Math.cos(p)) + 0.004,
  };
}

export function work(t) {
  const p = t * TAU;
  return {
    pose: {
      shoulderL: [-0.62 + 0.06 * Math.sin(p * 2), 0.1, -0.2],
      shoulderR: [-0.62 + 0.06 * Math.sin(p * 2 + 1.7), -0.1, 0.2],
      elbowL: [-1.15 + 0.12 * Math.sin(p * 3), 0.25, 0.1],
      elbowR: [-1.15 + 0.12 * Math.sin(p * 3 + 2), -0.25, -0.1],
      wristL: [0.45 + 0.2 * Math.sin(p * 4), 0, 0.15 * Math.sin(p * 2)],
      wristR: [0.45 + 0.2 * Math.sin(p * 4 + 1.3), 0, -0.15 * Math.sin(p * 2 + 1)],
      head: [0.32 + 0.05 * Math.sin(p), 0.22 * Math.sin(p), 0],
      neck: [0.05, 0.08 * Math.sin(p), 0],
      chest: [0.04, 0.05 * Math.sin(p), 0],
      spine: [0.03, 0.04 * Math.sin(p), 0],
      hipL: [-0.02, 0, 0.03],
      hipR: [-0.02, 0, -0.03],
      kneeL: [0.05, 0, 0],
      kneeR: [0.05, 0, 0],
      curl: 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(p * 4)),
    },
    y: 0,
  };
}

export function idle(t) {
  const p = t * TAU;
  const shift = Math.sin(p);
  return {
    pose: {
      hips: [0, 0.06 * shift, 0.04 * shift],
      spine: [0.02 + 0.015 * Math.sin(p * 2), -0.04 * shift, -0.03 * shift],
      chest: [0.02 * Math.sin(p * 2), 0, 0],
      head: [0.06 + 0.04 * Math.sin(p * 2), 0.45 * Math.sin(p), 0.04 * Math.sin(p)],
      shoulderL: [0.04 * Math.sin(p * 2), 0, -0.1 - 0.02 * shift],
      shoulderR: [0.04 * Math.sin(p * 2 + 1), 0, 0.1 - 0.02 * shift],
      elbowL: [-0.18, 0, 0],
      elbowR: [-0.18, 0, 0],
      hipL: [0.02, 0, -0.03 * shift + 0.02],
      hipR: [0.02, 0, -0.03 * shift - 0.02],
      kneeL: [0.04 + 0.08 * Math.max(0, shift), 0, 0],
      kneeR: [0.04 + 0.08 * Math.max(0, -shift), 0, 0],
      curl: 0.45,
    },
    y: -0.006 * Math.max(0, Math.abs(shift)),
  };
}
