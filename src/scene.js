import * as THREE from 'three';
import { OBJECTS, ROOMS, COUNTS } from './collection.js';
import { PLATE_VERT, PLATE_FRAG, DISC_VERT, DISC_FRAG, WALL_VERT, WALL_FRAG, FLOOR_FRAG, HARD_VERT, HARD_FRAG, STAFF_VERT, STAFF_FRAG } from './shaders.js';
import { ARTISTS, SONGS, ALBUMS, MONTHS, MILESTONES, PLAYLISTS, KIND, OWNER, fmt } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIO = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
// Rests on whole numbers so every object gets a held beat while scrolling.
const plateau = (f) => { const i = Math.floor(f); return i + smooth(0.2, 0.8, f - i); };

const D = 6; // corridor spacing between months

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler(), _qg = new THREE.Quaternion();
const setEuler = (q, x, y, z) => q.setFromEuler(_e.set(x, y, z, 'YXZ'));
const mkState = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, a: 0, dim: 0, blur: 0, round: 0.035, dis: 1, frame: 0 });
const mixState = (o, a, b, t) => {
  o.p.lerpVectors(a.p, b.p, t); o.q.slerpQuaternions(a.q, b.q, t);
  for (const k of ['s', 'a', 'dim', 'blur', 'round', 'dis', 'frame']) o[k] = lerp(a[k], b[k], t);
};

function mulberry(seed) {
  return () => { let t = (seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The dominant colour of a picture, pulled into a range that works as a colour field.
function toneOf(img) {
  const c = document.createElement('canvas'); c.width = c.height = 20;
  const x = c.getContext('2d', { willReadFrequently: true });
  try {
    x.drawImage(img, 0, 0, 20, 20);
    const d = x.getImageData(0, 0, 20, 20).data;
    let r = 0, g = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255;
      const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2;
      const sat = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1) + 1e-5);
      const wt = Math.pow(sat, 1.6) * (1 - Math.abs(l - 0.5) * 1.4) + 0.015;
      r += R * wt; g += G * wt; b += B * wt; w += wt;
    }
    const col = new THREE.Color().setRGB(r / w, g / w, b / w, THREE.SRGBColorSpace);
    const hsl = {}; col.getHSL(hsl, THREE.SRGBColorSpace);
    col.setHSL(hsl.h, clamp(hsl.s * 1.25, 0.42, 0.82), clamp(hsl.l, 0.46, 0.6), THREE.SRGBColorSpace);
    return col;
  } catch { return new THREE.Color(0xe8502e); }
}

function loadImage(url, timeout = 14000) {
  return new Promise((res, rej) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
    const t = setTimeout(() => rej(new Error('timeout')), timeout);
    img.onload = () => { clearTimeout(t); res(img); };
    img.onerror = () => { clearTimeout(t); rej(new Error('load')); };
    img.src = url;
  });
}

// Stand-in sleeve for a picture that would not load: the title, set on a field.
function standIn(title, seed) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'); const r = mulberry(seed);
  const h = Math.floor(r() * 360);
  x.fillStyle = `hsl(${h} 45% 34%)`; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 2;
  for (let i = 1; i < 9; i++) { x.beginPath(); x.arc(256, 256, i * 30, 0, TAU); x.stroke(); }
  x.fillStyle = '#f2eee6'; x.font = '600 40px "Mona Sans", sans-serif'; x.textBaseline = 'top';
  const words = String(title).split(' '); let line = '', y = 40;
  for (const w of words) { if (x.measureText(line + w).width > 420) { x.fillText(line, 40, y); y += 48; line = ''; } line += w + ' '; }
  x.fillText(line, 40, y);
  return c;
}

export class Gallery {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 220);
    this.camPos = new THREE.Vector3(0, 0, 11); this.camLook = new THREE.Vector3();
    this._cp = [new THREE.Vector3(), new THREE.Vector3()]; this._cl = [new THREE.Vector3(), new THREE.Vector3()];
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();

    this.pressAngle = 0;
    this.pressTilt = new THREE.Quaternion();
    this.pressOrigin = new THREE.Vector3();
    this.time = 0; this.intro = 0; this.started = false; this.snap = true;
    this.k = 0; this.u = 0; this.b = 0;
    this.mx = 0; this.my = 0; this.smx = 0; this.smy = 0;
    this.yaw = 0; this.pitch = 0; this.vyaw = 0; this.vpitch = 0; this.spin = 0; this.vspin = 0;
    this.selected = null; this.hover = null; this.dimAll = 0; this.playing = 0; this.recSpin = 0;
    this.focus = { artists: 0, songs: 0, albums: 0, months: 0, milestones: 0 };
    this.weights = new Array(ROOMS.length).fill(0); this.weights[0] = 1;
    this.sw = this.weights.slice();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.defaultTone = new THREE.Color(0xbba7fb);

    this.wall = { cx: 0, cz: 2, R: 9, step: 0.37, phi0: 0.2, y: 0.2, plate: 2.35 };
    this.spec = new Float32Array(16); this.level = 0; // live spectrum of whatever is playing
    this.buildPlates(); this.buildOrbits(); this.buildRecord(); this.buildDiscs(); this.buildRoom(); this.buildCorridor(); this.buildMeters(); this.buildTonearm();
    this.resize();
  }

  /* ---------- construction ---------- */

  buildPlates() {
    const rnd = mulberry(20260);
    this.blank = new THREE.DataTexture(new Uint8Array([40, 38, 36, 255]), 1, 1); this.blank.needsUpdate = true;
    this.clear = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); this.clear.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.plates = []; this.byId = {}; this.meshes = [];
    for (const o of OBJECTS) {
      const uniforms = {
        map: { value: this.blank }, uAspect: { value: o.aspect }, uRound: { value: 0.035 }, uOpacity: { value: 0 }, uDim: { value: 0 },
        uBlur: { value: 0 }, uDis: { value: 1 }, uFrame: { value: 0 }, uHover: { value: 0 }, uLoaded: { value: 0 },
        uSeed: { value: rnd() * 100 }, uTone: { value: new THREE.Color(0x2a2724) },
      };
      const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: PLATE_VERT, fragmentShader: PLATE_FRAG, transparent: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; mesh.frustumCulled = false;
      const pl = { ...o, mesh, u: uniforms, cur: mkState(), tgt: mkState(), A: mkState(), B: mkState(), tone: this.defaultTone, hov: 0,
        r1: rnd(), r2: rnd(), r3: rnd(), r4: rnd() };
      mesh.userData.plate = pl; this.scene.add(mesh);
      this.plates.push(pl); this.byId[pl.id] = pl; this.meshes.push(mesh);
    }
    const cloud = this.plates.filter((p) => p.cloud);
    // spread kinds evenly through the cloud so no side of it is all portraits
    const order = cloud.map((p, i) => ({ p, k: (i * 0.6180339887) % 1 })).sort((a, b) => a.k - b.k);
    order.forEach((o, i) => (o.p.ci = i));
    this.cloudN = cloud.length;
    // the closing image: every plate set in three rings around the record
    const radii = [2.04, 3.13, 4.22], total = radii.reduce((a, b) => a + b, 0);
    const counts = radii.map((r) => Math.round((this.cloudN * r) / total));
    counts[2] += this.cloudN - counts.reduce((a, b) => a + b, 0);
    const totalMin = PLAYLISTS.reduce((a, p) => a + p.minutes, 0);
    const piles = PLAYLISTS.map((p) => Math.max(2, Math.round((this.cloudN * p.minutes) / totalMin)));
    for (let i = 0; piles.reduce((a, b) => a + b, 0) !== this.cloudN; i++) piles[i % 3] += piles.reduce((a, b) => a + b, 0) < this.cloudN ? 1 : -1;
    this.stacks = []; piles.forEach((n, col) => { for (let j = 0; j < n; j++) this.stacks.push({ col, j }); });
    this.press = [];
    radii.forEach((r, k) => {
      const halfStep = Math.PI / counts[k];
      // Neighbouring tangent squares stay apart even at maximum hover enlargement.
      const chordLimit = 2 * r * Math.sin(halfStep) / (Math.cos(halfStep) + Math.sin(halfStep));
      const size = Math.min(0.91, chordLimit * 0.88);
      for (let j = 0; j < counts[k]; j++) this.press.push({ r, a: j * TAU / counts[k] + k * 0.4, size });
    });
  }

  buildOrbits() {
    this.orbits = [0, 1].map((lane) => {
      const points = Array.from({ length: 144 }, (_, i) => {
        const a = i * TAU / 144;
        return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      });
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const material = new THREE.LineBasicMaterial({ color: lane ? 0xa696c7 : 0xd5c7fb, transparent: true, depthWrite: false });
      const ring = new THREE.LineLoop(geometry, material);
      ring.matrixAutoUpdate = false;
      this.scene.add(ring);
      return ring;
    });
  }

  // Both the sleeves and their hanging rails use this elliptical orbit.
  orbitBasis(lane) {
    const halfWidth = 11 * Math.tan(35 * Math.PI / 360) * this.aspect * this.fit;
    const wide = Math.min(6.05, halfWidth * (this.tall ? 0.79 : 0.82));
    return {
      x: wide * (lane ? 0.84 : 1), tilt: this.tall ? 0.28 : 0.33,
      drop: (this.tall ? 0.87 : 0.72) * (lane ? 0.68 : 1),
      z: lane ? 1.35 : 2.03, y: lane ? 0.20 : -0.08, depth: lane ? -0.82 : 0
    };
  }

  makeLabel(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d'); x.translate(512, 512); x.fillStyle = x.strokeStyle = '#fff';
    draw(x);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }

  discMaterial(extra = {}) {
    const uniforms = {
      uLabelMap: { value: this.clear }, uArtMap: { value: this.blank }, uSpin: { value: 0 }, uOpacity: { value: 0 }, uMetal: { value: 0 }, uLit: { value: 1 },
      uArtMix: { value: 0 }, uLabelR: { value: 0.36 }, uDim: { value: 0 }, uLight: { value: 0.9 }, uHole: { value: 0.018 },
      uLabel: { value: this.defaultTone.clone() }, uInk: { value: new THREE.Color(0x0b0a09) }, uTint: { value: new THREE.Color(1, 0.78, 0.4) }, ...extra,
    };
    return new THREE.ShaderMaterial({ uniforms, vertexShader: DISC_VERT, fragmentShader: DISC_FRAG, transparent: true, side: THREE.DoubleSide });
  }

  buildRecord() {
    this.discGeo = new THREE.PlaneGeometry(2, 2);
    const mat = this.discMaterial();
    const mesh = new THREE.Mesh(this.discGeo, mat); mesh.frustumCulled = false; this.scene.add(mesh);
    const st = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, a: 0, dim: 0, art: 0 });
    this.rec = { mesh, u: mat.uniforms, cur: st(), tgt: st(), A: st(), B: st(), label: this.defaultTone.clone() };
  }

  paintLabels() {
    const arc = (x, text, radius, mid, px, weight = 600, wdth = 118) => {
      x.font = `${weight} ${px}px "Mona Sans", "Helvetica Neue", sans-serif`; x.fontStretch = wdth >= 120 ? 'expanded' : wdth >= 108 ? 'semi-expanded' : 'normal';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const widths = [...text].map((ch) => x.measureText(ch).width + px * 0.06);
      const totalA = widths.reduce((a, b) => a + b, 0) / radius; let a = mid - totalA / 2;
      [...text].forEach((ch, i) => { const w = widths[i] / radius; a += w / 2; x.save(); x.rotate(a); x.translate(0, -radius); x.fillText(ch, 0, 0); x.restore(); a += w / 2; });
    };
    this.rec.u.uLabelMap.value = this.makeLabel((x) => {
      x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 486, 0, TAU); x.stroke();
      x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 150, 0, TAU); x.stroke();
      arc(x, 'REPLAY 2026', 350, 0, 132, 800, 125);
      arc(x, 'A YEAR IN SOUND  ·  SIDE A  ·  33⅓ RPM', 222, Math.PI, 44, 500, 110);
      x.save(); x.rotate(Math.PI); arc(x, OWNER.toUpperCase() + '  ·  STEREO', 430, 0, 40, 500, 110); x.restore();
    });
    const ring = (x, r, w = 4, dash) => { x.lineWidth = w; x.setLineDash(dash || []); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); x.setLineDash([]); };
    const spokes = (x, n, r0, r1, w = 5, alt = 0) => { x.lineWidth = w; for (let k = 0; k < n; k++) { const a = (k / n) * TAU, q = alt && k % 2 ? r0 + alt : r0; x.beginPath(); x.moveTo(Math.cos(a) * q, Math.sin(a) * q); x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); x.stroke(); } };
    const motif = [
      (x) => spokes(x, 60, 442, 484, 5),
      (x) => { ring(x, 432, 3); ring(x, 458, 3); ring(x, 484, 3); },
      (x) => { for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; x.beginPath(); x.arc(Math.cos(a) * 458, Math.sin(a) * 458, 9, 0, TAU); x.fill(); } },
      (x) => spokes(x, 36, 418, 486, 7, 34),
      (x) => { ring(x, 452, 16, [34, 20]); },
      (x) => { ring(x, 486, 3); ring(x, 472, 3); for (let k = 0; k < 12; k++) { x.save(); x.rotate((k / 12) * TAU); x.translate(0, -438); x.rotate(Math.PI / 4); x.fillRect(-11, -11, 22, 22); x.restore(); } },
      (x) => { for (let k = 0; k < 24; k++) { x.save(); x.rotate((k / 24) * TAU); x.beginPath(); x.moveTo(-14, -488); x.lineTo(14, -488); x.lineTo(0, -428); x.fill(); x.restore(); } },
      (x) => { ring(x, 488, 3); x.lineWidth = 12; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; x.beginPath(); x.arc(0, 0, 452, a, a + 0.5); x.stroke(); } },
      (x) => { ring(x, 478, 5, [8, 14]); ring(x, 446, 5, [8, 14]); },
      (x) => { spokes(x, 96, 424, 482, 3); ring(x, 492, 4); },
    ];
    this.discs.forEach((d) => {
      d.u.uLabelMap.value = this.makeLabel((x) => {
        // the label fills the whole texture; keep the art inside the playable part of a big-hole single
        const txt = fmt(d.data.n), fit = d.hole ? 0.74 : 1, px = (txt.length > 6 ? 226 : txt.length > 5 ? 256 : 310) * fit;
        motif[d.i](x);
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fontStretch = 'condensed'; x.font = `600 ${px}px "Mona Sans", sans-serif`;
        x.fillText(txt, 0, d.hole ? -235 : -28);
        x.fontStretch = 'normal'; x.font = `500 ${d.hole ? 50 : 58}px "Geist Mono", monospace`;
        x.fillText(KIND[d.data.kind].unit, 0, d.hole ? 250 : 186);
      });
    });
    this.monthText.forEach((t) => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
      x.font = '700 330px "Mona Sans", sans-serif'; x.fontStretch = 'expanded'; x.textAlign = 'left';
      const w = x.measureText(t.m.short).width; const sc = Math.min(1, 980 / w);
      x.save(); x.scale(sc, 1); x.fillText(t.m.short, 10 / sc, 330); x.restore();
      x.fontStretch = 'normal'; x.font = '500 54px "Songti SC", "Noto Serif SC", serif'; x.fillText(t.m.zh, 22, 430);
      const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; t.mesh.material.map = tex; t.mesh.material.needsUpdate = true;
    });
  }

  buildDiscs() {
    // ten different pressings: LPs, ten-inches and big-hole singles, dark labels and metal labels
    const spec = [
      { t: [1.0, 0.74, 0.36], lr: 0.56 }, { t: [1.0, 0.82, 0.52], lr: 0.5, size: 0.92, inv: 1 }, { t: [0.95, 0.66, 0.3], lr: 0.6 },
      { t: [1.0, 0.6, 0.24], lr: 0.54, size: 0.96, inv: 1 }, { t: [1.0, 0.5, 0.4], lr: 0.5, size: 0.8, hole: 0.1 }, { t: [1.0, 0.78, 0.42], lr: 0.58, inv: 1 },
      { t: [0.98, 0.9, 0.7], lr: 0.52 }, { t: [0.55, 0.92, 0.76], lr: 0.6, size: 0.92, inv: 1 }, { t: [1.0, 0.45, 0.52], lr: 0.5, size: 0.8, hole: 0.1 },
      { t: [0.86, 0.9, 1.0], lr: 0.62, size: 1.08 },
    ];
    this.discs = MILESTONES.map((data, i) => {
      const sp = spec[i], mat = this.discMaterial({ uLabelR: { value: sp.lr }, uMetal: { value: 1 }, uHole: { value: sp.hole || 0.018 } });
      const U = mat.uniforms, dark = [0.012, 0.012, 0.014], soft = sp.t.map((v) => v * 0.82);
      U.uTint.value.setRGB(...sp.t); U.uLabel.value.setRGB(...(sp.inv ? soft : dark)); U.uInk.value.setRGB(...(sp.inv ? dark : sp.t));
      const mesh = new THREE.Mesh(this.discGeo, mat); mesh.visible = false; mesh.frustumCulled = false; this.scene.add(mesh);
      return { i, data, mesh, u: U, size: sp.size || 1, hole: sp.hole || 0, p: new THREE.Vector3(i * 2, 0, 0), q: new THREE.Quaternion(), s: 1, lit: 0, first: true };
    });
  }

  buildRoom() {
    const W = this.wall, seg = 120, a0 = -2.2, a1 = 2.4, y0 = -2.4, y1 = 3.4;
    const pos = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = lerp(a0, a1, i / seg), x = W.cx + Math.sin(a) * W.R, z = W.cz - Math.cos(a) * W.R;
      pos.push(x, y0, z, x, y1, z);
      if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.roomU = { uOn: { value: 0 }, uShift: { value: W.phi0 }, uStep: { value: W.step }, uRw: { value: W.R }, uPlate: { value: W.plate }, uPlateY: { value: W.y }, uCenter: { value: new THREE.Vector2(W.cx, W.cz) }, uFocus: { value: 0 }, uTones: { value: ALBUMS.map(() => new THREE.Color(0.5, 0.5, 0.5)) } };
    const mk = (frag) => new THREE.ShaderMaterial({ uniforms: this.roomU, vertexShader: WALL_VERT, fragmentShader: frag, transparent: true, side: THREE.DoubleSide });
    this.wallMesh = new THREE.Mesh(g, mk(WALL_FRAG)); this.wallMesh.renderOrder = -2; this.wallMesh.frustumCulled = false;
    const fg = new THREE.PlaneGeometry(W.R * 2.2, W.R * 2.2); fg.rotateX(-Math.PI / 2); fg.translate(W.cx, y0, W.cz);
    this.floorMesh = new THREE.Mesh(fg, mk(FLOOR_FRAG)); this.floorMesh.renderOrder = -3; this.floorMesh.frustumCulled = false;
    this.scene.add(this.wallMesh, this.floorMesh);
  }

  hard(color) {
    return new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 } }, vertexShader: HARD_VERT, fragmentShader: HARD_FRAG, transparent: true });
  }

  buildCorridor() {
    // two staves run down the corridor walls; each month is a bar, each top song a note
    const seg = [], W = 3.35, ys = [-0.7, -0.35, 0, 0.35, 0.7];
    this.notes = [];
    const headGeo = new THREE.CircleGeometry(0.17, 28);
    for (const side of [-1, 1]) {
      for (const y of ys) seg.push(side * W, y, 8, side * W, y, -(MONTHS.length + 1) * D);
      for (let m = 0; m <= MONTHS.length; m++) { const z = -m * D + D / 2; seg.push(side * W, ys[0], z, side * W, ys[4], z); }
    }
    MONTHS.forEach((m, i) => {
      const side = i % 2 ? -1 : 1, step = [...m.song.title].reduce((a, c) => a + c.charCodeAt(0), 0) % 9, y = ys[0] + step * 0.175, z = -i * D, up = step < 4 ? 1 : -1;
      seg.push(side * W, y, z - up * 0.2, side * W, y + up * 1.05, z - up * 0.2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xf0ece3, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(headGeo, mat); mesh.visible = false; mesh.frustumCulled = false;
      mesh.rotation.set(0.35, Math.PI / 2, 0, 'YXZ'); mesh.scale.set(1.3, 0.95, 1); this.scene.add(mesh);
      this.notes.push({ mesh, side, y, z });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
    this.staffU = { uOpacity: { value: 0 } }; this.staffW = W;
    this.staff = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.staffU, vertexShader: STAFF_VERT, fragmentShader: STAFF_FRAG, transparent: true, depthWrite: false }));
    this.staff.visible = false; this.staff.frustumCulled = false; this.scene.add(this.staff);
    const signShape = new THREE.PlaneGeometry(2.55, 1.275);
    this.monthText = MONTHS.map((m, i) => {
      const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(signShape, material);
      mesh.visible = false; this.scene.add(mesh);
      return { m, i, mesh };
    });
  }

  buildMeters() {
    // Ten solid columns share a low machined plinth. Height is measured listening time.
    const group = this.meterGroup = new THREE.Group();
    group.visible = false;
    group.rotation.set(0.23, -0.47, -0.025, 'YXZ');
    this.scene.add(group);
    this.meterMat = this.hard(0xffffff);
    const instanced = (width, height, depth) => {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(width, height, depth), this.meterMat, ARTISTS.length);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      return mesh;
    };
    this.meters = instanced(0.178, 1, 0.31);
    this.meterTops = instanced(0.182, 0.030, 0.314);
    this.meterBaseMat = this.hard(0x637185);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.075, 0.52), this.meterBaseMat);
    base.position.y = -0.044;
    group.add(base);
    this._m4 = new THREE.Matrix4();
    this._col = new THREE.Color();
    this._meterWhite = new THREE.Color(0xf3efe7);
    this._meterScale = new THREE.Vector3(1, 1, 1);
    this._identity = new THREE.Quaternion();
  }

  buildTonearm() {
    const g = (this.arm = new THREE.Group()); g.visible = false; this.scene.add(g);
    this.armMats = [this.hard(0xd9d5cc), this.hard(0x1a1917)];
    const [metal, dark] = this.armMats, add = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.frustumCulled = false; parent.add(m); return m; };
    const zc = (r, h) => { const c = new THREE.CylinderGeometry(r, r, h, 40); c.rotateX(Math.PI / 2); return c; };
    const xc = (r, h) => { const c = new THREE.CylinderGeometry(r, r, h, 24); c.rotateZ(Math.PI / 2); return c; };
    const pivot = this.armPivot = new THREE.Group();
    pivot.position.set(4.48, 2.90, 0);
    g.add(pivot);
    add(zc(0.34, 0.14), dark, g, 4.48, 2.90, 0.08);
    add(zc(0.21, 0.37), metal, g, 4.48, 2.90, 0.31);
    add(xc(0.036, 4.35), metal, pivot, 1.91, 0, 0.47);
    add(xc(0.15, 0.44), dark, pivot, -0.41, 0, 0.47);
    add(new THREE.BoxGeometry(0.45, 0.20, 0.08), metal, pivot, 4.12, 0, 0.40);
    add(new THREE.BoxGeometry(0.24, 0.145, 0.17), dark, pivot, 4.22, 0, 0.28);
    add(zc(0.018, 0.085), metal, pivot, 4.28, 0, 0.152);
  }

  /* ---------- loading ---------- */

  async load(onProgress) {
    const groups = new Map();
    this.plates.forEach((p) => { if (!groups.has(p.url)) groups.set(p.url, []); groups.get(p.url).push(p); });
    const first = ['s0','a0','l0','s3','s5','a2','l5','s1','l1','s4','a1','s7'];
    const priority = new Map(first.map((id, i) => [this.byId[id].url, i]));
    const jobs = [...groups.entries()].sort((a, b) => (priority.get(a[0]) ?? 99) - (priority.get(b[0]) ?? 99)); let done = 0; const total = jobs.length;
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const run = async ([url, plates], n) => {
      let img, ok = true;
      try { img = await loadImage(url); } catch { ok = false; img = standIn(plates[0].title, n * 977 + 13); }
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
      tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.needsUpdate = true;
      const tone = toneOf(img);
      plates.forEach((p) => { p.u.map.value = tex; p.u.uLoaded.value = 1; p.tone = tone; p.u.uTone.value.copy(tone); p.missing = !ok; });
      this.renderer.initTexture(tex);
      onProgress?.(++done, total);
    };
    let cursor = 0;
    const worker = async () => { while (cursor < jobs.length) { const n = cursor++; await run(jobs[n], n); } };
    const labels = document.fonts.ready.then(() => this.paintLabels());
    await Promise.all([...Array.from({ length: 6 }, worker), labels]);
    this.rec.label.copy(this.defaultTone);
    ALBUMS.forEach((_, i) => this.roomU.uTones.value[i].copy(this.byId['l' + i].tone));
  }

  start() { this.started = true; if (this.reduced) this.intro = 1; }

  /* ---------- sizing ---------- */

  resize() {
    const w = Math.max(2, this.canvas.clientWidth || innerWidth || 2), h = Math.max(2, this.canvas.clientHeight || innerHeight || 2);
    this.w = w; this.h = h; this.aspect = w / h;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 720 ? 1.75 : 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix();
    this.xk = clamp(this.aspect / 1.6, 0.4, 1);         // how much horizontal room the layouts get
    this.tall = this.aspect < 1.15 || w < 860;
    this.fit = Math.max(1, 1.02 / Math.max(this.aspect, 0.4)) ** 0.55;
    this.orbitLanes = [this.orbitBasis(0), this.orbitBasis(1)]; // pull the camera back on tall screens
  }

  /* ---------- per-room focus ---------- */

  F(room, u) { const n = COUNTS[ROOMS[room]]; return n ? plateau(u * (n - 1)) : 0; }
  focusIndex() { const n = COUNTS[ROOMS[this.k]]; return n ? Math.round(this.F(this.k, this.u)) : -1; }

  /* ---------- layouts: where every plate hangs in every room ---------- */

  amb(pl, o) {
    const a = pl.r1 * TAU + this.time * 0.012 * (pl.r2 > 0.5 ? 1 : -1);
    o.p.set(Math.cos(a) * (4.5 + pl.r3 * 9) * lerp(0.6, 1, this.xk), (pl.r4 - 0.5) * 9, -8.5 - pl.r2 * 9 + Math.sin(a) * 1.5);
    setEuler(o.q, (pl.r3 - 0.5) * 0.5, (pl.r4 - 0.5) * 0.9, (pl.r1 - 0.5) * 0.35);
    o.s = 0.90; o.a = pl.cloud && pl.ci % 3 === 0 ? 0.24 : 0; o.dim = 0.87; o.blur = 4.4; o.round = 0.035; o.dis = pl.cloud ? 0 : 1; o.frame = 0;
  }
  hide(pl, o) { this.amb(pl, o); o.a = 0; o.dis = 1; o.s = 0.7; }

  layout(room, pl, u, o) {
    const xk = this.xk, tall = this.tall;
    switch (room) {
      case 0: { // the cloud: everything at once, turning around the record
        if (!pl.cloud) return this.hide(pl, o);
        const lane = pl.ci % 2, place = Math.floor(pl.ci / 2);
        const count = Math.ceil((this.cloudN - lane) / 2), rail = this.orbitLanes[lane];
        const angle = place * TAU / count + lane * 0.16 + this.yaw + this.time * 0.048 + u * 0.72;
        const cs = Math.cos(angle), sn = Math.sin(angle), grow = 1 + u * 0.14;
        const intro = easeOut(clamp(this.intro * 1.5 - pl.r2 * 0.36)), zoom = (0.82 + intro * 0.18) * grow;
        const skew = this.pitch * 0.66;
        o.p.set(cs * rail.x * zoom + this.cloudX(), (cs * rail.tilt - sn * (rail.drop + skew) + rail.y) * zoom + this.cloudY(), (sn * rail.z + rail.depth) * zoom);
        setEuler(o.q, -0.10 + sn * 0.16 + skew * 0.23, cs * 0.98 + (pl.r2 - 0.5) * 0.15, cs * 0.10 + (pl.r1 - 0.5) * 0.12);
        const near = (sn + 1) / 2, size = tall ? 0.72 : 1;
        o.s = (lane ? 0.63 : 0.85) * size * (0.77 + near * 0.26) * (pl.aspect < 1 ? 1.09 : 1) * (1 + this.level * 0.04);
        o.a = intro * (lane ? 0.73 : 1);
        o.dim = (1 - near) * 0.48 + (lane ? 0.25 : 0);
        o.blur = (1 - near) * (lane ? 1.65 : 0.85);
        o.round = 0.035; o.dis = 1 - intro; o.frame = 0; return;
      }
      case 1: { // residents: ten portraits on a turning ring
        if (pl.kind !== 'artist') return this.amb(pl, o);
        const f = this.F(1, u), th = (pl.idx - f) * (TAU / 10), R = 3.0 * lerp(0.74, 1, xk);
        const cx = tall ? 0 : -1.45 * xk, cy = tall ? 0.72 : -0.03, cz = -1.3;
        o.p.set(cx + Math.sin(th) * R, cy, cz + Math.cos(th) * R); setEuler(o.q, 0, th, 0);
        const near = (Math.cos(th) + 1) / 2, foc = Math.max(0, 1 - Math.abs(pl.idx - f));
        o.s = (1.3 + 0.2 * near + 0.55 * foc) * (tall ? 0.86 : 1); o.a = 1; o.dim = (1 - near) * 0.62 + (1 - foc) * near * 0.16; o.blur = (1 - near) * 2.2;
        o.round = 0.03; o.dis = 0; o.frame = 0; return;
      }
      case 2: { // heavy rotation: seen from above, a row of sleeves behind the one in hand
        if (pl.kind !== 'song') return this.amb(pl, o);
        const f = this.F(2, u), d = pl.idx - f, F = this.crate(), S = F.s;
        if (d >= 0) {
          o.p.set(F.x + (tall ? 0.2 : 0.22) * d, F.y + 0.16 * d, F.z - 1.15 * d); setEuler(o.q, -0.2, 0.2 - 0.025 * Math.min(d, 4), 0);
          o.s = S; o.a = 1 - smooth(6.2, 8.6, d); o.dim = Math.min(0.66, d * 0.1); o.blur = Math.min(2, d * 0.28); o.dis = 0;
        } else {
          const e = Math.min(1.4, -d);
          o.p.set(F.x - 1.4 * e, F.y - 0.7 * e, F.z + 1.9 * e); setEuler(o.q, -0.2 - 0.5 * e, 0.2 + 0.5 * e, 0.1 * e);
          o.s = S; o.a = 1 - smooth(0.55, 1.1, e); o.dim = 0; o.blur = 0; o.dis = smooth(0, 0.9, e);
        }
        o.round = 0.012; o.frame = 0; return;
      }
      case 3: { // long players: a lit, curved wall
        if (pl.kind !== 'album') return this.hide(pl, o);
        const W = this.wall, f = this.F(3, u), phi = this.phi0() - (pl.idx - f) * W.step, R = W.R - 0.07;
        o.p.set(W.cx + Math.sin(phi) * R, W.y, W.cz - Math.cos(phi) * R); setEuler(o.q, 0, -phi, 0);
        o.s = W.plate; o.a = 1; o.dim = 0.3 * Math.min(1, Math.abs(pl.idx - f)); o.blur = 0; o.round = 0.004; o.dis = 0; o.frame = 1; return;
      }
      case 4: { // the corridor of months: one cover per month, hung on alternating walls
        if (pl.kind !== 'msong') return this.hide(pl, o);
        const m = pl.idx, f = this.F(4, u), z = -m * D, side = m % 2 ? 1 : -1, foc = easeIO(clamp(1 - Math.abs(m - f)));
        const wallX = tall ? 1.5 : 2.7 * lerp(0.8, 1, xk), frontX = tall ? 0.34 : 1.15;
        o.p.set(this.corrX() + side * lerp(wallX, frontX, foc), lerp(0.05, tall ? 0.3 : 0.12, foc), z + foc * 0.8);
        setEuler(o.q, 0, -side * lerp(1.08, 0.22, foc), 0);
        o.s = lerp(tall ? 1.5 : 1.9, tall ? 2.0 : 2.5, foc);
        const dz = 10 - f * D - z;
        o.a = smooth(3.2, 6.2, dz) * (1 - smooth(30, 46, dz)); o.dim = (1 - foc) * (0.14 + smooth(12, 40, dz) * 0.6); o.blur = smooth(16, 40, dz) * 1.6;
        o.round = 0.012; o.dis = 0; o.frame = 0; return;
      }
      case 7: { // since last year: two portraits whose area is the minutes
        if (pl.id === 'a0' || pl.id === 'a4') {
          const now = pl.id === 'a0', g = easeIO(smooth(0.08, 0.7, u)), k = tall ? 0.62 : 1;
          const sNow = 2.75 * k, sThen = sNow * Math.sqrt(1686 / 3725), s = now ? lerp(sThen, sNow, g) : sThen;
          const x0 = tall ? (now ? 0.95 : -0.9) : (now ? 2.9 : -0.55) * xk;
          o.p.set(x0 + (now && !tall ? (s - sThen) * 0.2 : 0), -1.3 * k + s / 2 + (tall ? 0.9 : 0), 1.2);
          setEuler(o.q, 0, now ? -0.12 : 0.12, 0); o.s = s; o.a = 1; o.dim = 0; o.blur = 0; o.round = 0.02; o.dis = 0; o.frame = 0; return;
        }
        return this.amb(pl, o);
      }
      case 8: { // All sleeves rotate in one plane around the same spindle.
        if (!pl.cloud) return this.hide(pl, o);
        const slot = this.press[pl.ci], angle = slot.a + this.pressAngle, scale = this.pressScale();
        _v.set(Math.cos(angle) * slot.r, Math.sin(angle) * slot.r, 0);
        setEuler(o.q, 0, 0, angle - Math.PI / 2);
        _v.applyQuaternion(this.pressTilt).multiplyScalar(scale);
        o.q.premultiply(this.pressTilt);
        o.p.copy(this.pressOrigin).add(_v);
        o.s = slot.size * scale; o.a = 1; o.dim = smooth(1.5, -3.5, _v.z) * 0.27;
        o.blur = 0; o.round = 0.035; o.dis = 0; o.frame = 0; return;
      }
      case 6: { // the ledger: ten piles of sleeves, each as tall as a playlist's minutes
        if (!pl.cloud || tall) return this.amb(pl, o);
        const st = this.stacks[pl.ci], grow = clamp(u * 2.6 + 0.35 - st.j * 0.085 - st.col * 0.02);
        o.p.set((2.05 + st.col * 0.4) * xk, -2.35 + st.j * (0.335 + this.spec[st.col + 2] * 0.07), 0.6 - st.col * 0.34);
        setEuler(o.q, -0.16, -0.5 + (pl.r1 - 0.5) * 0.1, (pl.r2 - 0.5) * 0.08);
        o.s = 0.4; o.a = grow > 0.02 ? 1 : 0; o.dim = st.col * 0.035; o.blur = 0; o.round = 0.03; o.dis = 1 - easeOut(grow); o.frame = 0; return;
      }
      case 5: { // An archive wall behind the medals, hung in three staggered rows.
        if (!pl.cloud || pl.ci % 2) return this.hide(pl, o);
        const slot = Math.floor(pl.ci / 2), row = slot % 3, col = Math.floor(slot / 3);
        const drift = this.F(5, u) * (tall ? 0.25 : 0.36);
        const x = (col - 3.5) * 2.42 + (row % 2) * 0.94 - drift + 1.2;
        o.p.set(x, (1 - row) * 2.22 + 0.22, -6.7 - row * 0.34 - Math.abs(x) * 0.075);
        setEuler(o.q, -0.04, -0.17 + x * 0.012, (pl.r1 - 0.5) * 0.055);
        o.s = 1.84;
        o.a = tall ? 0.43 : 0.56;
        o.dim = 0.51 + row * 0.045;
        o.blur = 0.85; o.round = 0.012; o.dis = 0; o.frame = 0;
        return;
      }
      default: return this.amb(pl, o);
    }
  }

  phi0() { return this.tall ? 0 : this.wall.phi0; }
  discX() { return this.tall ? 0 : 1.15 * this.xk; }
  corrX() { return this.tall ? 0 : -0.9 * this.xk; }
  cloudX() { return this.orbitLanes[0].x * (this.tall ? 0.10 : 0.048); }
  cloudY() { return this.tall ? -0.04 : -0.28; }
  crate() { return this.tall ? { x: -0.6, y: -0.55, z: 0.4, s: 2.0 } : { x: -2.3 * this.xk, y: -0.55, z: 1.2, s: 2.4 }; }
  pressScale() { return this.tall ? lerp(0.5, 0.66, clamp((this.aspect - 0.46) / 0.7)) : lerp(0.64, 0.86, this.xk); }

  recLayout(room, u, o) {
    const xk = this.xk, tall = this.tall;
    o.dim = 0; o.art = 0; o.a = 1;
    switch (room) {
      case 0: o.p.set(this.cloudX(), this.cloudY() + 0.10, 0); setEuler(o.q, -0.26 + this.smy * 0.07, -0.34 + this.smx * 0.12, -0.12); o.s = (tall ? 1.06 : 1.21) * (0.90 + easeOut(this.intro) * 0.10); break;
      case 1: o.p.set(0, 2.4, -4); setEuler(o.q, -0.9, 0.2, 0); o.s = 0.9; o.a = 0; break;
      case 2: {
        const f = this.F(2, u), F = this.crate(), fr = Math.abs(f - Math.round(f)), out = 1 - smooth(0.02, 0.32, fr);
        const dx = F.s * 0.62 * out; o.p.set(F.x + Math.cos(0.2) * dx, F.y, F.z - Math.sin(0.2) * dx - 0.07); setEuler(o.q, -0.2, 0.2, 0); o.s = F.s * 0.47; break;
      }
      case 3: o.p.set(0, 0.2, -5); setEuler(o.q, 0, 0, 0); o.s = 1; o.a = 0; break;
      case 4: o.p.set(this.corrX(), 0.3, 4 - this.F(4, u) * D); setEuler(o.q, 0, 0, 0); o.s = 1; o.a = 0; break;
      case 5: o.p.set(0, 0.2, -7); setEuler(o.q, 0, 0, 0); o.s = 3.6; o.a = 0; break;
      case 6: o.p.set(0, -0.2, -6); setEuler(o.q, 0, 0, 0); o.s = 2; o.a = 0; break;
      case 7: o.p.set(0, -0.2, -6); setEuler(o.q, 0, 0, 0); o.s = 2; o.a = 0; break;
      case 8: {
        const scale = this.pressScale();
        o.p.set(0, 0, 0.095 * scale).applyQuaternion(this.pressTilt).add(this.pressOrigin);
        o.q.copy(this.pressTilt);
        o.s = 1.42 * scale;
        break;
      }
    }
  }

  camLayout(room, u, pos, look) {
    let fov = 35;
    switch (room) {
      case 0: pos.set(0, 0, 11 - u * 1.2); look.set(0, 0, 0); break;
      case 1: pos.set(0, 1.25, 10.4); look.set(this.tall ? 0 : -0.35 * this.xk, 0.3, 0); break;
      case 2: pos.set(0, 3.3, 9.3); look.set(0, 0.1, 0); break;                    // raised, looking down the row
      case 3: // close to the wall and along it, on a wider lens, so the frames recede
        if (this.tall) { pos.set(5.6, 0.45, 1.0); look.set(-0.3, -0.2, -6.9); fov = 52; } else { pos.set(5.2, 0.5, 2.6); look.set(-1.5, -0.25, -6.7); fov = 44; }
        break;
      case 4: { const z = 10 - this.F(4, u) * D, x = this.corrX(); pos.set(x, 0.15, z); look.set(x, 0.1, z - 10); fov = 40; break; }
      case 8: pos.set(0, 0.6, 12.4); look.set(0, 0, 0); break;
      default: pos.set(0, 0.15, 10); look.set(0, 0.08, 0);
    }
    if (room !== 3) pos.sub(look).multiplyScalar(this.fit).add(look);
    return fov;
  }

  /* ---------- interaction ---------- */

  setPointer(x, y) { this.mx = (x / this.w) * 2 - 1; this.my = (y / this.h) * 2 - 1; }

  pick(x, y) {
    this.ndc.set((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hits = this.ray.intersectObjects(this.meshes.filter((m) => m.visible), false);
    for (const h of hits) {
      const pl = h.object.userData.plate;
      if (pl.cur.a < 0.45 || pl.cur.dis > 0.4) continue;
      // rounded corners and circles are not part of the target
      const px = (h.uv.x - 0.5) * pl.aspect, py = h.uv.y - 0.5, r = pl.cur.round * Math.min(pl.aspect, 1);
      const qx = Math.abs(px) - pl.aspect / 2 + r, qy = Math.abs(py) - 0.5 + r;
      if (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r > 0) continue;
      return pl;
    }
    return null;
  }

  project(x, y, z) { _v.set(x, y, z).project(this.camera); return [(_v.x * 0.5 + 0.5) * this.w, (-_v.y * 0.5 + 0.5) * this.h]; }
  rgb(color) { const o = {}; color.getRGB(o, THREE.SRGBColorSpace); return [o.r * 255, o.g * 255, o.b * 255]; }
  // screen position just under a plate, for labels that follow it
  below(pl, gap = 0.2) { _v.copy(pl.cur.p); _v.y -= pl.cur.s / 2 + gap; _v.project(this.camera); return [(_v.x * 0.5 + 0.5) * this.w, (-_v.y * 0.5 + 0.5) * this.h]; }
  setHover(pl) { this.hover = pl; }
  select(pl) { this.selected = pl; }
  drag(dx, dy) {
    if (this.k === 8 || (this.k === 7 && this.b > 0.5)) { this.spin += dx * 0.006; this.vspin = this.reduced ? 0 : clamp(dx * 0.001, -0.06, 0.06); }
    else { this.yaw += dx * 0.005; this.pitch = clamp(this.pitch + dy * 0.003, -0.5, 0.5); this.vyaw = this.reduced ? 0 : clamp(dx * 0.0008, -0.045, 0.045); }
  }

  /* ---------- frame ---------- */

  update(dt, st) {
    if (this.reduced) this.snap = true;
    dt = Math.min(dt, 0.06); if (!this.reduced) this.time += dt;
    this.k = st.k; this.u = st.u; this.b = st.b;
    if (this.started && this.intro < 1) this.intro = Math.min(1, this.intro + dt / 1.0);
    const k = this.k, n = ROOMS.length, bb = easeIO(this.b), k2 = Math.min(k + 1, n - 1);
    const damp = (rate) => (this.snap ? 1 : 1 - Math.exp(-dt * rate));

    this.smx += (this.mx - this.smx) * damp(4); this.smy += (this.my - this.smy) * damp(4);
    const motion = dt * 60;
    this.yaw += this.vyaw * motion; this.pitch = clamp(this.pitch + this.vpitch * motion, -0.50, 0.50); this.spin += this.vspin * motion;
    const fr = Math.exp(-dt * 5.8); this.vyaw *= fr; this.vpitch *= fr; this.vspin *= fr;
    if (k !== 0 && k !== 8) this.pitch *= Math.exp(-dt * 2);

    const assembling = (k === 7 && this.b > 0) || (k === 8 && this.sw[8] < 0.985);
    if (!assembling || this.snap) this.pressAngle += (this.spin + this.time * 0.045 - this.pressAngle) * damp(12);
    this.pressTilt.setFromEuler(_e.set(-0.66 + this.pitch * 0.4, 0, 0, 'XYZ'));
    this.pressOrigin.set(this.tall ? 0 : 2.4 * this.xk, this.tall ? 1.9 : 0.35, 0);

    for (let i = 0; i < n; i++) { this.weights[i] = i === k ? 1 - bb : i === k2 && k2 !== k ? bb : 0; this.sw[i] += (this.weights[i] - this.sw[i]) * damp(5); }
    for (const room of ['artists', 'songs', 'albums', 'months', 'milestones']) { const r = ROOMS.indexOf(room); this.focus[room] = r === k ? this.F(r, this.u) : r < k ? COUNTS[room] - 1 : 0; }

    // camera
    let fov = this.camLayout(k, this.u, this._cp[0], this._cl[0]);
    if (bb > 0) { fov = lerp(fov, this.camLayout(k2, 0, this._cp[1], this._cl[1]), bb); this._cp[0].lerp(this._cp[1], bb); this._cl[0].lerp(this._cl[1], bb); }
    this.fov = this.snap || !this.fov ? fov : this.fov + (fov - this.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    const ck = damp(k === 4 || k2 === 4 ? 9 : 5);
    if (this.snap || !Number.isFinite(this.camPos.x + this.camLook.x)) { this.camPos.copy(this._cp[0]); this.camLook.copy(this._cl[0]); this.smx = this.smy = 0; }
    else { this.camPos.lerp(this._cp[0], ck); this.camLook.lerp(this._cl[0], ck); }
    const par = this.reduced ? 0 : 1;
    this.camera.position.copy(this.camPos); const pk = par * (1 - this.sw[3] * 0.6); this.camera.position.x += this.smx * 0.32 * pk; this.camera.position.y -= this.smy * 0.2 * pk;
    this.camera.lookAt(this.camLook); this.camera.updateMatrixWorld();

    this.dimAll += ((this.selected ? 1 : 0) - this.dimAll) * damp(6);
    const sel = this.selected;
    if (sel) {
      const fwd = _v2.set(0, 0, -1).applyQuaternion(this.camera.quaternion), dist = 5.4;
      const right = _v.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this._selP = (this._selP || new THREE.Vector3()).copy(this.camera.position).addScaledVector(fwd, dist).addScaledVector(right, this.tall ? 0 : -1.25 * this.xk);
      if (this.tall) this._selP.y += 0.72;
    }

    // plates
    const pr = damp(6.5), sr = damp(8);
    for (const pl of this.plates) {
      const t = pl.tgt;
      this.layout(k, pl, this.u, pl.A);
      if (bb > 0.0005 && k2 !== k) {
        this.layout(k2, pl, 0, pl.B);
        const s = easeIO(clamp(bb * 1.35 - pl.r3 * 0.35));
        mixState(t, pl.A, pl.B, s);
        // a plate that is leaving or arriving passes through halftone
        if (pl.A.a < 0.02 || pl.B.a < 0.02) t.dis = Math.max(t.dis, pl.A.a < 0.02 ? 1 - s : s);
      } else mixState(t, pl.A, pl.A, 0);
      if (sel === pl) { t.p.copy(this._selP); t.q.copy(this.camera.quaternion); t.s = (this.tall ? 1.5 : 2.1) / Math.max(pl.aspect, 0.8) * (pl.aspect < 1 ? 0.92 : 1); t.a = 1; t.dim = 0; t.blur = 0; t.dis = 0; t.round = 0.02; t.frame = 0; }
      else if (sel) { t.dim = Math.max(t.dim, 0.86); t.blur = Math.max(t.blur, 3); }
      const c = pl.cur;
      if (this.snap || !Number.isFinite(c.p.x + c.p.y + c.p.z + c.q.w)) { c.p.copy(t.p); c.q.copy(t.q); }
      if (pl.kind === 'album' && k === 3 && bb < 0.001 && this.sw[3] > 0.97 && sel !== pl) { c.p.copy(t.p); c.q.copy(t.q); }
      // Interpolating Cartesian positions separately cuts chords through the record on fast turns.
      // At rest each sleeve follows the shared angle exactly. An inspected sleeve settles from above.
      if (k === 8 && this.sw[8] > 0.985 && pl.cloud) {
        if (sel === pl) pl.lifted = true;
        else {
          if (pl.lifted) {
            pl.dockOffset = c.p.clone().sub(t.p);
            pl.dockFacing = c.q.clone();
            pl.dockMix = 1;
            pl.lifted = false;
          }
          c.p.copy(t.p);
          c.q.copy(t.q);
          if (pl.dockMix > 0.002) {
            pl.dockMix *= 1 - pr;
            c.p.addScaledVector(pl.dockOffset, pl.dockMix);
            c.q.slerp(pl.dockFacing, pl.dockMix);
          }
        }
      } else { pl.lifted = false; pl.dockMix = 0; }
      c.p.lerp(t.p, pr); c.q.slerp(t.q, pr);
      c.s += (t.s - c.s) * pr; c.a += (t.a - c.a) * sr; c.dim += (t.dim - c.dim) * sr; c.blur += (t.blur - c.blur) * sr;
      c.round += (t.round - c.round) * sr; c.dis += (t.dis - c.dis) * sr; c.frame += (t.frame - c.frame) * sr;
      pl.hov += ((this.hover === pl && !sel ? 1 : 0) - pl.hov) * damp(10);
      const m = pl.mesh, s = c.s * (1 + pl.hov * 0.045 * (1 - c.frame));
      m.visible = c.a > 0.012 && c.dis < 0.985;
      if (!m.visible) continue;
      m.position.copy(c.p); m.quaternion.copy(c.q); m.scale.set(s * pl.aspect, s, 1);
      const U = pl.u; U.uOpacity.value = c.a; U.uDim.value = c.dim; U.uBlur.value = c.blur; U.uRound.value = c.round; U.uDis.value = c.dis; U.uFrame.value = c.frame; U.uHover.value = pl.hov;
    }

    // Rails share the orbit projection and tilt with the sleeves above them.
    this.orbits.forEach((ring, lane) => {
      const visibility = this.sw[0] * (1 - this.dimAll);
      ring.visible = visibility > 0.008;
      if (!ring.visible) return;
      const rail = this.orbitLanes[lane], grow = (0.82 + easeOut(this.intro) * 0.18) * (1 + (k === 0 ? this.u : 0) * 0.14);
      ring.material.opacity = (lane ? 0.14 : 0.29) * visibility * this.intro;
      ring.matrix.set(rail.x * grow, 0, 0, this.cloudX(),
        rail.tilt * grow, 1, -(rail.drop + this.pitch * 0.66) * grow, this.cloudY() + rail.y * grow,
        0, 0, rail.z * grow, rail.depth * grow, 0, 0, 0, 1);
      ring.matrixWorldNeedsUpdate = true;
    });

    // the record
    const R = this.rec;
    this.recLayout(k, this.u, R.A);
    if (bb > 0.0005 && k2 !== k) {
      this.recLayout(k2, 0, R.B);
      R.tgt.p.lerpVectors(R.A.p, R.B.p, bb); R.tgt.q.slerpQuaternions(R.A.q, R.B.q, bb);
      for (const key of ['s', 'a', 'dim', 'art']) R.tgt[key] = lerp(R.A[key], R.B[key], bb);
      // the record leaves a room early and enters late, so it never hangs over the next scene
      R.tgt.a = R.B.a < R.A.a ? lerp(R.A.a, R.B.a, smooth(0, 0.4, bb)) : lerp(R.A.a, R.B.a, smooth(0.6, 1, bb));
    } else { R.tgt.p.copy(R.A.p); R.tgt.q.copy(R.A.q); for (const key of ['s', 'a', 'dim', 'art']) R.tgt[key] = R.A[key]; }
    const rc = R.cur, rr = damp(6);
    if (this.snap || !Number.isFinite(rc.p.x + rc.q.w)) { rc.p.copy(R.tgt.p); rc.q.copy(R.tgt.q); }
    if (k === 8 && this.sw[8] > 0.985) { rc.p.copy(R.tgt.p); rc.q.copy(R.tgt.q); }
    rc.p.lerp(R.tgt.p, rr); rc.q.slerp(R.tgt.q, rr);
    for (const key of ['s', 'a', 'dim', 'art']) rc[key] += (R.tgt[key] - rc[key]) * rr;
    this.playing += ((this.isPlaying ? 1 : 0) - this.playing) * damp(2);
    this.recSpin += dt * (this.reduced ? 0 : 0.20 + this.playing * 2.1);
    R.mesh.visible = rc.a > 0.012 && rc.s > 0.01;
    R.mesh.position.copy(rc.p); R.mesh.quaternion.copy(rc.q); R.mesh.scale.setScalar(Math.max(rc.s, 0.001));
    const light = 0.85 + this.smx * 0.5 + this.yaw * 0.4 + this.u * 0.6 + this.level * 0.35;
    R.u.uSpin.value = k === 8 ? -this.pressAngle : this.recSpin; R.u.uOpacity.value = rc.a; R.u.uDim.value = Math.min(0.95, rc.dim + this.dimAll * 0.8);
    R.u.uLight.value = light; R.u.uArtMix.value = rc.art;
    R.u.uLabel.value.lerp(R.label, damp(3));
    const fa = this.byId['a' + clamp(Math.round(this.focus.artists), 0, 9)]; if (fa) R.u.uArtMap.value = fa.u.map.value;

    // certified records
    const w5 = this.sw[5], f5 = this.focus.milestones, x5 = lerp(0.62, 1, this.xk);
    for (const d of this.discs) {
      const dd = d.i - f5, ad = Math.abs(dd), foc = Math.max(0, 1 - ad);
      _v.set(this.discX() + dd * 2.1 * x5, (this.tall ? 0.9 : 0.3) - (1 - w5) * 1.2, 1.3 - ad * 1.15); setEuler(_qg, -0.06 + this.smy * 0.06 * foc, -clamp(dd, -1.7, 1.7) * 0.5 + this.smx * 0.1 * foc, 0);
      const s = lerp(0.8, this.tall ? 1.05 : 1.3, foc) * d.size, a = w5 * (dd < 0 ? 1 - smooth(1.05, 1.85, ad) : 1 - smooth(3.4, 5, ad));
      const dr = d.first ? 1 : damp(7);
      if (d.first || !Number.isFinite(d.p.x + d.q.w)) { d.p.copy(_v); d.q.copy(_qg); d.first = false; }
      d.p.lerp(_v, dr); d.q.slerp(_qg, dr); d.s += (s - d.s) * dr; d.lit += (smooth(0.75, 0.1, dd) - d.lit) * damp(5);
      d.mesh.visible = a > 0.012; if (!d.mesh.visible) continue;
      d.mesh.position.copy(d.p); d.mesh.quaternion.copy(d.q); d.mesh.scale.setScalar(d.s);
      d.u.uOpacity.value = a; d.u.uLit.value = d.lit; d.u.uDim.value = Math.min(0.9, ad * 0.12 + this.dimAll * 0.8);
      d.u.uLight.value = 0.7 + this.smx * 0.9 + dd * 0.35 + this.time * 0.12; d.u.uSpin.value = 0;
    }

    // the lit room
    const w3 = this.sw[3];
    this.roomU.uOn.value = w3; this.roomU.uShift.value = this.phi0() + this.focus.albums * this.wall.step; this.roomU.uFocus.value = this.focus.albums;
    this.wallMesh.visible = this.floorMesh.visible = w3 > 0.004;

    // the corridor
    const w4 = this.sw[4], cz = this.camPos.z;
    this.staff.visible = w4 > 0.004; this.staffU.uOpacity.value = w4 * 0.42 * (1 - this.dimAll * 0.7);
    const sx = this.corrX(), sw = this.tall ? 0.56 : lerp(0.8, 1, this.xk);
    this.staff.position.x = sx; this.staff.scale.x = sw;
    for (const nt of this.notes) {
      const dz = cz - nt.z, o = w4 * smooth(2.5, 7, dz) * (1 - smooth(20, 44, dz)) * 0.9 * (1 - this.dimAll * 0.7);
      nt.mesh.visible = o > 0.004; if (!nt.mesh.visible) continue;
      nt.mesh.position.set(sx + nt.side * this.staffW * sw, nt.y, nt.z); nt.mesh.material.opacity = o;
    }

    // The small spectral lift sits on top of the measured minutes.
    const w1 = this.sw[1];
    this.meterGroup.visible = w1 > 0.004;
    if (this.meterGroup.visible) {
      const selectedArtist = Math.round(this.focus.artists);
      this.meterGroup.position.set(this.tall ? 0.08 : -1.46 * this.xk, this.tall ? 1.81 : 1.02, -1.18);
      this.meterGroup.scale.setScalar(this.tall ? 0.78 : 1.03);
      const accent = this.meterTone || this.defaultTone;
      const opacity = w1 * (1 - this.dimAll * 0.85);
      this.meterMat.uniforms.uOpacity.value = opacity;
      this.meterBaseMat.uniforms.uOpacity.value = opacity;
      ARTISTS.forEach((artist, i) => {
        const height = 0.045 + easeOut(w1) * (1.10 * artist.minutes / ARTISTS[0].minutes + this.spec[i + 1] * 0.07);
        const x = (i - (ARTISTS.length - 1) / 2) * 0.224;
        this._meterScale.set(1, height, 1);
        _v.set(x, height / 2, 0);
        this.meters.setMatrixAt(i, this._m4.compose(_v, this._identity, this._meterScale));
        this._col.setRGB(0.36, 0.42, 0.54);
        if (i === selectedArtist) this._col.copy(accent).lerp(this.defaultTone, 0.15).multiplyScalar(1.25);
        this.meters.setColorAt(i, this._col);
        this._meterScale.set(1, 1, 1);
        _v.y = height + 0.015;
        this.meterTops.setMatrixAt(i, this._m4.compose(_v, this._identity, this._meterScale));
        this._col.lerp(this._meterWhite, 0.48);
        this.meterTops.setColorAt(i, this._col);
      });
      for (const mesh of [this.meters, this.meterTops]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    }

    // the tonearm comes down on the finished pressing
    const w8 = this.sw[8]; this.arm.visible = w8 > 0.004;
    if (this.arm.visible) {
      const sc = this.pressScale();
      this.arm.position.copy(this.pressOrigin);
      this.arm.quaternion.copy(this.pressTilt);
      this.arm.scale.setScalar(sc);
      const play = lerp(213, 220, easeIO(this.k === 8 ? this.u : 0));
      this.armPivot.rotation.z = lerp(272, play, easeIO(w8)) * Math.PI / 180;
      this.armPivot.position.z = (1 - easeIO(w8)) * 0.42;
      for (const m of this.armMats) m.uniforms.uOpacity.value = w8 * (1 - this.dimAll * 0.85);
    }
    const tw = lerp(0.5, 1, this.xk);
    for (const t of this.monthText) {
      const z = -t.i * D, side = t.i % 2 ? 1 : -1, dz = cz - z;
      const o = w4 * smooth(5.5, 8.5, dz) * (1 - (this.tall ? smooth(10.5, 13, dz) : smooth(12, 19, dz))) * 0.9;
      t.mesh.visible = o > 0.004 && !!t.mesh.material.map; if (!t.mesh.visible) continue;
      if (this.tall) { t.mesh.position.set(0.25, 1.72, z - 0.5); t.mesh.rotation.set(0, 0, 0); t.mesh.scale.setScalar(0.56); }
      else { t.mesh.position.set(2.0 * tw, 1.95, z - 1.1); t.mesh.rotation.set(0, 0, 0); t.mesh.scale.setScalar(lerp(0.7, 0.96, this.xk)); }
      t.mesh.material.opacity = o * 0.54 * (1 - this.dimAll * 0.8);
    }

    this.snap = false;
    this.renderer.render(this.scene, this.camera);
  }
}
