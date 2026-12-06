import * as THREE from 'three';
import { AlbumHelix } from './album-helix.js';
import { OBJECTS, ROOMS, COUNTS, HELIX_ROOM, ALBUM_ROOM } from './collection.js';
import { PLATE_VERT, PLATE_FRAG, DISC_VERT, DISC_FRAG, WALL_VERT, WALL_FRAG, FLOOR_FRAG, MIRROR_FRAG, DECK_FRAG, STAGE_FRAG, HARD_VERT, HARD_FRAG, STAFF_VERT, STAFF_FRAG } from './shaders.js';
import { SONGS, ALBUMS, MONTHS, MILESTONES, PLAYLISTS, KIND, OWNER, fmt } from './data.js';
import { tune } from './tune.js';
import { Look } from './look.js';
import { makeRecord, labelTexture } from './record.js';
import { buildRings, orbitPose } from './orbit.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIO = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
// Rests on whole numbers so every object gets a held beat while scrolling.
const plateau = (f) => { const i = Math.floor(f); return i + smooth(0.2, 0.8, f - i); };

const D = 6; // corridor spacing between months
// Month by Month has three designs (tune.months.style). The stave: line spacing, note head and stem, in world units.
const SCORE = { gap: 0.36, head: 0.44, stem: 1.0, lead: 1.25 };
// The turntable, measured in record radii: label and platter size, arm length, where the arm pivots (back right),
// and the dial of months that runs round the platter on the visitor's right (its radius, first and last angle).
const TT = { label: 0.44, platter: 1.06, reach: 1.5, pivot: [1.42 * Math.cos(1.13), 1.42 * Math.sin(1.13)], dial: 1.14, from: 0.3, to: -1.0 };
// What the page needs to set its own words on the deck: where the song's name lies on the record
// (across, then from the near rim towards the label) and where each month sits on the dial.
export const DECK = {
  text: { x0: -0.58, x1: 0.58, y0: -0.93, y1: -0.49 },
  dialAngle: (i) => TT.from + (TT.to - TT.from) * (i / (MONTHS.length - 1)),
  dialPoint: (i, r = TT.dial) => { const a = DECK.dialAngle(i); return [Math.cos(a) * r, Math.sin(a) * r]; },
};
const monthStyle = (tune) => (tune.months.style === 'stave' || tune.months.style === 'turntable' ? tune.months.style : 'flight');

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _qg = new THREE.Quaternion();
const _tone = new THREE.Color(), _obj = new THREE.Object3D(), _qg2 = new THREE.Quaternion();
const WHITE = new THREE.Color(1, 1, 1), X_AXIS = new THREE.Vector3(1, 0, 0), Z_AXIS = new THREE.Vector3(0, 0, 1);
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
    this.look = new Look(r, this.scene, tune);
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
    this.stackYaw = -0.5; this.vstack = 0;
    this.yaw = 0; this.pitch = 0; this.vyaw = 0; this.vpitch = 0; this.spin = 0; this.vspin = 0;
    this.selected = null; this.hover = null; this.dimAll = 0; this.playing = 0; this.recSpin = 0;
    this.focus = { songs: 0, albums: 0, months: 0, milestones: 0 };
    this.weights = new Array(ROOMS.length).fill(0); this.weights[0] = 1;
    this.sw = this.weights.slice();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.defaultTone = new THREE.Color(0xbba7fb);
    // Values the Direct panel can adjust while the site runs (see src/direct/).
    this.tune = tune;
    this.viewCamera = null;
    this.deckPlan = DECK;  // the page reads this to set its words on the turntable

    this.wall = { cx: 0, cz: 2, R: 9, phi0: 0.2, ...tune.albumWall };
    this.spec = new Float32Array(16); this.level = 0; // live spectrum of whatever is playing
    this.buildPlates(); this.buildRecord(); this.buildDiscs();
    this.helix = new AlbumHelix(this);
    this.buildRoom(); this.buildCorridor(); this.buildDeck(); this.buildStage(); this.buildStacks(); this.buildTonearm();
    this.buildScore(); this.buildTurntable();
    this.resize();
    this.monthStyle = monthStyle(tune); this.frameMonths();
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
        uBlur: { value: 0 }, uDis: { value: 1 }, uFrame: { value: 0 }, uHover: { value: 0 }, uLoaded: { value: 0 }, uGlow: { value: 0 },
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
    this.orbitKey = ''; this.syncRings();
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
    const record = makeRecord();
    record.group.traverse((o) => { if (o.isMesh) o.userData.solid = true; });
    this.scene.add(record.group);
    const st = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, a: 0, dim: 0, art: 0 });
    this.rec = { mesh: record.group, record, cur: st(), tgt: st(), A: st(), B: st(), label: this.defaultTone.clone(), shown: this.defaultTone.clone() };
  }

  paintLabels() {
    const arc = (x, text, radius, mid, px, weight = 600, wdth = 118) => {
      x.font = `${weight} ${px}px "Mona Sans", "Helvetica Neue", sans-serif`; x.fontStretch = wdth >= 120 ? 'expanded' : wdth >= 108 ? 'semi-expanded' : 'normal';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const widths = [...text].map((ch) => x.measureText(ch).width + px * 0.06);
      const totalA = widths.reduce((a, b) => a + b, 0) / radius; let a = mid - totalA / 2;
      [...text].forEach((ch, i) => { const w = widths[i] / radius; a += w / 2; x.save(); x.rotate(a); x.translate(0, -radius); x.fillText(ch, 0, 0); x.restore(); a += w / 2; });
    };
    this.rec.record.setLabelMap(labelTexture((x) => {
      x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 486, 0, TAU); x.stroke();
      x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 150, 0, TAU); x.stroke();
      arc(x, 'REPLAY 2026', 350, 0, 132, 800, 125);
      arc(x, 'A YEAR IN SOUND  ·  SIDE A  ·  33⅓ RPM', 222, Math.PI, 44, 500, 110);
      x.save(); x.rotate(Math.PI); arc(x, OWNER.toUpperCase() + '  ·  STEREO', 430, 0, 40, 500, 110); x.restore();
    }));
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
      const css = (c) => '#' + c.getHexString();
      d.record.label.color.set(0xffffff);
      d.record.setLabelMap(labelTexture((x) => {
        // the label fills the whole texture; keep the art inside the playable part of a big-hole single
        const txt = fmt(d.data.n), fit = d.hole ? 0.74 : 1, px = (txt.length > 6 ? 226 : txt.length > 5 ? 256 : 310) * fit;
        motif[d.i](x);
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fontStretch = 'condensed'; x.font = `600 ${px}px "Mona Sans", sans-serif`;
        x.fillText(txt, 0, d.hole ? -235 : -28);
        x.fontStretch = 'normal'; x.font = `500 ${d.hole ? 50 : 58}px "Geist Mono", monospace`;
        x.fillText(KIND[d.data.kind].unit, 0, d.hole ? 250 : 186);
      }, { paper: css(d.paper), ink: css(d.ink) }));
    });
    {
      const c = document.createElement('canvas'); c.width = 282; c.height = 512; const x = c.getContext('2d');
      x.fillStyle = '#f0ece3'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '700 316px "Mona Sans", sans-serif'; x.fontStretch = 'condensed';
      x.fillText('20', 141, 244); x.fillText('26', 141, 500);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      this.scoreSign.material.map = tex; this.scoreSign.material.needsUpdate = true;
    }
    this.monthText.forEach((t) => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
      x.font = '700 330px "Mona Sans", sans-serif'; x.fontStretch = 'expanded'; x.textAlign = 'left';
      const w = x.measureText(t.m.short).width; const sc = Math.min(1, 980 / w);
      x.save(); x.scale(sc, 1); x.fillText(t.m.short, 10 / sc, 330); x.restore();
      x.fontStretch = 'normal'; x.font = '500 54px "Songti SC", "Noto Serif SC", serif'; x.fillText(t.m.zh, 22, 430);
      const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; t.mesh.material.map = tex; t.mesh.material.needsUpdate = true;
    });
    // All eight wall labels share one strip of ink on the existing wall.
    const sheet = document.createElement('canvas'), rowHeight = 128;
    sheet.width = 256; sheet.height = ALBUMS.length * rowHeight;
    const ink = sheet.getContext('2d');
    ink.fillStyle = '#fff';
    ALBUMS.forEach(({ rank, minutes }, i) => {
      const top = i * rowHeight;
      ink.font = '650 79px "Mona Sans", sans-serif';
      ink.fillText(String(rank).padStart(2, '0'), 12, top + 90);
      ink.font = '550 49px "Geist Mono", monospace';
      ink.fillText(String(minutes), 156, top + 68);
      ink.font = '500 24px "Geist Mono", monospace';
      ink.fillText('MIN', 158, top + 102);
    });
    const print = new THREE.CanvasTexture(sheet);
    print.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.roomU.uWallLabels.value = print;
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
      const sp = spec[i], dark = [0.012, 0.012, 0.014], soft = sp.t.map((v) => v * 0.82);
      const record = makeRecord({ labelR: sp.lr, hole: sp.hole || 0.018, metal: sp.t.map((v) => v * 0.9) });
      record.group.traverse((o) => { if (o.isMesh) o.userData.solid = true; });
      record.group.visible = false; this.scene.add(record.group);
      const paper = new THREE.Color().setRGB(...(sp.inv ? soft : dark), THREE.SRGBColorSpace), ink = new THREE.Color().setRGB(...(sp.inv ? dark : sp.t), THREE.SRGBColorSpace);
      return { i, data, record, mesh: record.group, paper, ink, size: sp.size || 1, hole: sp.hole || 0, p: new THREE.Vector3(i * 2, 0, 0), q: new THREE.Quaternion(), s: 1, lit: 0, opacity: 0, first: true };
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
    this.roomU.uWallLabels = { value: this.clear };
    // Light for one bay, baked in Blender; see tools/blender/bake_gallery_bay.py.
    const dark = new THREE.DataTexture(new Uint8Array([0, 0, 255, 255]), 1, 1); dark.needsUpdate = true;
    this.pending = [];
    const bake = (file, name) => {
      const arrival = loadImage(import.meta.env.BASE_URL + 'light/' + file, 30000).then((img) => {
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
        this.roomU[name].value = tex;
      }).catch(() => {});
      this.pending.push(arrival);
      return dark;
    };
    Object.assign(this.roomU, {
      uBay: { value: bake('gallery-wall.png', 'uBay') }, uBayFloor: { value: bake('gallery-floor.png', 'uBayFloor') },
      uLight: { value: 1 }, uWarmth: { value: 0.35 }, uWallTone: { value: 0.5 }, uSpill: { value: 1 }, uLabels: { value: 0 }, uGloss: { value: 0.55 },
    });
    const mk = (frag) => new THREE.ShaderMaterial({ uniforms: this.roomU, vertexShader: WALL_VERT, fragmentShader: frag, transparent: true, side: THREE.DoubleSide });
    this.wallMesh = new THREE.Mesh(g, mk(WALL_FRAG)); this.wallMesh.renderOrder = -2; this.wallMesh.frustumCulled = false;
    const fg = new THREE.PlaneGeometry(W.R * 2.2, W.R * 2.2); fg.rotateX(-Math.PI / 2); fg.translate(W.cx, y0, W.cz);
    this.floorMesh = new THREE.Mesh(fg, mk(FLOOR_FRAG)); this.floorMesh.renderOrder = -3; this.floorMesh.frustumCulled = false;
    this.scene.add(this.wallMesh, this.floorMesh);
    // Each sleeve is mirrored in the floor.
    this.floorY = y0;
    this.mirrors = ALBUMS.map((_, i) => {
      const plate = this.byId['l' + i];
      const material = new THREE.ShaderMaterial({
        uniforms: { map: plate.u.map, uOpacity: { value: 0 } }, vertexShader: PLATE_VERT, fragmentShader: MIRROR_FRAG,
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      const mesh = new THREE.Mesh(this.plates[0].mesh.geometry, material);
      mesh.renderOrder = -1; mesh.visible = false; mesh.frustumCulled = false; this.scene.add(mesh);
      return { plate, mesh };
    });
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

  buildDeck() {
    const geo = new THREE.PlaneGeometry(60, 60); geo.rotateX(-Math.PI / 2);
    this.deckU = { uTone: { value: new THREE.Color(1, 1, 1) }, uCenter: { value: new THREE.Vector2() }, uTime: { value: 0 }, uLevel: { value: 0 }, uOpacity: { value: 0 } };
    this.deck = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.deckU, vertexShader: WALL_VERT, fragmentShader: DECK_FRAG, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.deck.position.y = -1.85; this.deck.renderOrder = -4; this.deck.visible = false; this.deck.frustumCulled = false;
    this.scene.add(this.deck);
  }

  // Certified: a glass stage, and a mirrored twin of every record beneath it.
  buildStage() {
    const geo = new THREE.PlaneGeometry(40, 40); geo.rotateX(-Math.PI / 2);
    this.stageU = { uTone: { value: new THREE.Color(1, 0.8, 0.5) }, uCenter: { value: new THREE.Vector2() }, uR: { value: 3.3 }, uOpacity: { value: 0 }, uVeil: { value: 0.72 }, uGlow: { value: 1 } };
    this.stage = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.stageU, vertexShader: WALL_VERT, fragmentShader: STAGE_FRAG, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.stage.renderOrder = -5; this.stage.visible = false; this.stage.frustumCulled = false; this.scene.add(this.stage);
    this.stageCenter = new THREE.Vector3(); this.certFocus = new THREE.Vector3();
    // Each twin has its own materials so it can fade with depth below the glass.
    this.stageFloor = { value: 0 };
    const sink = (material) => {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uFloorY = this.stageFloor;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBelow; uniform float uFloorY;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvBelow = uFloorY - (modelMatrix * vec4(transformed, 1.0)).y;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBelow;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= (1.0 - smoothstep(0.0, 1.05, vBelow)) * 0.85;');
      };
      material.customProgramCacheKey = () => 'under-glass';
      material.transparent = true; material.depthWrite = false;
      return material;
    };
    for (const d of this.discs) {
      d.mirror = d.record.group.clone();
      d.twins = [];
      d.mirror.traverse((o) => {
        o.userData = {};
        if (!o.isMesh) return;
        o.renderOrder = -7 + (o.renderOrder || 0) * 0.1;
        const copy = sink(o.material.clone()); d.twins.push([o.material, copy]); o.material = copy;
      });
      d.mirror.matrixAutoUpdate = false; d.mirror.visible = false; this.scene.add(d.mirror);
    }
  }

  // Where the Minutes Went: ten stacks of sleeves, one sleeve for every five hours in a playlist.
  buildStacks() {
    const rnd = mulberry(4242), SLEEVE = 0.8, THICK = 0.034, PER = 300;
    const group = (this.pileGroup = new THREE.Group()); group.visible = false; this.scene.add(group);
    const cols = PLAYLISTS.map((p, i) => {
      const r = 1.3 * Math.sqrt(i), a = i * 2.39996;       // a sunflower spiral: tallest in the middle, none closer than 1.3
      return { i, p, n: Math.max(4, Math.round(p.minutes / PER)), x: r * Math.cos(a), z: r * Math.sin(a), shown: -1 };
    });
    const total = cols.reduce((sum, c) => sum + c.n, 0);
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(SLEEVE, THICK, SLEEVE), this.hard(0xffffff), total);
    mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const items = [], color = new THREE.Color();
    cols.forEach((c) => {
      c.first = items.length;
      for (let j = 0; j < c.n; j++) {
        items.push({ c, j, yaw: (rnd() - 0.5) * 0.16, dx: (rnd() - 0.5) * 0.045, dz: (rnd() - 0.5) * 0.045, tint: rnd(), pick: rnd() });
        mesh.setColorAt(items.length - 1, color.setRGB(0.5, 0.5, 0.5));
      }
      // the sleeve on top shows a cover
      c.top = new THREE.Mesh(new THREE.PlaneGeometry(SLEEVE, SLEEVE).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2724, transparent: true }));
      c.top.frustumCulled = false; group.add(c.top);
      // name tag
      const cv = document.createElement('canvas'); cv.width = 640; cv.height = 176;
      c.tagCanvas = cv;
      c.tag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 * 176 / 640), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      c.tag.frustumCulled = false; group.add(c.tag);
    });
    group.add(mesh);
    this.pile = { cols, items, mesh, SLEEVE, THICK, grown: -1, painted: false };
  }

  paintStacks() {
    const P = this.pile, color = new THREE.Color(), cream = new THREE.Color(0.80, 0.77, 0.70), ink = new THREE.Color(0.035, 0.035, 0.04);
    const covers = this.plates.filter((pl) => pl.cloud && !pl.missing);
    P.items.forEach((it, i) => {
      // spines: mostly the colours of the collection, with cream and black sleeves mixed in
      const tone = covers[Math.floor(it.pick * covers.length)].tone;
      if (it.tint < 0.58) color.copy(tone).multiplyScalar(0.85); else if (it.tint < 0.82) color.copy(cream); else color.copy(ink);
      P.mesh.setColorAt(i, color);
    });
    P.mesh.instanceColor.needsUpdate = true;
    const square = covers.filter((pl) => pl.aspect === 1);
    P.cols.forEach((c) => {
      const plate = square[(c.i * 5 + 2) % square.length];
      c.top.material.map = plate.u.map.value; c.top.material.color.set(0xffffff); c.top.material.needsUpdate = true;
      const x = c.tagCanvas.getContext('2d');
      x.fillStyle = '#f0ece3'; x.textBaseline = 'alphabetic';
      x.font = '500 44px "Geist Mono", monospace'; x.globalAlpha = 0.62; x.fillText(String(c.p.rank).padStart(2, '0'), 8, 70);
      x.globalAlpha = 1; x.font = '620 62px "Mona Sans", sans-serif';
      const name = c.p.name, width = x.measureText(name).width, fit = Math.min(1, 520 / width);
      x.save(); x.translate(96, 72); x.scale(fit, 1); x.fillText(name, 0, 0); x.restore();
      x.globalAlpha = 0.62; x.font = '450 40px "Geist Mono", monospace'; x.fillText(fmt(c.p.minutes) + ' min', 96, 136);
      const tex = new THREE.CanvasTexture(c.tagCanvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      c.tag.material.map = tex; c.tag.material.needsUpdate = true;
    });
    P.painted = true; P.grown = -1;
  }

  // A tonearm pivoting at (px, py). The stylus sits 4.28 along the arm and 0.11 above the arm's own floor.
  makeArm(px, py) {
    const g = new THREE.Group(); g.visible = false;
    const mats = [this.hard(0xd9d5cc), this.hard(0x1a1917)];
    const [metal, dark] = mats, add = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.frustumCulled = false; parent.add(m); return m; };
    const zc = (r, h) => { const c = new THREE.CylinderGeometry(r, r, h, 40); c.rotateX(Math.PI / 2); return c; };
    const xc = (r, h) => { const c = new THREE.CylinderGeometry(r, r, h, 24); c.rotateZ(Math.PI / 2); return c; };
    const pivot = new THREE.Group();
    pivot.position.set(px, py, 0);
    g.add(pivot);
    add(zc(0.34, 0.14), dark, g, px, py, 0.08);
    add(zc(0.21, 0.37), metal, g, px, py, 0.31);
    add(xc(0.036, 4.35), metal, pivot, 1.91, 0, 0.47);
    add(xc(0.15, 0.44), dark, pivot, -0.41, 0, 0.47);
    add(new THREE.BoxGeometry(0.45, 0.20, 0.08), metal, pivot, 4.12, 0, 0.40);
    add(new THREE.BoxGeometry(0.24, 0.145, 0.17), dark, pivot, 4.22, 0, 0.28);
    add(zc(0.018, 0.085), metal, pivot, 4.28, 0, 0.152);
    return { group: g, pivot, mats };
  }

  buildTonearm() {
    const arm = this.makeArm(4.48, 2.90);
    this.arm = arm.group; this.armPivot = arm.pivot; this.armMats = arm.mats; this.scene.add(this.arm);
  }

  // Month by Month as sheet music: one stave across the room and a note for every month.
  // A song keeps its own line, so a note that comes back to the same height is the same song on top again.
  buildScore() {
    const g = (this.score = new THREE.Group()); g.visible = false; this.scene.add(g);
    const heard = [];
    this.staveStep = MONTHS.map((m) => { let i = heard.indexOf(m.song.title); if (i < 0) i = heard.push(m.song.title) - 1; return Math.min(i, 8); });
    const ink = (this.scoreInk = new THREE.MeshBasicMaterial({ color: 0xf0ece3, transparent: true, opacity: 0, depthWrite: false }));
    const unit = new THREE.PlaneGeometry(1, 1);
    const stroke = () => { const m = new THREE.Mesh(unit, ink); m.frustumCulled = false; m.renderOrder = -1; g.add(m); return m; };
    this.scoreLines = [0, 1, 2, 3, 4].map(stroke);
    this.scoreBars = Array.from({ length: MONTHS.length + 2 }, stroke);   // a bar line a month, and a heavy one to close the piece
    this.scoreStems = MONTHS.map(stroke);
    // where a score carries its time signature, this one carries the year: 20 over 26
    this.scoreSign = new THREE.Mesh(new THREE.PlaneGeometry(2 * SCORE.gap * 1.1, 4 * SCORE.gap), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    this.scoreSign.frustumCulled = false; this.scoreSign.renderOrder = -1; g.add(this.scoreSign);
  }

  // Month by Month as a record deck seen close: the month's cover is the label, the arm plays a track a month,
  // and the months run round the platter like a dial. Everything here is measured in record radii.
  buildTurntable() {
    const g = (this.table = new THREE.Group()); g.visible = false; this.scene.add(g);
    this.tableQ = new THREE.Quaternion(); this.deckSpin = 0; this.deckTurn = 0;
    this.yearTone = this.defaultTone.clone();
    const record = (this.yearRecord = makeRecord({ labelR: TT.label, tracks: MONTHS.length, even: true }));
    record.group.traverse((o) => { if (o.isMesh) o.renderOrder = -1; });      // drawn before the cover that lies on its label
    g.add(record.group);
    const fade = (this.deckMats = []);
    const mat = (params) => { const m = new THREE.MeshStandardMaterial({ transparent: true, ...params }); fade.push(m); return m; };
    const part = (geo, material, parent, order) => { const m = new THREE.Mesh(geo, material); m.frustumCulled = false; m.renderOrder = order; parent.add(m); return m; };
    const up = (r, h, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2);          // axis rising from the deck
    const along = (r, len, seg = 32) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);   // axis along the arm
    const steel = mat({ color: 0xd2d0cb, metalness: 1, roughness: 0.26 }), iron = mat({ color: 0x1d1d22, metalness: 0.9, roughness: 0.42 });

    // light spilling from under the platter, in the month's colour
    this.deckGlowU = { uTone: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 0 } };
    const glow = part(new THREE.PlaneGeometry(5, 5), new THREE.ShaderMaterial({
      uniforms: this.deckGlowU, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uTone; uniform float uOpacity; varying vec2 vP;
        void main(){ float r = length(vP);
          float halo = exp(-max(r - 1.0, 0.0) * 2.1) * (1.0 - smoothstep(1.7, 2.5, r));
          gl_FragColor = vec4(uTone, halo * uOpacity);      // colour never brighter than its own alpha, so the page keeps it
          #include <colorspace_fragment>
        }`,
    }), g, -6);
    glow.position.z = -0.1;

    // the platter: a turned slab with a bevelled rim, and the strobe dots on its edge
    const P = TT.platter, profile = [[P - 0.03, -0.1], [P, -0.086], [P, -0.026], [P - 0.014, -0.0125], [0, -0.0125]];
    this.yearPlatter = part(new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 160).rotateX(Math.PI / 2), mat({ color: 0x8d8d96, metalness: 1, roughness: 0.4 }), g, -3);
    const c = document.createElement('canvas'); c.width = 32; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; for (const y of [18, 46]) { x.beginPath(); x.arc(16, y, 6.5, 0, TAU); x.fill(); }
    const dots = new THREE.CanvasTexture(c); dots.wrapS = THREE.RepeatWrapping; dots.repeat.set(150, 1); dots.anisotropy = 8;
    this.deckDots = part(new THREE.CylinderGeometry(P + 0.0008, P + 0.0008, 0.05, 160, 1, true).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: dots, transparent: true, depthWrite: false }), g, -2);
    this.deckDots.position.z = -0.056;
    // the spindle comes up through the cover
    part(up(0.0165, 0.06, 24), steel, g, 2).position.z = 0.012;
    part(new THREE.SphereGeometry(0.0165, 24, 10, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), steel, g, 2).position.z = 0.042;

    // the dial: a fine line round the platter with a mark for every month and a bead on the month in hand
    this.deckInk = new THREE.MeshBasicMaterial({ color: 0xf0ece3, transparent: true, opacity: 0, depthWrite: false });
    part(new THREE.RingGeometry(TT.dial - 0.0018, TT.dial + 0.0018, 120, 1, TT.to - 0.045, TT.from - TT.to + 0.09), this.deckInk, g, -2).position.z = -0.0125;
    MONTHS.forEach((m, i) => {
      const a = DECK.dialAngle(i), mark = part(new THREE.PlaneGeometry(0.03, 0.0036), this.deckInk, g, -2);
      mark.position.set(Math.cos(a) * (TT.dial - 0.015), Math.sin(a) * (TT.dial - 0.015), -0.0125); mark.rotation.z = a;
    });
    this.deckBead = part(new THREE.CircleGeometry(0.0135, 32), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), g, -1);

    // the arm. Its pivot is the group's origin; the stylus sits TT.reach along +x and just clears the grooves.
    const arm = new THREE.Group(), swing = new THREE.Group(), L = TT.reach, H = 0.105;
    arm.position.set(TT.pivot[0], TT.pivot[1], 0); arm.add(swing); g.add(arm);
    const put = (geo, material, parent, px = 0, py = 0, pz = 0) => { const m = part(geo, material, parent, 2); m.position.set(px, py, pz); return m; };
    put(up(0.115, 0.03), iron, arm, 0, 0, -0.03);                               // base
    put(up(0.048, 0.12), steel, arm, 0, 0, 0.035);                              // pillar
    put(up(0.066, 0.058), iron, swing, 0, 0, H);                                // bearing
    put(up(0.032, 0.012), steel, swing, 0, 0, H + 0.035);
    put(along(0.0115, L - 0.01), steel, swing, (L - 0.27) / 2, 0, H);           // tube, from behind the pivot to the headshell
    put(along(0.055, 0.12), iron, swing, -0.215, 0, H);                         // counterweight
    put(along(0.0575, 0.012), steel, swing, -0.15, 0, H);
    put(along(0.018, 0.045), steel, swing, L - 0.155, 0, H);                    // collar
    const shell = new THREE.Shape();
    shell.moveTo(L - 0.175, -0.014); shell.lineTo(L - 0.105, -0.037); shell.lineTo(L + 0.04, -0.037); shell.lineTo(L + 0.04, 0.037); shell.lineTo(L - 0.105, 0.037); shell.lineTo(L - 0.175, 0.014); shell.closePath();
    put(new THREE.ExtrudeGeometry(shell, { depth: 0.009, bevelEnabled: false }), steel, swing, 0, 0, H - 0.014);     // headshell
    const lift = put(new THREE.BoxGeometry(0.013, 0.09, 0.006), steel, swing, L + 0.012, 0.078, H - 0.001); lift.rotation.x = 0.22;   // finger lift
    put(new THREE.BoxGeometry(0.105, 0.058, 0.05), iron, swing, L - 0.025, 0, H - 0.039);                           // cartridge
    this.deckTip = mat({ color: 0x111114, roughness: 0.5, emissive: 0xffffff });
    put(new THREE.BoxGeometry(0.004, 0.058, 0.05), this.deckTip, swing, L + 0.0295, 0, H - 0.039);                  // its face takes the month's colour
    put(new THREE.ConeGeometry(0.0055, 0.034, 12).rotateX(-Math.PI / 2), steel, swing, L, 0, 0.0265);               // stylus
    this.yearArm = { group: arm, pivot: swing };
  }
  // The arm's angle when its stylus is r from the spindle.
  armAngle(r) {
    const [px, py] = TT.pivot, d = Math.hypot(px, py), L = TT.reach;
    return Math.atan2(-py, -px) + Math.acos(clamp((d * d + L * L - r * r) / (2 * d * L), -1, 1));
  }
  // Sizes and places for the stave and the turntable on this screen. Covers never grow past the room they have.
  frameMonths() {
    const T = this.tune.months, tall = this.tall, xk = this.xk ?? 1;
    const cover = Math.min(3 * T.coverSize, tall ? 1.5 : 2.7);
    this.sf = { cover, step: Math.max(tall ? 1.45 : 2.2, (cover + SCORE.head) / 2 + 0.5), x: tall ? 0 : 0.5 * xk, y: tall ? 0.9 : 0.5, turn: tall ? 0.12 : 0.22 };
    // The deck is a close-up: the record is wider than a phone's screen and most of a desktop's.
    const R = (tall ? 2.6 : 4.15 * lerp(0.8, 1, smooth(0.72, 1, xk))) * T.deckSize, arrive = easeIO(clamp(this.sw[4]));
    this.tableQ.setFromAxisAngle(Z_AXIS, tall ? 0.06 : 0.1).multiply(_qg.setFromAxisAngle(X_AXIS, -(T.deckTilt - (tall ? 7 : 0)) * Math.PI / 180));
    // a smaller record sits lower, so its near rim always runs off the bottom of the screen
    this.tf = { R, x: tall ? -0.3 : -0.95 * xk, y: (tall ? 0.45 : 0.5 - (1 - R / (4.15 * T.deckSize)) * 3.3) - (1 - arrive) * 0.9, arrive };
  }
  // A point on the stave (along it, up it, out of it) in the room.
  scorePoint(lx, ly, lz, out) {
    const S = this.sf, c = Math.cos(S.turn), n = Math.sin(S.turn);
    return out.set(S.x + c * lx + n * lz, S.y + ly, -n * lx + c * lz);
  }
  // Stave: the month in hand is its cover; the others shrink to note heads on their lines.
  noteLayout(pl, d, o) {
    const S = this.sf, far = Math.abs(d), near = 1 - smooth(0, 1, far);
    this.scorePoint(d * S.step, (this.staveStep[pl.idx] - 4) * SCORE.gap / 2, 0.02 + 0.4 * near, o.p);
    setEuler(o.q, 0, S.turn, 0);
    o.s = lerp(SCORE.head, S.cover, near); o.a = 1 - smooth(5, 6.5, far);
    o.dim = (1 - near) * Math.min(0.5, 0.14 + far * 0.07); o.blur = 0; o.round = lerp(0.5, 0.012, near); o.dis = 0; o.frame = 0;
  }
  // Turntable: the month's cover is the record's label. The next month's fades in over it while the record turns.
  labelLayout(pl, d, o) {
    const F = this.tf;
    _v.set(0, 0, (0.0125 + pl.idx * 0.0006) * F.R).applyQuaternion(this.tableQ);
    o.p.set(F.x + _v.x, F.y + _v.y, _v.z);
    o.q.copy(this.tableQ).multiply(_qg.setFromAxisAngle(Z_AXIS, this.deckTurn));
    o.s = 2 * TT.label * F.R * 0.965;
    o.a = d > 0 ? 1 - smooth(0.25, 0.75, d) : 1 - smooth(0.75, 0.98, -d);
    o.dim = 0.05; o.blur = 0; o.round = 0.5; o.dis = 0; o.frame = 0;
  }
  // For the page: nine numbers that take a point on the deck (record radii: x across, y away from the visitor)
  // to the screen. x = (m0·x + m1·y + m2) / (m6·x + m7·y + m8), y likewise with m3, m4, m5.
  deckMap(out) {
    const cam = this.viewCamera || this.camera;
    const e = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.table.matrixWorld).elements, hw = this.w / 2, hh = this.h / 2;
    out[0] = hw * (e[0] + e[3]); out[1] = hw * (e[4] + e[7]); out[2] = hw * (e[12] + e[15]);
    out[3] = hh * (e[3] - e[1]); out[4] = hh * (e[7] - e[5]); out[5] = hh * (e[15] - e[13]);
    out[6] = e[3]; out[7] = e[7]; out[8] = e[15];
    return out;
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
    await Promise.all([...Array.from({ length: 6 }, worker), labels, ...this.pending]);
    this.rec.label.copy(this.defaultTone);
    this.paintStacks();
    ALBUMS.forEach((_, i) => this.roomU.uTones.value[i].copy(this.byId['l' + i].tone));
  }

  // Make every shader and texture ready before the doors open. Rooms that are met for the
  // first time while scrolling would otherwise stall for a moment while the graphics card
  // compiles and uploads them. Runs once, behind the loading screen.
  async warmUp() {
    const was = [];
    this.scene.traverse((o) => { was.push([o, o.visible]); o.visible = true; });
    const direct = this.look.small || !this.tune.look.post;
    try {
      this.renderer.setRenderTarget(direct ? null : this.look.renderPass.target);
      await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.setRenderTarget(null);
      this.camera.updateMatrixWorld();
      this.draw();        // one real frame with everything in it: uploads textures, compiles the lens passes
    } finally {
      this.renderer.setRenderTarget(null);
      for (const [o, visible] of was) o.visible = visible;
    }
  }

  start() { this.started = true; if (this.reduced) this.intro = 1; }

  /* ---------- sizing ---------- */

  resize() {
    const w = Math.max(2, this.canvas.clientWidth || innerWidth || 2), h = Math.max(2, this.canvas.clientHeight || innerHeight || 2);
    this.helix.resize(w, h);
    this.w = w; this.h = h; this.aspect = w / h;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 720 ? 1.75 : 2));
    this.renderer.setSize(w, h, false);
    this.look.resize(w, h, this.renderer.getPixelRatio());
    this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix();
    this.xk = clamp(this.aspect / 1.6, 0.4, 1);         // how much horizontal room the layouts get
    this.tall = this.aspect < 1.15 || w < 860;
    this.fit = Math.max(1, 1.02 / Math.max(this.aspect, 0.4)) ** 0.55;
    this.orbitLanes = [this.orbitBasis(0), this.orbitBasis(1)];
    // The rings shrink to fit narrow screens; everything scales together so nothing can touch.
    const halfWidth = 11 * Math.tan(35 * Math.PI / 360) * this.aspect * this.fit;
    this.ringFit = Math.min(1, (halfWidth * (this.tall ? 1.25 : 0.96)) / 4.4);
  }

  // Rebuild the rings whenever their description changes (Direct mode edits it live).
  syncRings() {
    const T = this.tune.entrance, key = JSON.stringify(T.rings) + T.facing;
    if (key === this.orbitKey) return;
    this.orbitKey = key; this.orbit = buildRings(this.cloudN, T.rings, T.facing);
  }
  // Scale and centre of the ring system on screen, for the layout and for Direct mode's guides.
  ringFrame(u = this.k === 0 ? this.u : 0) {
    return { scale: this.ringFit * this.tune.entrance.ringSize * (1 + u * 0.1), x: this.cloudX(), y: this.cloudY() };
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
      case 0: { // the entrance: three rings of covers in orbit around the record
        if (!pl.cloud) return this.hide(pl, o);
        const T = this.tune.entrance;
        const slot = this.orbit.slots[pl.ci], ring = this.orbit.rings[slot.ring];
        const intro = easeOut(clamp(this.intro * 1.5 - pl.r2 * 0.36));
        const angle = this.yaw + this.time * T.orbitSpeed + u * 0.5 + (1 - intro) * -0.7;
        const pose = orbitPose(ring, slot.j, angle, {
          facing: T.facing, upright: T.upright,
          lift: Math.sin(this.time * 0.5 + pl.r1 * TAU) * 0.045 * T.bob,
        });
        const scale = this.ringFit * T.ringSize * (1.16 - 0.16 * intro) * (1 + u * 0.1);
        o.p.set(pose.p[0], pose.p[1], pose.p[2]).multiplyScalar(scale);
        o.p.x += this.cloudX(); o.p.y += this.cloudY();
        _m.makeBasis(_v.fromArray(pose.right), _v2.fromArray(pose.up), _v3.fromArray(pose.normal));
        o.q.setFromRotationMatrix(_m);
        // A slider can shrink cards freely but never grow them past the gap to their neighbours.
        o.s = ring.size * scale * Math.min(T.cardScale, 1.04) * (1 + this.level * 0.03);
        o.a = intro;
        o.dim = (1 - pose.near) * 0.5;
        o.blur = (1 - pose.near) * 1.5;
        o.round = 0.035; o.dis = 1 - intro; o.frame = 0; return;
      }
      case 2: { // heavy rotation: seen from above, a row of sleeves behind the one in hand
        if (pl.kind !== 'song') return this.amb(pl, o);
        const f = this.F(2, u), d = pl.idx - f, F = this.crate(), S = F.s;
        if (d >= 0) {
          const fan = this.tune.songs.fan;
          o.p.set(F.x + (tall ? 0.2 : 0.22) * d * fan, F.y + 0.16 * d * fan, F.z - 1.15 * d * fan); setEuler(o.q, -0.2, 0.2 - 0.025 * Math.min(d, 4), 0);
          o.s = S; o.a = 1 - smooth(6.2, 8.6, d); o.dim = Math.min(0.66, d * 0.1); o.blur = Math.min(2, d * 0.28); o.dis = 0;
        } else {
          const e = Math.min(1.4, -d);
          o.p.set(F.x - 1.4 * e, F.y - 0.7 * e, F.z + 1.9 * e); setEuler(o.q, -0.2 - 0.5 * e, 0.2 + 0.5 * e, 0.1 * e);
          o.s = S; o.a = 1 - smooth(0.55, 1.1, e); o.dim = 0; o.blur = 0; o.dis = smooth(0, 0.9, e);
        }
        o.round = 0.012; o.frame = 0; return;
      }
      case HELIX_ROOM: { // the covers widen their orbits and fade; the album ribbon winds in on its own
        if (!pl.cloud || this.k !== 0) return this.hide(pl, o);
        // Same place on the same ring, only further out, so nothing crosses the record on its way off.
        this.layout(0, pl, 1, o);
        o.p.x = this.cloudX() + (o.p.x - this.cloudX()) * 1.7; o.p.y = this.cloudY() + (o.p.y - this.cloudY()) * 1.7; o.p.z *= 1.7;
        o.a = 0; o.dis = 0; o.blur = 2.5; return;
      }
      case ALBUM_ROOM: { // long players: a lit, curved wall
        if (pl.kind !== 'album') return this.hide(pl, o);
        const W = this.wall, f = this.F(ALBUM_ROOM, u), phi = this.phi0() - (pl.idx - f) * W.step, R = W.R - Math.max(0.07, W.plate * W.plate / (8 * W.R) + 0.012);   // a flat sleeve on a curved wall: far enough out that its edges stay in front
        o.p.set(W.cx + Math.sin(phi) * R, W.y, W.cz - Math.cos(phi) * R); setEuler(o.q, 0, -phi, 0);
        o.s = W.plate; o.a = 1; o.dim = 0.3 * Math.min(1, Math.abs(pl.idx - f)); o.blur = 0; o.round = 0.004; o.dis = 0; o.frame = 1; return;
      }
      case 4: { // month by month: one cover at a time fills the corridor, and you fly through it to reach the next
        if (pl.kind !== 'msong') return this.hide(pl, o);
        const T = this.tune.months, m = pl.idx, d = m - this.F(4, u);
        if (this.monthStyle === 'stave') return this.noteLayout(pl, d, o);
        if (this.monthStyle === 'turntable') return this.labelLayout(pl, d, o);
        const through = clamp(-d), ahead = clamp(d);
        o.p.set(this.corrX(), tall ? 0.5 : 0.2, -m * D);
        setEuler(o.q, 0, 0, 0);
        o.s = (tall ? 2.1 : 3.0) * T.coverSize;
        o.a = d > 1.7 ? 0 : 1 - smooth(0.5, 0.95, through);
        o.dim = smooth(0, 1, ahead) * 0.6; o.blur = smooth(0.15, 1, ahead) * 2.4;
        o.round = 0.012; o.dis = smooth(0.35, 0.95, through) * 0.8; o.frame = 0; return;
      }
      case 7: return this.hide(pl, o); // The printed sleeves are drawn in the room itself.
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
      case 6: return this.hide(pl, o); // the stacks are their own objects
      case 5: return this.hide(pl, o); // the records stand alone on the stage
      default: return this.amb(pl, o);
    }
  }

  phi0() { return this.tall ? 0 : this.wall.phi0; }
  discX() { return this.tall ? 0 : 1.15 * this.xk; }
  corrX() { return this.tall ? 0 : -0.9 * this.xk; }
  cloudX() { return this.tall ? 0.2 : 0.3; }
  cloudY() { return this.tall ? -0.04 : -0.28; }
  crate() { return this.tall ? { x: -0.6, y: -0.55, z: 0.4, s: 2.0 } : { x: -2.3 * this.xk, y: -0.55, z: 1.2, s: 2.4 }; }
  pressScale() { return this.tall ? lerp(0.5, 0.66, clamp((this.aspect - 0.46) / 0.7)) : lerp(0.64, 0.86, this.xk); }

  recLayout(room, u, o) {
    const xk = this.xk, tall = this.tall;
    o.dim = 0; o.art = 0; o.a = 1;
    switch (room) {
      case 0: o.p.set(this.cloudX(), this.cloudY() + 0.10, 0); setEuler(o.q, -0.26 + this.smy * 0.07, -0.34 + this.smx * 0.12, -0.12); o.s = (tall ? 1.06 : 1.21) * (0.90 + easeOut(this.intro) * 0.10) * Math.min(this.tune.entrance.recordScale, 1.5, (this.orbit.inner - 0.45) * this.tune.entrance.ringSize / 1.21) * this.ringFit; break;
      case 2: {
        const f = this.F(2, u), F = this.crate(), fr = Math.abs(f - Math.round(f)), out = 1 - smooth(0.02, 0.32, fr);
        const dx = F.s * 0.62 * out; o.p.set(F.x + Math.cos(0.2) * dx, F.y, F.z - Math.sin(0.2) * dx - 0.07); setEuler(o.q, -0.2, 0.2, 0); o.s = F.s * 0.47; break;
      }
      case HELIX_ROOM: {
        const { record, layout, scale } = this.helix;
        o.p.set((record.cx - layout.w / 2) * scale, (layout.h / 2 - record.cy) * scale, 0);
        setEuler(o.q, record.rx, record.ry, record.rz);
        o.s = record.r * scale;
        break;
      }
      case ALBUM_ROOM: o.p.set(0, 0.2, -5); setEuler(o.q, 0, 0, 0); o.s = 1; o.a = 0; break;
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
      case 2: pos.set(0, 3.3, 9.3); look.set(0, 0.1, 0); break;                    // raised, looking down the row
      case HELIX_ROOM:
        pos.set(0, 0, 10); look.set(0, 0, 0);
        fov = THREE.MathUtils.radToDeg(2 * Math.atan(.5 / 1.64)); break;
      case ALBUM_ROOM: // close to the wall and along it, on a wider lens, so the frames recede
        if (this.tall) { pos.set(5.6, 0.45, 1.0); look.set(-0.3, -0.2, -6.9); fov = 52; } else { pos.set(5.2, 0.5, 2.6); look.set(-1.5, -0.25, -6.7); fov = 44; }
        break;
      case 4:
        if (this.monthStyle !== 'flight') { pos.set(0, 0.15, 10); look.set(0, 0.08, 0); break; }      // the stave and the turntable move; the camera stands still
        { const z = 10 - this.F(4, u) * D, x = this.corrX(); pos.set(x, 0.15, z); look.set(x, 0.1, z - 10); fov = 40; break; }
      case 5: pos.set(0, this.tall ? 1.3 : 1.9, 10.4); look.set(this.discX() * 0.5, -0.4, 0); break;   // raised, so the ring reads as a ring
      case 6: pos.set(0, this.tall ? 2.0 : 3.1, 10.4); look.set(this.tall ? 0 : 0.2 * this.xk, -0.35, 0); break;
      case 8: pos.set(0, 0.6, 12.4); look.set(0, 0, 0); break;
      default: pos.set(0, 0.15, 10); look.set(0, 0.08, 0);
    }
    if (room !== HELIX_ROOM && room !== ALBUM_ROOM) pos.sub(look).multiplyScalar(this.fit).add(look);
    // A shot framed in the Direct panel replaces the room's built-in camera.
    const framed = this.tune.rooms[room]?.camera;
    if (framed) { pos.fromArray(framed.pos); look.fromArray(framed.look); fov = framed.fov; }
    return fov + this.tune.camera.fovOffset;
  }

  /* ---------- interaction ---------- */

  setPointer(x, y) { this.mx = (x / this.w) * 2 - 1; this.my = (y / this.h) * 2 - 1; }

  pick(x, y) {
    this.ndc.set((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const targets = this.meshes.filter((mesh) => mesh.visible).concat(this.helix.pickTargets());
    for (const disc of this.discs) {
      if (disc.mesh.visible && disc.opacity >= 0.45) disc.mesh.traverse((o) => { if (o.isMesh) targets.push(o); });
    }
    if (this.rec.mesh.visible && this.rec.cur.a >= 0.45) this.rec.mesh.traverse((o) => { if (o.isMesh) targets.push(o); });
    if (this.arm.visible && this.armMats[0].uniforms.uOpacity.value >= 0.45) {
      this.arm.traverseVisible((object) => { if (object.isMesh) targets.push(object); });
    }
    const hits = this.ray.intersectObjects(targets, false);
    for (const h of hits) {
      const pl = h.object.userData.plate;
      if (!pl) {
        if (h.object.userData.solid) return null;
        // The spindle hole and the corners of a disc's drawing plane are see-through.
        const hole = h.object.material.uniforms?.uHole;
        if (hole) {
          const radius = 2 * Math.hypot(h.uv.x - 0.5, h.uv.y - 0.5);
          if (radius < hole.value || radius >= 1) continue;
        }
        return null;
      }
      if (h.object.userData.helixFrame) {
        if (this.helix.isInk(h)) return pl;
        continue;
      }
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
  setHover(pl) { this.hover = pl; }
  select(pl) { this.selected = pl; }
  drag(dx, dy) {
    if (this.k === 6) { this.stackYaw += dx * 0.006; this.vstack = this.reduced ? 0 : clamp(dx * 0.001, -0.06, 0.06); }
    else if (this.k === 8 || (this.k === 7 && this.b > 0.5)) { this.spin += dx * 0.006; this.vspin = this.reduced ? 0 : clamp(dx * 0.001, -0.06, 0.06); }
    else { this.yaw += dx * 0.005; this.vyaw = this.reduced ? 0 : clamp(dx * 0.0008, -0.045, 0.045); }   // turning only: the tilt is set in the Direct panel, not by visitors
  }

  /* ---------- frame ---------- */

  update(dt, st) {
    if (this.reduced) this.snap = true;
    dt = Math.min(dt, 0.06); if (!this.reduced) this.time += dt;
    this.k = st.k; this.u = st.u; this.b = st.b;
    this.monthStyle = monthStyle(this.tune); this.frameMonths();
    const fixedMonths = this.monthStyle !== 'flight';
    if (this.started && this.intro < 1) this.intro = Math.min(1, this.intro + dt / 1.0);
    const k = this.k, n = ROOMS.length, bb = easeIO(this.b), k2 = Math.min(k + 1, n - 1);
    const damp = (rate) => (this.snap ? 1 : 1 - Math.exp(-dt * rate));

    this.smx += (this.mx - this.smx) * damp(4); this.smy += (this.my - this.smy) * damp(4);
    const motion = dt * 60;
    this.stackYaw += (this.vstack + (this.reduced ? 0 : this.tune.ledger.turn / 60)) * motion; this.vstack *= Math.exp(-dt * 5.8);
    this.yaw += this.vyaw * motion; this.pitch = clamp(this.pitch + this.vpitch * motion, -0.50, 0.50); this.spin += this.vspin * motion;
    const fr = Math.exp(-dt * 5.8); this.vyaw *= fr; this.vpitch *= fr; this.vspin *= fr;
    if (k !== 0 && k !== 8) this.pitch *= Math.exp(-dt * 2);

    const assembling = (k === 7 && this.b > 0) || (k === 8 && this.sw[8] < 0.985);
    if (!assembling || this.snap) this.pressAngle += (this.spin + this.time * 0.045 - this.pressAngle) * damp(12);
    this.pressTilt.setFromEuler(_e.set(-0.66 + this.pitch * 0.4, 0, 0, 'XYZ'));
    this.pressOrigin.set(this.tall ? 0 : 2.4 * this.xk, this.tall ? 1.9 : 0.35, 0);

    for (let i = 0; i < n; i++) { this.weights[i] = i === k ? 1 - bb : i === k2 && k2 !== k ? bb : 0; this.sw[i] += (this.weights[i] - this.sw[i]) * damp(5); }
    for (const room of ['songs', 'albums', 'months', 'milestones']) { const r = ROOMS.indexOf(room); this.focus[room] = r === k ? this.F(r, this.u) : r < k ? COUNTS[room] - 1 : 0; }
    // The deck turns once for every month scrolled and keeps turning while a song plays; left alone it comes to rest with the cover upright.
    if (!this.reduced) { this.deckSpin += dt * 3.49 * this.playing; if (!this.isPlaying) this.deckSpin += (Math.ceil(this.deckSpin / TAU - 1e-3) * TAU - this.deckSpin) * damp(1.4); }
    this.deckTurn = -(this.deckSpin + (this.reduced ? 0 : this.focus.months * TAU));

    // camera
    let fov = this.camLayout(k, this.u, this._cp[0], this._cl[0]);
    if (bb > 0) { fov = lerp(fov, this.camLayout(k2, 0, this._cp[1], this._cl[1]), bb); this._cp[0].lerp(this._cp[1], bb); this._cl[0].lerp(this._cl[1], bb); }
    this.fov = this.snap || !this.fov ? fov : this.fov + (fov - this.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    const ck = damp(k === 4 || k2 === 4 ? 9 : this.tune.camera.follow);
    if (this.snap || !Number.isFinite(this.camPos.x + this.camLook.x)) { this.camPos.copy(this._cp[0]); this.camLook.copy(this._cl[0]); this.smx = this.smy = 0; }
    else { this.camPos.lerp(this._cp[0], ck); this.camLook.lerp(this._cl[0], ck); }
    const par = this.reduced ? 0 : 1;
    this.camera.position.copy(this.camPos); const pk = par * this.tune.camera.parallax * (1 - this.sw[HELIX_ROOM] - 0.6 * this.sw[ALBUM_ROOM]); this.camera.position.x += this.smx * 0.32 * pk; this.camera.position.y -= this.smy * 0.2 * pk;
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
    this.syncRings();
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
        // Sleeves on the album wall are already hanging when the room comes into view; they never fly in.
        if (pl.kind === 'album' && (k === ALBUM_ROOM || k2 === ALBUM_ROOM)) { const wall = k === ALBUM_ROOM ? pl.A : pl.B; t.p.copy(wall.p); t.q.copy(wall.q); t.s = wall.s; t.round = wall.round; t.frame = wall.frame; t.blur = 0; t.dis = 0; t.dim = wall.dim; t.a = k === ALBUM_ROOM ? 1 - smooth(0.25, 0.8, bb) : smooth(0.3, 0.85, bb); pl.cur.p.copy(wall.p); pl.cur.q.copy(wall.q); pl.cur.s = wall.s; pl.cur.frame = wall.frame; pl.cur.dis = 0; }
        // On the stave and beside the turntable a cover belongs to a fixed arrangement: it fades in where it lives and never flies in.
        if (fixedMonths && pl.kind === 'msong' && (k === 4 || k2 === 4)) {
          const home = k === 4 ? pl.A : pl.B;
          t.p.copy(home.p); t.q.copy(home.q); t.s = home.s; t.round = home.round; t.dim = home.dim; t.blur = 0; t.dis = 0; t.frame = 0;
          t.a = home.a * (k === 4 ? 1 - smooth(0.15, 0.7, bb) : smooth(0.4, 0.95, bb));
        }
      } else mixState(t, pl.A, pl.A, 0);
      if (sel === pl) { t.p.copy(this._selP); t.q.copy(this.camera.quaternion); t.s = (this.tall ? 1.5 : 2.1) / Math.max(pl.aspect, 0.8) * (pl.aspect < 1 ? 0.92 : 1); t.a = 1; t.dim = 0; t.blur = 0; t.dis = 0; t.round = 0.02; t.frame = 0; }
      else if (sel) { t.dim = Math.max(t.dim, 0.86); t.blur = Math.max(t.blur, 3); }
      const c = pl.cur;
      if (this.snap || !Number.isFinite(c.p.x + c.p.y + c.p.z + c.q.w)) { c.p.copy(t.p); c.q.copy(t.q); }
      if (fixedMonths && pl.kind === 'msong' && (k === 4 || k2 === 4) && sel !== pl && !pl.returning) {
        c.q.copy(t.q);                                                              // always square to the stave or the deck
        if (this.monthStyle === 'turntable') { c.p.copy(t.p); c.s = t.s; c.round = t.round; }     // a label never leaves its record
        if (c.a < 0.03) { c.p.copy(t.p); c.s = t.s; c.round = t.round; }         // unseen: already in place when it appears
      }
      // A sleeve coming back from a closer look eases home; apart from that it never drifts.
      if (sel === pl) pl.returning = true; else if (pl.returning && c.p.distanceToSquared(t.p) < 0.0004) pl.returning = false;
      // On the album wall the light pools are painted on the wall itself, so a sleeve must stay exactly on its pool: no easing.
      if (pl.kind === 'album' && k === ALBUM_ROOM && sel !== pl && !pl.returning) { c.p.copy(t.p); c.q.copy(t.q); c.s = t.s; }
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
      U.uGlow.value = pl.kind === 'msong' ? this.sw[4] * clamp(1 - Math.abs(pl.idx - this.focus.months)) * 0.14 * this.tune.months.glow : 0;
    }

    // the record
    const R = this.rec;
    this.recLayout(k, this.u, R.A);
    if (bb > 0.0005 && k2 !== k) {
      this.recLayout(k2, 0, R.B);
      const rb = k === 0 ? easeIO(clamp(this.b / 0.46)) : bb;      // into the helix, the record settles before the albums arrive
      R.tgt.p.lerpVectors(R.A.p, R.B.p, rb); R.tgt.q.slerpQuaternions(R.A.q, R.B.q, rb);
      for (const key of ['s', 'a', 'dim', 'art']) R.tgt[key] = lerp(R.A[key], R.B[key], key === 's' ? rb : bb);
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
    R.mesh.position.copy(rc.p); R.mesh.quaternion.copy(rc.q); R.mesh.scale.setScalar(Math.max(rc.s, 0.001));
    const TR = this.tune.record;
    R.record.set({ opacity: rc.s > 0.01 ? rc.a : 0, dim: Math.min(0.95, rc.dim + this.dimAll * 0.8), gloss: TR.gloss, groovesAmount: TR.grooves, rainbow: TR.rainbow });
    R.record.spinner.rotation.z = -(k === 8 ? -this.pressAngle : this.recSpin);
    if (TR.labelColor) R.shown.set(TR.labelColor); else R.shown.lerp(R.label, damp(3));
    R.record.setLabel(R.shown);

    // the glowing floor under the crate
    const w2 = this.sw[2] * this.tune.songs.deckLight * (1 - this.dimAll * 0.7), wPile = this.sw[6] * this.tune.ledger.glow * 0.8;
    this.deck.visible = w2 > 0.004 || wPile > 0.004;
    if (this.deck.visible) {
      const DU = this.deckU, F = this.crate();
      DU.uOpacity.value = Math.max(w2, wPile); DU.uTime.value = this.time; DU.uLevel.value = this.level; DU.uTone.value.copy(R.shown);
      if (wPile > w2) DU.uCenter.value.set(this.pileGroup.position.x, this.pileGroup.position.z); else DU.uCenter.value.set(F.x + F.s * 0.3, F.z - 0.4);
    }

    // certified records: ten pressings standing in a ring on a glass stage; the ring turns to bring each one forward
    const w5 = this.sw[5], f5 = this.focus.milestones, T5 = this.tune.milestones;
    const ringR = (this.tall ? 2.3 : 3.3) * T5.ringSize, stepA = TAU / this.discs.length;
    const C = this.stageCenter.set(this.discX(), (this.tall ? -1.0 : -1.45) - (1 - w5) * 0.9, -2.5);
    for (const d of this.discs) {
      const dd = d.i - f5, ad = Math.abs(dd), foc = easeIO(Math.max(0, 1 - ad)), phi = dd * stepA;
      const near = (1 + Math.cos(phi)) / 2, out = ringR + foc * 0.55;
      const s = 0.7 * d.size * T5.discSize * (this.tall ? 0.8 : 1) * lerp(1, 1.7, foc);
      _v.set(C.x + Math.sin(phi) * out, C.y + s + 0.03 + foc * 0.3, C.z + Math.cos(phi) * out);
      setEuler(_qg, lerp(-0.05, -0.02 + this.smy * 0.05, foc), phi * (1 - foc * 0.6) + this.smx * 0.1 * foc, 0);
      const a = w5;
      const dr = d.first ? 1 : damp(7);
      if (d.first || !Number.isFinite(d.p.x + d.q.w)) { d.p.copy(_v); d.q.copy(_qg); d.first = false; }
      d.p.lerp(_v, dr); d.q.slerp(_qg, dr); d.s += (s - d.s) * dr; d.lit += (smooth(0.75, 0.1, dd) - d.lit) * damp(5);
      if (foc > 0.5) this.certFocus.copy(d.p);
      d.mesh.visible = a > 0.012; d.mirror.visible = d.mesh.visible && T5.reflection < 0.995;
      if (!d.mesh.visible) continue;
      const ad2 = (1 - near) * 0.55;
      d.opacity = a;
      d.mesh.position.copy(d.p); d.mesh.quaternion.copy(d.q); d.mesh.scale.setScalar(d.s);
      // Milestones not reached yet hang as plain dark pressings; they turn to metal as you arrive.
      d.record.set({ opacity: a, dim: Math.min(0.9, ad2 + this.dimAll * 0.8), gloss: this.tune.record.gloss, groovesAmount: this.tune.record.grooves, rainbow: 0.5, lit: d.lit });
      // the twin under the glass
      d.mesh.updateMatrix();
      _m.set(1, 0, 0, 0, 0, -1, 0, 2 * C.y, 0, 0, 1, 0, 0, 0, 0, 1);
      d.mirror.matrix.multiplyMatrices(_m, d.mesh.matrix); d.mirror.matrixWorldNeedsUpdate = true;
      for (const [real, copy] of d.twins) {
        copy.color.copy(real.color); copy.opacity = real.opacity; copy.envMapIntensity = real.envMapIntensity;
        if (real.emissive) copy.emissive.copy(real.emissive);
        if (copy.map !== real.map) { copy.map = real.map; copy.needsUpdate = true; }
      }
    }

    this.stage.visible = w5 > 0.004;
    if (this.stage.visible) {
      const SU = this.stageU, m = MILESTONES[clamp(Math.round(f5), 0, MILESTONES.length - 1)];
      this.stage.position.y = C.y; this.stageFloor.value = C.y; SU.uCenter.value.set(C.x, C.z); SU.uR.value = ringR; SU.uOpacity.value = w5 * (1 - this.dimAll * 0.5);
      SU.uVeil.value = T5.reflection; SU.uGlow.value = T5.stageGlow;
      _tone.setRGB(...(m.n >= 100000 ? [0.80, 0.85, 1.0] : m.kind === 's' ? [1.0, 0.5, 0.42] : m.kind === 'a' ? [0.5, 0.9, 0.72] : [1.0, 0.72, 0.36]));
      SU.uTone.value.lerp(_tone, damp(4));
    }

    // the stacks of sleeves
    const w6 = this.sw[6], P = this.pile, G = this.pileGroup, TL = this.tune.ledger;
    G.visible = w6 > 0.004;
    if (G.visible) {
      const scale = (this.tall ? 0.42 : 0.86) * TL.size;
      G.position.set(this.tall ? 0.4 : 2.5 * this.xk, -1.85, this.tall ? -1 : -1.2); G.rotation.y = this.stackYaw; G.scale.setScalar(scale);
      const grown = P.painted ? Math.round(easeOut(clamp((k === 6 ? this.u * 2.6 : k > 6 ? 1 : 0) + 0.12)) * 400) : 0;
      if (grown !== P.grown) {
        P.grown = grown;
        P.items.forEach((it, i) => {
          const up = it.j < Math.round(it.c.n * grown / 400);
          _obj.position.set(it.c.x + it.dx, (it.j + 0.5) * P.THICK, it.c.z + it.dz); _obj.rotation.set(0, it.yaw, 0); _obj.scale.setScalar(up ? 1 : 0.0001);
          _obj.updateMatrix(); P.mesh.setMatrixAt(i, _obj.matrix);
        });
        P.mesh.instanceMatrix.needsUpdate = true;
        for (const c of P.cols) {
          c.height = Math.round(c.n * grown / 400) * P.THICK;
          c.top.position.set(c.x, c.height + 0.004, c.z); c.top.rotation.y = 0.07 * Math.sin(c.i * 3.1); c.top.visible = c.height > 0;
        }
      }
      P.mesh.material.uniforms.uOpacity.value = w6;
      // name tags stand at the foot of each stack, turned to the viewer
      _qg.copy(G.quaternion).invert().multiply(this.camera.quaternion);
      _v.copy(this.camera.position).sub(G.position).setY(0).normalize().applyQuaternion(_qg2.copy(G.quaternion).invert());
      for (const c of P.cols) {
        c.top.material.opacity = w6;
        c.tag.visible = TL.labels && c.height > 0 && !!c.tag.material.map;
        c.tag.quaternion.copy(_qg);
        c.tag.position.set(c.x + _v.x * 0.6, 0.24, c.z + _v.z * 0.6);
        c.tag.material.opacity = w6 * smooth(0.3, 0.9, grown / 400) * (1 - this.dimAll * 0.8);
      }
    }

    this.helix.render(st, dt);

    // the lit room
    const w3 = this.sw[ALBUM_ROOM];
    Object.assign(this.wall, this.tune.albumWall);
    this.roomU.uStep.value = this.wall.step; this.roomU.uPlate.value = this.wall.plate; this.roomU.uPlateY.value = this.wall.y;
    const TW = this.tune.albumWall, RU = this.roomU;
    RU.uLight.value = TW.light; RU.uWarmth.value = TW.warmth; RU.uWallTone.value = TW.wall; RU.uSpill.value = TW.spill; RU.uLabels.value = TW.labels ? 1 : 0; RU.uGloss.value = TW.floorGloss;
    for (const { plate, mesh } of this.mirrors) {
      const c = plate.cur, shown = w3 > 0.3 && plate.mesh.visible && k === ALBUM_ROOM || (w3 > 0.3 && plate.mesh.visible && k2 === ALBUM_ROOM);
      mesh.visible = shown && TW.floorGloss > 0.01 && this.selected !== plate;
      if (!mesh.visible) continue;
      mesh.position.set(c.p.x, 2 * this.floorY - c.p.y, c.p.z); mesh.quaternion.copy(c.q); mesh.scale.set(c.s * plate.aspect, c.s, 1);
      mesh.material.uniforms.uOpacity.value = TW.floorGloss * 0.75 * smooth(0.5, 1, w3) * (1 - c.dim * 0.8) * (1 - this.dimAll);
    }
    this.roomU.uOn.value = w3; this.roomU.uShift.value = this.phi0() + this.focus.albums * this.wall.step; this.roomU.uFocus.value = this.focus.albums;
    this.wallMesh.visible = this.floorMesh.visible = w3 > 0.004;

    // the corridor
    const style = this.monthStyle, w4 = style === 'flight' ? this.sw[4] : 0, cz = this.camPos.z;
    this.staff.visible = w4 > 0.004; this.staffU.uOpacity.value = w4 * this.tune.months.lines * (1 - this.dimAll * 0.7);
    const sx = this.corrX(), sw = this.tall ? 0.56 : lerp(0.8, 1, this.xk);
    this.staff.position.x = sx; this.staff.scale.x = sw;
    for (const nt of this.notes) {
      const dz = cz - nt.z, o = w4 * smooth(2.5, 7, dz) * (1 - smooth(20, 44, dz)) * 0.9 * (1 - this.dimAll * 0.7);
      nt.mesh.visible = o > 0.004; if (!nt.mesh.visible) continue;
      nt.mesh.position.set(sx + nt.side * this.staffW * sw, nt.y, nt.z); nt.mesh.material.opacity = o;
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
    // the stave
    const wScore = style === 'stave' ? this.sw[4] : 0, fm = this.focus.months, NM = MONTHS.length;
    this.score.visible = wScore > 0.004;
    if (this.score.visible) {
      const S = this.sf, G = SCORE.gap, x0 = (-0.5 - fm) * S.step - SCORE.lead, x1 = (NM - 0.5 - fm) * S.step + 0.14;
      this.score.position.set(S.x, S.y, 0); this.score.rotation.y = S.turn;
      this.scoreInk.opacity = wScore * Math.min(1, this.tune.months.lines * 1.7) * (1 - this.dimAll * 0.7);
      this.scoreLines.forEach((line, i) => { line.position.set((x0 + x1) / 2, (i - 2) * G, 0); line.scale.set(x1 - x0, 0.012, 1); });
      // the first line opens the stave, ahead of the year; the last, heavy one closes it
      this.scoreBars.forEach((bar, i) => { const last = i === NM + 1; bar.position.set(last ? x1 - 0.035 : i ? (i - 0.5 - fm) * S.step : x0, 0, 0); bar.scale.set(last ? 0.07 : 0.012, 4 * G + 0.012, 1); });
      this.scoreSign.visible = !!this.scoreSign.material.map; this.scoreSign.position.set(x0 + SCORE.lead * 0.5, 0, 0); this.scoreSign.material.opacity = this.scoreInk.opacity;
      this.scoreStems.forEach((stem, i) => {
        // low notes carry their stem up on the right, high notes down on the left; it draws in as the cover grows
        const d = i - fm, up = this.staveStep[i] < 4 ? 1 : -1, len = SCORE.stem * smooth(0, 1, Math.abs(d));
        stem.visible = len > 0.01;
        stem.position.set(d * S.step + up * (SCORE.head / 2 - 0.012), (this.staveStep[i] - 4) * G / 2 + up * len / 2, 0.01); stem.scale.set(0.02, Math.max(len, 0.001), 1);
      });
    }

    // the turntable
    const wTable = style === 'turntable' ? this.sw[4] : 0;
    this.table.visible = wTable > 0.004;
    if (this.table.visible) {
      const F = this.tf, TR = this.tune.record, arm = this.yearArm, seen = wTable * (1 - this.dimAll * 0.85);
      this.table.position.set(F.x, F.y, 0); this.table.quaternion.copy(this.tableQ); this.table.scale.setScalar(F.R);
      this.table.updateMatrixWorld();
      // one track a month, played from the outside in; the arm waits beside the platter until the room has arrived
      const band = (0.95 - TT.label - 0.09) / NM, r = 0.95 - (clamp(fm, 0, NM - 1) + 0.5) * band;
      arm.pivot.rotation.z = lerp(this.armAngle(1.17), this.armAngle(r), F.arrive); arm.pivot.position.z = (1 - F.arrive) * 0.05;
      const tone = this.yearTone.lerp(this.byId['ms' + clamp(Math.round(fm), 0, NM - 1)].tone, damp(4));
      this.yearRecord.spinner.rotation.z = this.deckDots.rotation.z = this.deckTurn;
      // the grooves pick up the month's colour, the way a record shows the light of its room
      this.yearRecord.set({ opacity: wTable, dim: this.dimAll * 0.8, gloss: TR.gloss, groovesAmount: TR.grooves, rainbow: TR.rainbow, tint: _tone.copy(WHITE).lerp(tone, 0.78) });
      this.yearRecord.setLabel(tone);
      for (const m of this.deckMats) { m.opacity = seen; m.depthWrite = seen > 0.85; }
      this.deckTip.emissive.copy(tone).multiplyScalar(1.5);
      this.deckDots.material.color.copy(tone).lerp(WHITE, 0.3); this.deckDots.material.opacity = seen * 0.85;
      this.deckGlowU.uTone.value.copy(tone); this.deckGlowU.uOpacity.value = 0.7 * Math.min(1.4, this.tune.months.glow) * wTable * (1 - this.dimAll * 0.8);
      // the dial belongs to wide screens; on a phone the months stay in a row along the bottom
      const dial = this.tall ? 0 : seen;
      this.deckInk.opacity = dial * 0.34;
      const a = TT.from + (TT.to - TT.from) * (clamp(fm, 0, NM - 1) / (NM - 1));
      this.deckBead.position.set(Math.cos(a) * TT.dial, Math.sin(a) * TT.dial, -0.012);
      this.deckBead.material.color.copy(tone).lerp(WHITE, 0.25); this.deckBead.material.opacity = dial;
    }

    const tw = lerp(0.5, 1, this.xk);
    for (const t of this.monthText) {
      if (style === 'stave') {
        // each bar is signed with its month, under the stave
        const d = t.i - fm, o = wScore * smooth(0, 1, Math.abs(d)) * (1 - smooth(3, 5, Math.abs(d))) * 0.5 * (1 - this.dimAll * 0.8);
        t.mesh.visible = o > 0.004 && !!t.mesh.material.map; if (!t.mesh.visible) continue;
        this.scorePoint((d - 0.5) * this.sf.step + 0.42, -2 * SCORE.gap - 0.42, 0, t.mesh.position);
        t.mesh.rotation.set(0, this.sf.turn, 0); t.mesh.scale.setScalar(0.24); t.mesh.material.opacity = o;
        continue;
      }
      const z = -t.i * D, side = t.i % 2 ? 1 : -1, dz = cz - z;
      const o = w4 * smooth(5.5, 8.5, dz) * (1 - (this.tall ? smooth(10.5, 13, dz) : smooth(12, 19, dz))) * 0.9;
      t.mesh.visible = o > 0.004 && !!t.mesh.material.map; if (!t.mesh.visible) continue;
      if (this.tall) { t.mesh.position.set(0.25, 1.72, z - 0.5); t.mesh.rotation.set(0, 0, 0); t.mesh.scale.setScalar(0.56); }
      else { t.mesh.position.set(2.0 * tw, 1.95, z - 1.1); t.mesh.rotation.set(0, 0, 0); t.mesh.scale.setScalar(lerp(0.7, 0.96, this.xk)); }
      t.mesh.material.opacity = o * 0.54 * (1 - this.dimAll * 0.8);
    }

    this.snap = false;
    this.draw();
  }

  draw() { this.look.render(this.viewCamera || this.camera); }
}
