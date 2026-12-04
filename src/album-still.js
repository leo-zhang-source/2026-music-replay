import { ALBUMS, cover } from './data.js';
import { OPENING_ALBUM } from './collection.js';
import {
  TAU,
  COVER_ARC,
  clamp,
  mix,
  dimensions,
  project,
  recordPose,
  galleryPieces,
  pose,
  coilLight,
  ribbonAlpha,
} from './album-path.js';

function makeLabel() {
  const c = document.createElement('canvas');
  c.width = c.height = 768;
  const x = c.getContext('2d');
  x.translate(384, 384);
  x.fillStyle = x.strokeStyle = 'white';
  for (const [r, lw] of [
    [364, 3],
    [352, 1],
    [104, 2],
    [65, 2],
  ]) {
    x.lineWidth = lw;
    x.beginPath();
    x.arc(0, 0, r, 0, TAU);
    x.stroke();
  }
  function arc(text, r, angle, size, weight) {
    x.font = weight + ' ' + size + 'px "Mona Sans", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const chars = [...text],
      adv = chars.map((ch) => x.measureText(ch).width + size * 0.047);
    let a = angle - adv.reduce((v, b) => v + b, 0) / r / 2;
    for (let i = 0; i < chars.length; i++) {
      const da = adv[i] / r;
      a += da / 2;
      x.save();
      x.rotate(a);
      x.fillText(chars[i], 0, -r);
      x.restore();
      a += da / 2;
    }
  }
  arc('REPLAY 2026', 250, 0, 87, 780);
  arc('LEO ZHANG  /  SIDE A  /  33⅓ RPM', 285, Math.PI, 26, 650);
  return c;
}

function createFallback(canvas, images) {
  const c = canvas.getContext('2d');
  const label = makeLabel();
  const pieces = galleryPieces(ALBUMS.length, images.length);
  let l, dpr;
  return {
    resize(layout, density) {
      l = layout;
      dpr = density;
      canvas.width = Math.round(l.w * dpr);
      canvas.height = Math.round(l.h * dpr);
    },
    render(p, focus, time) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, l.w, l.h);
      const r = recordPose(l, p);
      const drawRecord = () => {
        c.save();
        c.translate(r.cx, r.cy);
        c.rotate(-r.rz);
        c.scale(0.93, 1);
        const g = c.createConicGradient(0.4, 0, 0);
        [
          [0, '#252328'],
          [0.17, '#161519'],
          [0.25, '#97969a'],
          [0.29, '#35343a'],
          [0.5, '#19191e'],
          [0.68, '#18181b'],
          [0.75, '#87868b'],
          [0.82, '#28272c'],
          [1, '#252328'],
        ].forEach(([k, v]) => g.addColorStop(k, v));
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, r.r, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,.13)';
        c.lineWidth = 0.7;
        for (let radius = r.r * 0.38; radius < r.r * 0.986; radius += 2.1) {
          c.beginPath();
          c.arc(0, 0, radius, 0, TAU);
          c.stroke();
        }
        c.fillStyle = p < 0.25 ? '#c3b0e7' : '#d7a38c';
        c.beginPath();
        const labelR = r.r * 0.335;
        c.arc(0, 0, labelR, 0, TAU);
        c.fill();
        c.rotate(-time * 0.095 - p * 0.69);
        c.filter = 'brightness(.12)';
        c.drawImage(label, -labelR, -labelR, 2 * labelR, 2 * labelR);
        c.filter = 'none';
        c.fillStyle = '#241b20';
        c.beginPath();
        c.arc(0, 0, Math.max(1, r.r * 0.017), 0, TAU);
        c.fill();
        c.restore();
      };
      const objs = pieces
        .map((item) => ({ z: 0, img: images[item.art], pose: pose(l, item, p, focus, time, OPENING_ALBUM) }))
        .filter((v) => v.pose);
      objs.forEach((o) => (o.z = o.pose.center[2]));
      objs.push({ z: 0, disc: true });
      objs.sort((a, b) => a.z - b.z);
      for (const o of objs) {
        if (o.disc) {
          drawRecord();
          continue;
        }
        const pose = o.pose;
        const point = (u, v) => {
          const off = pose.vertex(u, v);
          return project(
            l,
            off.map((n, i) => n + pose.center[i])
          );
        };
        const slices = pose.bend > 0.01 ? 24 : 1;
        const texture = o.img;
        if (!texture.naturalWidth) continue;
        const back = Math.cos(pose.theta) < 0 && pose.bend > 0.5;
        for (let n = 0; n < slices; n++) {
          const u0 = n / slices - 0.5,
            u1 = (n + 1) / slices - 0.5,
            mid = (u0 + u1) * 0.5;
          const tl = point(u0, 0.5),
            tr = point(u1, 0.5),
            bl = point(u0, -0.5);
          const light = mix(pose.light, coilLight(pose.theta + mid * COVER_ARC), pose.bend);
          c.save();
          c.globalAlpha = ribbonAlpha(pose, mid);
          c.transform(tr[0] - tl[0], tr[1] - tl[1], bl[0] - tl[0], bl[1] - tl[1], tl[0], tl[1]);
          if (back) {
            c.translate(1, 0);
            c.scale(-1, 1);
          }
          const sourceX = (back ? 1 - (n + 1) / slices : n / slices) * texture.naturalWidth;
          c.drawImage(
            texture,
            sourceX,
            0,
            texture.naturalWidth / slices,
            texture.naturalHeight,
            -0.002,
            0,
            1.004,
            1
          );
          c.fillStyle = 'rgba(9,6,8,' + clamp(1 - light, 0, 0.9) + ')';
          c.fillRect(-0.002, 0, 1.004, 1);
          c.restore();
        }
      }
    },
  };
}

export function createAlbumStill() {
  const canvas = document.createElement('canvas');
  canvas.className = 'album-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const images = ALBUMS.map((album) => {
    const img = new Image();
    img.src = cover(album.img);
    return img;
  });
  const renderer = createFallback(canvas, images);
  let width = 0,
    height = 0,
    lastPhase,
    lastFocus,
    ready = false;
  function update(phase, focus) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (width !== w || height !== h) {
      width = w;
      height = h;
      lastFocus = undefined;
      renderer.resize(dimensions(w, h), Math.min(devicePixelRatio || 1, 1.75));
    }
    if (lastPhase === phase && lastFocus === focus && ready) return;
    lastPhase = phase;
    lastFocus = focus;
    ready = images.every((img) => img.complete && img.naturalWidth);
    renderer.render(phase, focus, 0);
  }
  for (const img of images) {
    img.addEventListener('load', () => {
      if (!ready && lastPhase !== undefined) update(lastPhase, lastFocus);
    });
  }
  return { canvas, update };
}
