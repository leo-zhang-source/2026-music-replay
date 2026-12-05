// The entrance: every cover rides one of several orbits around the record.
// Each ring is described on its own (size, how far it is opened, how far it is
// turned, speed, share of the cards) and can be edited freely in Direct mode.
//
// Whatever the settings, covers never meet:
//  - every ring sits on its own sphere, and rings that ask for the same size
//    are nudged apart by a small gap;
//  - covers lie flat against their sphere, so rings can cross at any angle;
//  - a cover is never wider than the room it has on its ring, measured on its
//    diagonal, so it may sit at any angle.
const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const CARD_MAX = 0.85;
export const MIN_RADIUS = 2.3;

// lean: 0 = seen edge-on (a line), 90 = seen face-on (a circle). turn: degrees, anticlockwise.
export const PRESETS = {
  Atom: [
    { radius: 3.46, lean: 21, turn: 0, speed: 1.05, share: 1, size: 1 },
    { radius: 3.7, lean: 21, turn: 60, speed: 1, share: 1, size: 1 },
    { radius: 3.94, lean: 21, turn: -60, speed: 0.95, share: 1, size: 1 },
  ],
  Saturn: [
    { radius: 2.9, lean: 24, turn: -4, speed: 1.5, share: 0.7, size: 1 },
    { radius: 4.1, lean: 24, turn: -4, speed: 1, share: 1, size: 1 },
    { radius: 5.3, lean: 24, turn: -4, speed: 0.7, share: 1.3, size: 1 },
  ],
  Gyroscope: [
    { radius: 3.3, lean: 80, turn: 0, speed: 1.1, share: 1, size: 1 },
    { radius: 3.6, lean: 12, turn: 0, speed: -1, share: 1, size: 1 },
    { radius: 3.9, lean: 12, turn: 90, speed: 0.9, share: 1, size: 1 },
  ],
};
export const DEFAULT_RINGS = PRESETS.Atom;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function buildRings(count, spec = DEFAULT_RINGS, facing = 0) {
  if (!spec.length) spec = DEFAULT_RINGS;
  // Covers turned toward the viewer poke out of their sphere, so the spheres spread to make room.
  const gap = 0.24 + 0.72 * facing;
  const order = spec.map((_, i) => i).sort((a, b) => spec[a].radius - spec[b].radius || a - b);
  const R = []; let last = -Infinity;
  for (const i of order) { R[i] = Math.max(MIN_RADIUS, spec[i].radius, last + gap); last = R[i]; }
  // share out the covers
  const shares = spec.map((r) => Math.max(0.05, r.share ?? 1)), total = shares.reduce((a, b) => a + b, 0);
  const exact = shares.map((s) => (count * s) / total), n = exact.map(Math.floor);
  const byRemainder = exact.map((e, i) => [e - n[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; n.reduce((a, b) => a + b, 0) < count; k++) n[byRemainder[k % n.length][1]]++;
  const rings = spec.map((r, i) => {
    const chord = n[i] > 1 ? 2 * R[i] * Math.sin(Math.PI / n[i]) : 2 * R[i];
    return {
      // Room on the ring, less the float, measured on the cover's diagonal with a margin for hover growth.
      i, R: R[i], n: n[i], size: Math.min((chord - 0.1) * 0.62, CARD_MAX * clamp(r.size ?? 1, 0.3, 1.3)),
      speed: r.speed ?? 1, phase: i * 0.7, lean: clamp(r.lean ?? 21, 0, 90) * RAD, turn: (r.turn ?? 0) * RAD,
    };
  });
  // Deal covers round the rings in turn so each ring gets a mix of kinds.
  const slots = [], left = n.slice();
  for (let c = 0, ring = 0; c < count; c++) {
    while (!left[ring]) ring = (ring + 1) % rings.length;
    slots.push({ ring, j: n[ring] - left[ring] });
    left[ring]--; ring = (ring + 1) % rings.length;
  }
  return { rings, slots, inner: Math.min(...R), outer: Math.max(...R) };
}

// ring plane (x, z) -> lean about X (far side rises) -> turn about the line of sight
function placer(ring) {
  const tx = Math.cos(ring.lean), ty = Math.sin(ring.lean), rc = Math.cos(ring.turn), rs = Math.sin(ring.turn);
  return (x, y, z) => {
    const y1 = y * tx - z * ty, z1 = y * ty + z * tx;
    return [x * rc - y1 * rs, x * rs + y1 * rc, z1];
  };
}

// A point on the ring's path, for drawing guides.
export function ringPoint(ring, a) { return placer(ring)(Math.cos(a) * ring.R, 0, Math.sin(a) * ring.R); }

// Where one cover is and which way it faces: centre p and the right / up / normal
// axes, in ring-system space (before scale and offset).
export function orbitPose(ring, j, angle, { facing = 0, lift = 0, upright = true } = {}) {
  const a = (j * TAU) / Math.max(1, ring.n) + ring.phase + angle * ring.speed;
  const cs = Math.cos(a), sn = Math.sin(a);          // sin > 0 is the half nearest the viewer
  const f = a + 0.5 * facing * Math.sin(2 * a);      // turn the cover a little toward the viewer
  const nx = Math.cos(f), nz = Math.sin(f), place = placer(ring);
  const p = place(cs * ring.R, lift, sn * ring.R), normal = place(nx, 0, nz);
  let right = place(nz, 0, -nx), up = place(0, 1, 0);
  if (upright) {
    // Stay flat against the sphere but turn within that plane until the cover stands upright, like a label on a globe.
    const d = normal[1], ux = -d * normal[0], uy = 1 - d * normal[1], uz = -d * normal[2], len = Math.hypot(ux, uy, uz);
    if (len > 0.05) {
      up = [ux / len, uy / len, uz / len];
      right = [up[1] * normal[2] - up[2] * normal[1], up[2] * normal[0] - up[0] * normal[2], up[0] * normal[1] - up[1] * normal[0]];
    }
  }
  return { p, right, up, normal, near: (p[2] / ring.R + 1) / 2 };
}
