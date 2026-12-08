// A record with real thickness, a bevelled rim and grooves that catch the
// studio lights. One factory makes the black LP and the gold and platinum
// award pressings; only the profile and the metal change.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const HALF = 0.011;
const WHITE = new THREE.Color(1, 1, 1), BLACK = new THREE.Color(0x0a0a0d);            // half thickness, for a disc of radius 1

// Roughness across the radius: dead wax and the gaps between tracks are
// smooth, the grooved bands scatter. Sampled by v = radius.
function grooveTexture(labelR, tracks = 5, even = false) {
  const n = 1024, data = new Uint8Array(n * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // `even` cuts the side into tracks of equal width (the year record has one a month); otherwise they vary like songs do.
  const gaps = even
    ? Array.from({ length: tracks - 1 }, (_, i) => labelR + 0.09 + ((i + 1) / tracks) * (0.95 - labelR - 0.09))
    : Array.from({ length: tracks }, (_, i) => labelR + 0.09 + ((i + 0.6 + rnd() * 0.5) / (tracks + 0.6)) * (0.95 - labelR - 0.09));
  for (let i = 0; i < n; i++) {
    const r = i / (n - 1);
    let rough = 0.9, shine = 1;
    if (r < labelR + 0.07) { rough = 0.28; shine = 0.5; }                 // dead wax
    else if (r > 0.958) { rough = 0.22; shine = 0.6; }                    // lead-in and rim
    else {
      rough = 0.74 + 0.2 * rnd();
      for (const g of gaps) if (Math.abs(r - g) < 0.0045) { rough = 0.2; shine = 0.55; }
    }
    data[i * 4] = shine * 255;        // r: how much anisotropic streak this band carries
    data[i * 4 + 1] = rough * 255;    // g: roughness (three reads roughness from green)
    data[i * 4 + 2] = 0; data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, 1, n);
  tex.needsUpdate = true; tex.magFilter = tex.minFilter = THREE.LinearFilter;
  return tex;
}

// Profile of the pressed vinyl from the label edge, over the rim, and back.
function body(labelR) {
  const h = HALF, pts = [];
  const top = [[labelR, h * 0.92], [labelR + 0.012, h * 0.74], [labelR + 0.06, h * 0.7], [0.955, h * 0.7], [0.972, h], [0.988, h * 0.9], [0.997, h * 0.5], [1, 0]];
  for (const [r, z] of top) pts.push(new THREE.Vector2(r, z));
  for (const [r, z] of top.slice(0, -1).reverse()) pts.push(new THREE.Vector2(r, -z));
  const geo = new THREE.LatheGeometry(pts, 160);
  geo.rotateX(Math.PI / 2);                 // spin axis becomes +Z, like the flat disc it replaces
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, Math.hypot(pos.getX(i), pos.getY(i)));
  return geo;
}

function face(inner, outer, z, flip) {
  const geo = new THREE.RingGeometry(inner, outer, 96, 1);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    uv.setXY(i, (flip ? -x : x) / outer * 0.5 + 0.5, y / outer * 0.5 + 0.5);
    pos.setZ(i, z);
  }
  if (flip) geo.rotateY(Math.PI);
  return geo;
}

// Paper for the label: a fine relief, so the lamps pick out a tooth instead of a flat disc of colour.
let PAPER;
function paperTexture() {
  if (PAPER) return PAPER;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), d = x.createImageData(256, 256);
  let seed = 9173; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < d.data.length; i += 4) { const v = 96 + rnd() * 96; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  PAPER = new THREE.CanvasTexture(c); PAPER.wrapS = PAPER.wrapT = THREE.RepeatWrapping; PAPER.repeat.set(5, 5); PAPER.anisotropy = 4;
  return PAPER;
}

export function makeRecord({ labelR = 0.36, hole = 0.018, metal = null, tracks = 0, even = false } = {}) {
  const group = new THREE.Group();
  const spinner = new THREE.Group();
  group.add(spinner);
  const grooves = grooveTexture(labelR, tracks || (metal ? 3 : 5), even);
  const vinyl = new THREE.MeshPhysicalMaterial({
    color: metal ? new THREE.Color(...metal) : new THREE.Color(0x0a0a0d),
    metalness: 1,
    roughness: metal ? 0.5 : 0.62, roughnessMap: grooves,
    anisotropy: 0.9, anisotropyRotation: Math.PI / 2,
    iridescence: 0.35, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 620],
    transparent: true,
  });
  // Grooves behave like brushed metal: a lamp shows as a bright wedge that
  // swings round the disc as it tilts. The studio reflections alone are too
  // soft for that, so three lamps are added with the classic strand formula.
  const gleam = { value: 1 }, sheen = { value: new THREE.Color(1, 1, 1) };
  vinyl.onBeforeCompile = (shader) => {
    shader.uniforms.uGleam = gleam; shader.uniforms.uSheen = sheen; shader.uniforms.uBand = { value: labelR + 0.07 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrooveT; varying float vDiscR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDiscR = length(position.xy); vGrooveT = normalize(normalMatrix * vec3(-position.y, position.x, 0.0));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrooveT; varying float vDiscR; uniform float uGleam, uBand; uniform vec3 uSheen;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 T = normalize(vGrooveT), V = normalize(vViewPosition);
          float fw = max(fwidth(vDiscR), 1e-5);
          float band = smoothstep(uBand, uBand + 0.015, vDiscR) * (1.0 - smoothstep(0.953, 0.962, vDiscR));
          // Draw grooves at the finest pitch that still spans a few pixels, so they never shimmer.
          float pitch = 640.0 * fw < 0.9 ? 640.0 : 320.0 * fw < 0.9 ? 320.0 : 160.0 * fw < 0.9 ? 160.0 : 0.0;
          float fine = pitch > 0.0 ? 0.74 + 0.26 * sin(vDiscR * pitch) : 0.87;
          vec3 lampDir[3]; vec3 lampCol[3];
          lampDir[0] = vec3(0.56, 0.76, 0.34);  lampCol[0] = vec3(1.0, 0.95, 0.88) * 1.15;
          lampDir[1] = vec3(-0.82, -0.18, 0.54); lampCol[1] = vec3(0.72, 0.8, 1.0) * 0.5;
          lampDir[2] = vec3(-0.2, 0.55, -0.81);  lampCol[2] = vec3(0.85, 0.75, 1.0) * 0.45;
          vec3 streak = vec3(0.0);
          for (int i = 0; i < 3; i++) {
            vec3 L = normalize((viewMatrix * vec4(lampDir[i], 0.0)).xyz);
            vec3 H = normalize(L + V);
            float th = dot(T, H);
            float across = sqrt(max(0.0, 1.0 - th * th));
            float facing = smoothstep(-0.05, 0.35, dot(normal, L));
            float wedge = pow(across, 260.0) + 0.028 * pow(across, 40.0);
            vec3 rainbow = 0.5 + 0.5 * cos(6.2831 * (vDiscR * 2.6 + th * 2.2 + vec3(0.0, 0.33, 0.67)));
            streak += lampCol[i] * wedge * facing * mix(vec3(1.0), rainbow, 0.2 * iridescence);
          }
          totalEmissiveRadiance += streak * uSheen * uGleam * mix(0.16, fine, band);
        }`);
  };
  const label = new THREE.MeshStandardMaterial({ color: 0xbba7fb, roughness: 0.78, metalness: metal ? 0.25 : 0, transparent: true, bumpMap: paperTexture(), bumpScale: 0.45 });
  const wax = new THREE.Mesh(body(labelR), vinyl);
  const sideA = new THREE.Mesh(face(hole, labelR + 0.004, HALF * 0.93, false), label);
  const sideB = new THREE.Mesh(face(hole, labelR + 0.004, HALF * 0.93, true), label);
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(hole, hole, HALF * 1.9, 32, 1, true).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.6, side: THREE.BackSide, transparent: true }));
  for (const mesh of [wax, sideA, sideB, bore]) { mesh.frustumCulled = false; spinner.add(mesh); }
  wax.renderOrder = 0; sideA.renderOrder = sideB.renderOrder = 1;

  const base = vinyl.color.clone(), state = { opacity: 1, dim: 0 };
  return {
    group, spinner, wax, vinyl, label, labelR, hole,
    hit: wax,
    set({ opacity = state.opacity, dim = state.dim, gloss = 0.62, groovesAmount = 0.9, rainbow = 0.35, lit = 1, tint = null } = {}) {
      state.opacity = opacity; state.dim = dim;
      const shade = 1 - Math.min(0.95, dim);
      for (const m of [vinyl, label, bore.material]) { m.opacity = opacity; m.depthWrite = opacity > 0.85; }
      vinyl.color.copy(BLACK).lerp(base, lit).multiplyScalar(shade);
      vinyl.envMapIntensity = (0.4 + gloss * 1.6) * shade;
      vinyl.anisotropy = groovesAmount; vinyl.iridescence = rainbow;
      gleam.value = (0.25 + gloss * 1.5) * shade * groovesAmount;
      if (metal) sheen.value.copy(WHITE).lerp(base, 0.65 * lit).multiplyScalar(0.55 + 0.7 * lit);
      else if (tint) sheen.value.copy(tint);      // coloured light in the grooves, for a record lit by its own room
      label.envMapIntensity = 0.5 * shade;
      label.userData.lit = shade;
      if (metal) label.color.setScalar(shade * (0.3 + 0.7 * lit));
      // Polished metal needs something to mirror; a little of its own colour stands in for a bright room.
      if (metal) { vinyl.emissive.copy(base).multiplyScalar(0.34 * lit * shade); vinyl.envMapIntensity *= 1.8; }
      group.visible = opacity > 0.012;
    },
    setLabel(color, lit = 1) { label.color.copy(color).multiplyScalar(lit * (label.userData.lit ?? 1)); },
    setLabelMap(texture) { label.map = texture; label.needsUpdate = true; },
    dispose() { grooves.dispose(); },
  };
}

// Printed labels are drawn light paper with dark ink so the label colour can
// tint the paper underneath.
// A phone (its short side under 600 points) gets lighter textures: Safari on a phone closes a page that holds as much
// picture memory as a desktop can, and its screen never shows a label or a cover larger than these.
export const LEAN = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 600;
export function labelTexture(draw, { ink = '#0b0a09', paper = '#ffffff', size = LEAN ? 512 : 1024 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = paper; x.fillRect(0, 0, size, size);
  x.translate(size / 2, size / 2); x.scale(size / 1024, size / 1024);
  x.fillStyle = x.strokeStyle = ink;
  draw(x);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export { TAU };
