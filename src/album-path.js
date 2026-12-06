export const TAU = Math.PI * 2;
export const STEP = TAU / 10;
export const COVER_ARC = STEP * 0.957;      // a slightly wider seam, so each portrait reads as its own sleeve
// Where the ribbon fades in at the top and out at the bottom (radians along the coil).
// The fades are long, so neither end stops in a hard edge.
export const tail = Object.freeze({ top: -4.72, upperSolid: -3.45, lowerSolid: 2.3, bottom: 3.67 });
// Arriving: how much of the coil is mid-appearance at once (radians).
const REACH = 2.6;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrap = (i, n = 8) => ((i % n) + n) % n;
const signed = (n, period) => wrap(n + period / 2, period) - period / 2;
const zoom = (d, z) => d / (d - z);

export function dimensions(w, h) {
  const portrait = w / h < 0.94,
    flat = !portrait && h < 510;
  const rail = portrait ? 0 : clamp(w * 0.029, 23, 47),
    avail = w - rail;
  const radius = portrait ? Math.min(w * 0.439, h * 0.242) : Math.min(avail * 0.253, h * 0.51);
  const cx = portrait ? w * 0.487 : rail + avail * 0.363;
  const cy = h * (portrait ? 0.278 : flat ? 0.523 : 0.527);
  return { w, h, portrait, flat, rail, avail, radius, cx, cy, d: h * 1.64 };
}
export function world(l, x, y, z) {
  const ratio = 1 - z / l.d;
  return [(x - l.w / 2) * ratio, (l.h / 2 - y) * ratio, z];
}
export function project(l, v) {
  const k = zoom(l.d, v[2]);
  return [l.w / 2 + v[0] * k, l.h / 2 - v[1] * k];
}
const blend3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function headroom(angle) {
  return smooth(tail.top, tail.upperSolid, angle) * (1 - smooth(tail.lowerSolid, tail.bottom, angle));
}
export function coilLight(a) {
  const frontal = (1 + Math.cos(a)) * 0.5;
  return 0.425 + 0.565 * smooth(0.09, 0.87, frontal) + 0.023 * Math.cos(a + 0.7);
}

// The angular coordinate is never wrapped for height. A full revolution drops one pitch.
export function coilPoint(l, angle, v = 0) {
  const r = l.radius,
    sn = Math.sin(angle),
    cs = Math.cos(angle);
  const pitch = r * (l.portrait ? 1.09 : 1.145) * (l.pitchK ?? 1);
  const rise = pitch / TAU;
  const cant = 0.05 * (l.leanK ?? 1),
    cosCant = Math.cos(cant),
    sinCant = Math.sin(cant);
  const slope = rise / r,
    unit = 1 / Math.hypot(1, slope);
  const vertical = v * r * 0.677;
  // The top edge leans forward along the tangent. This keeps printed squares perpendicular to the track.
  const x = r * sn + vertical * slope * cs * unit;
  const y = -rise * angle + vertical * unit;
  const z = (r * cs - vertical * slope * sn * unit) * 0.47;
  const pivot = world(l, l.cx, l.cy, z);
  return [pivot[0] + x * cosCant + y * sinCant, pivot[1] + y * cosCant - x * sinCant, z];
}
function entrance(l, index, album, time, start) {
  const extra = index - 8,
    outer = album || extra < 8;
  const raw = album
    ? ((index - start) * TAU) / 8 + 0.21
    : outer
      ? ((extra - start + 0.5) * TAU) / 8 + 0.21
      : ((extra - 8) * TAU) / 16 + 0.09;
  const phase = raw + 0.065 * Math.sin(time * 0.32);
  const sn = Math.sin(phase),
    cs = Math.cos(phase),
    near = (1 + cs) * 0.5;
  const rx = l.avail * (l.portrait ? (outer ? 0.423 : 0.35) : outer ? 0.444 : 0.395);
  const rz = l.h * (outer ? 0.125 : 0.092);
  const depth = cs * rz - (outer ? 0 : l.h * 0.07),
    pivot = world(l, l.rail + l.avail * 0.51, l.h * (l.portrait ? 0.45 : 0.562), depth);
  const x = sn * rx,
    y =
      cs * l.h * (outer ? (l.portrait ? 0.084 : 0.107) : l.portrait ? 0.056 : 0.068) -
      0.037 * x -
      (outer ? 0 : l.h * 0.032);
  const center = [pivot[0] + x, pivot[1] - y, depth];
  const size =
    (outer ? 1 : 0.72) *
    Math.min(l.h * (l.portrait ? 0.125 : 0.15), l.avail * (l.portrait ? 0.21 : 0.125)) *
    (0.84 + 0.19 * near);
  const yaw = sn * 0.98,
    roll = -0.06 * sn - 0.035;
  const edge = (u, v) => [
    size * (u * Math.cos(yaw) * Math.cos(roll) - v * Math.sin(roll)),
    size * (u * Math.cos(yaw) * Math.sin(roll) + v * Math.cos(roll)),
    size * (-u * Math.sin(yaw) + v * 0.08),
  ];
  return { center, edge, outer, near, phase, light: (outer ? 0.56 : 0.41) + near * (outer ? 0.44 : 0.38) };
}
export function galleryPieces(albumCount, itemCount) {
  const pieces = [];
  for (let i = 0; i < itemCount; i++) pieces.push({ count: albumCount, art: i, copy: 0 });
  for (const copy of [-1, 1]) for (let i = 0; i < albumCount; i++) pieces.push({ count: albumCount, art: i, copy });
  return pieces;
}
export function pose(l, item, p, focus, clock, start = 5, entryPose) {
  const i = item.art,
    isAlbum = i < item.count,
    from = entryPose || entrance(l, i, isAlbum, clock, start);
  if (!isAlbum) {
    const fade = 1 - smooth(0.22 + (i % 4) * 0.025, 0.67 + (i % 3) * 0.018, p);
    if (fade <= 0.002) return null;
    const retreat = smooth(0.12, 0.73, p),
      scale = 1 - 0.43 * retreat;
    const center = [
      from.center[0] * scale,
      from.center[1] + l.h * 0.048 * retreat,
      from.center[2] - l.h * 0.56 * retreat,
    ];
    return {
      center,
      vertex: (u, v) => from.edge(u, v).map((n) => n * scale),
      theta: 0,
      bend: 0,
      alpha: fade * (from.outer ? 1 : 0.8),
      light: from.light,
    };
  }
  // Three copies share the eight real textures. The 24-slot recycling seam is outside both visible ends.
  // Later albums sit higher on the coil, so scrolling on brings each one down to the front.
  const rel = signed(i + item.copy * item.count - focus, 3 * item.count),
    rest = -rel * STEP;
  // Arriving: the ribbon grows down the coil from the top, from nothing to whole. A front
  // sweeps downward; each sleeve appears as the front reaches it, in its own place, growing the last
  // little way to full size. Sleeves almost touch on the coil, so one that slid along it while arriving
  // would cut through its neighbour. It waits until the record has settled.
  const t = smooth(0.26, 1, p),
    front = mix(tail.top - 0.3, tail.bottom + REACH + 0.3, t),
    q = clamp((front - rest) / REACH);
  if (q <= 0) return null;
  const theta = rest, grow = 0.84 + 0.16 * smooth(0, 0.9, q);
  const mask = Math.max(
    headroom(theta - COVER_ARC * 0.5),
    headroom(theta),
    headroom(theta + COVER_ARC * 0.5)
  );
  if (mask < 0.003) return null;
  const center = coilPoint(l, theta);
  const edge = (u, v) => {
    const q = coilPoint(l, theta + u * COVER_ARC * grow, v * grow);
    return [q[0] - center[0], q[1] - center[1], q[2] - center[2]];
  };
  return { center, vertex: edge, theta, alpha: smooth(0, 0.6, q), bend: 1, light: 1 };
}
export function ribbonAlpha(pose, u) {
  return pose.alpha * mix(1, headroom(pose.theta + u * COVER_ARC), pose.bend);
}
export function recordPose(l, p) {
  const t = smooth(0.04, 0.91, p),
    { w, h, portrait, radius } = l;
  const radius0 = Math.min(h * (portrait ? 0.13 : 0.159), l.avail * 0.2);
  const radius1 = portrait ? Math.min(w * 0.345, h * 0.185) : Math.min(h * 0.322, l.avail * 0.222);
  return {
    cx: mix(l.rail + l.avail * 0.51, l.cx + radius * 0.004, t),
    cy: mix(h * (portrait ? 0.444 : 0.554), l.cy - radius * (portrait ? 0.11 : 0.108), t),
    r: mix(radius0, radius1, t),
    rx: mix(-0.25, -0.11, t),
    ry: mix(-0.28, -0.31, t),
    rz: mix(-0.12, -0.105, t),
    t,
  };
}
