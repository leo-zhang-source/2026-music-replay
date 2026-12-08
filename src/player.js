// The record player: plinth, platter, tonearm and controls. Everything is measured in
// record radii (the record is 1 from spindle to rim): x runs across the deck, y away from
// the listener, z up, with the record lying in the plane z = 0.
// Two things are made here. makeArm() is the tonearm by itself, also used over the closing
// pressing. makePlayer() is the whole deck for Month by Month.
import * as THREE from 'three';

const TAU = Math.PI * 2;
export const PLINTH_TOP = -0.155;

/* ---------- surface detail, drawn once and shared ---------- */
let TEX = null;
function textures() {
  if (TEX) return TEX;
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Each is drawn on a canvas, then handed to the graphics card as plain pixels read back from it. Safari copied the
  // canvases themselves wrongly: the soft pool of light over the top plate arrived full of coloured streaks, on the
  // plate and the floor round it (the owner saw them on an iPhone; Safari on a Mac shows them too).
  const make = (w, h, draw, rx = 1, ry = 1) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); draw(x, w, h);
    const t = new THREE.DataTexture(new Uint8Array(x.getImageData(0, 0, w, h).data.buffer), w, h);
    t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  // brushed metal: long fine streaks, read as roughness and as a slight relief
  const brushed = make(512, 512, (x, w, h) => {
    x.fillStyle = '#8c8c8c'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { const v = 90 + rnd() * 110; x.fillStyle = `rgba(${v},${v},${v},${0.1 + rnd() * 0.25})`; x.fillRect(rnd() * w - 60, rnd() * h, 40 + rnd() * 260, 1); }
  }, 1.6, 1.6);
  // a fine even grain, for moulded and powder-coated parts
  const grain = make(256, 256, (x, w, h) => {
    const d = x.createImageData(w, h);
    for (let i = 0; i < d.data.length; i += 4) { const v = 100 + rnd() * 80; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
  }, 9, 9);
  // diamond knurling, for everything a hand is meant to turn
  const knurl = make(64, 64, (x, w, h) => {
    x.fillStyle = '#404040'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f0f0f0'; x.lineWidth = 5;
    for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16 + 64, 64); x.stroke(); x.beginPath(); x.moveTo(i * 16 + 64, 0); x.lineTo(i * 16, 64); x.stroke(); }
  });
  // the marks a lathe leaves: fine rings, read along a turned part's profile
  const turned = make(4, 512, (x, w, h) => {
    for (let i = 0; i < h; i++) { const v = 105 + rnd() * 70 + (i % 9 === 0 ? 30 : 0); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, i, w, 1); }
  });
  // a soft round shadow, for where one part stands on another
  const shade = make(128, 128, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.78, 'rgba(0,0,0,0.92)'); g.addColorStop(0.9, 'rgba(0,0,0,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
  shade.wrapS = shade.wrapT = THREE.ClampToEdgeWrapping;
  // a soft pool of lamplight
  const pool = make(128, 128, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
  pool.wrapS = pool.wrapT = THREE.ClampToEdgeWrapping;
  return (TEX = { brushed, grain, knurl, turned, shade, pool });
}
const tiled = (texture, rx, ry) => { const t = texture.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; };

/* ---------- shapes ---------- */
const up = (r, h, seg = 48, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg).rotateX(Math.PI / 2);     // axis rising from the deck
const along = (r, len, seg = 32) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(-Math.PI / 2);     // axis along x
// A turned part: [radius, height] pairs from the bottom, up the outside and in across the top.
const turnedPart = (profile, seg = 96) => new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);
function roundedRect(x0, y0, x1, y1, r) {
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0); s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI); s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
// A slab cut from a flat shape, with its edges eased so they catch the light. Its top face sits at z = top.
function slab(shape, thickness, top, bevel = 0.008, curve = 16) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curve });
  return g.translate(0, 0, top - thickness + bevel);
}
// Words and marks printed on the deck: light ink on nothing.
function printed(w, h, draw, scale = 512) {
  const c = document.createElement('canvas'); c.width = Math.round(scale * w / Math.max(w, h)); c.height = Math.round(scale * h / Math.max(w, h));
  const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const paint = () => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = x.strokeStyle = '#e9e6df'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.translate(c.width / 2, c.height / 2); draw(x, c.width, c.height); t.needsUpdate = true;
  };
  paint();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  mesh.userData.paint = paint;      // drawn again once the page's fonts have loaded
  return mesh;
}

// One kit of materials for a player or an arm, so the whole thing can be faded and lit together.
function kit() {
  const T = textures(), solid = [], flat = [];
  const M = (params, Type = THREE.MeshStandardMaterial) => { const m = new Type({ transparent: true, ...params }); m.userData.env = params.envMapIntensity ?? 1; solid.push(m); return m; };
  const mats = {
    chrome: M({ color: 0xe6e6ea, metalness: 1, roughness: 0.14 }),
    alu: M({ color: 0xc4c5ca, metalness: 1, roughness: 0.62, roughnessMap: tiled(T.brushed, 3, 3) }),
    knurled: M({ color: 0xb9babf, metalness: 1, roughness: 0.36, bumpMap: tiled(T.knurl, 28, 3), bumpScale: 1.6 }),
    black: M({ color: 0x101013, metalness: 0.35, roughness: 0.42, bumpMap: T.grain, bumpScale: 0.3 }),
    moulded: M({ color: 0x0c0c0e, metalness: 0.1, roughness: 0.72, bumpMap: T.grain, bumpScale: 0.5 }),
    ivory: M({ color: 0xd9d4c6, metalness: 0, roughness: 0.5, bumpMap: T.grain, bumpScale: 0.3 }),
  };
  return { T, M, mats, solid, flat };
}
function placer(order) {
  return (geo, material, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.frustumCulled = false; m.renderOrder = order; parent.add(m); return m; };
}
const fader = (K) => ({ opacity = 1, light = 1 } = {}) => {
  for (const m of K.solid) { m.opacity = opacity; m.depthWrite = opacity > 0.85; m.envMapIntensity = m.userData.env * light; }
  for (const m of K.flat) m.opacity = opacity * m.userData.ink * (m.userData.shade ? 1 : 0.4 + 0.6 * Math.min(1, light));
};

/* ---------- the tonearm ---------- */
// `reach` is the distance from the pivot to the stylus, `floor` the height of whatever the arm stands on.
// The returned group has its origin at the pivot; `swing` turns about z and carries everything that moves.
// At swing angle 0 the stylus rests at (reach, 0, 0.0095).
function armInto(K, group, reach, floor, order = 2) {
  const { mats, M } = K, put = placer(order), L = reach, H = 0.11;
  const swing = new THREE.Group(); group.add(swing);
  // the base: flange, a knurled height collar, the pillar and the bearing housing with its ring
  put(turnedPart([[0.15, 0], [0.15, 0.016], [0.138, 0.026], [0.118, 0.026]], 64), mats.black, group, 0, 0, floor);
  put(up(0.112, 0.062, 64), mats.knurled, group, 0, 0, floor + 0.057);
  put(turnedPart([[0.118, 0], [0.118, 0.008], [0.076, 0.016], [0.076, 0.02]], 64), mats.chrome, group, 0, 0, floor + 0.088);
  put(up(0.07, H - 0.06 - floor - 0.1, 48), mats.alu, group, 0, 0, (floor + 0.1 + H - 0.06) / 2);
  put(up(0.082, 0.1, 48), mats.black, swing, 0, 0, H - 0.008);
  put(turnedPart([[0.082, 0], [0.074, 0.012], [0.05, 0.016], [0, 0.016]], 48), mats.chrome, swing, 0, 0, H + 0.042);
  put(new THREE.TorusGeometry(0.1, 0.011, 12, 64), mats.chrome, swing, 0, 0, H);
  for (const s of [-1, 1]) put(up(0.014, 0.03, 16).rotateX(Math.PI / 2), mats.chrome, swing, 0, s * 0.1, H);
  // the tube: S-shaped, so the cartridge meets the groove square
  const J = new THREE.Vector3(L - 0.185, 0.075, H), tubeR = 0.0125;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.07, -0.004, H), new THREE.Vector3(0.1, 0.012, H), new THREE.Vector3(0.3 * L, 0.082, H), new THREE.Vector3(0.62 * L, 0.132, H), new THREE.Vector3(0.8 * L, 0.112, H), J]);
  put(new THREE.TubeGeometry(curve, 96, tubeR, 16), mats.chrome, swing);
  // behind the pivot: the stub, the counterweight with its numbered ring, the end cap
  put(along(0.021, 0.3), mats.black, swing, -0.2, -0.004, H);
  put(along(0.064, 0.13, 48), M({ color: 0x9d9ea4, metalness: 1, roughness: 0.4, bumpMap: tiled(K.T.knurl, 30, 5), bumpScale: 1.4 }), swing, -0.235, -0.004, H);
  put(along(0.066, 0.022, 48), mats.black, swing, -0.158, -0.004, H);
  put(along(0.05, 0.012, 48), mats.chrome, swing, -0.306, -0.004, H);
  // the headshell, turned in towards the spindle
  const head = new THREE.Group(); head.position.copy(J); head.rotation.z = Math.atan2(-J.y, L - J.x); swing.add(head);
  const reachH = Math.hypot(L - J.x, J.y);          // from the joint to the stylus
  put(along(0.019, 0.05, 32), mats.knurled, head, 0.01, 0, 0);                                    // locking collar
  const shell = new THREE.Shape();
  shell.moveTo(0.03, -0.014); shell.lineTo(0.085, -0.039); shell.lineTo(reachH + 0.03, -0.039); shell.quadraticCurveTo(reachH + 0.048, -0.039, reachH + 0.048, -0.02);
  shell.lineTo(reachH + 0.048, 0.02); shell.quadraticCurveTo(reachH + 0.048, 0.039, reachH + 0.03, 0.039); shell.lineTo(0.085, 0.039); shell.lineTo(0.03, 0.014); shell.closePath();
  for (const s of [-1, 1]) { const slot = new THREE.Path(); slot.absellipse(reachH - 0.03, s * 0.021, 0.036, 0.0042, 0, TAU); shell.holes.push(slot); }
  put(slab(shell, 0.008, -0.012, 0.0015, 10), mats.alu, head);
  for (const s of [-1, 1]) put(up(0.0075, 0.006, 16), mats.chrome, head, reachH - 0.012, s * 0.021, -0.009);   // cartridge screws
  const liftCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(reachH + 0.02, 0.03, -0.014), new THREE.Vector3(reachH + 0.022, 0.075, -0.014), new THREE.Vector3(reachH + 0.024, 0.115, -0.004), new THREE.Vector3(reachH + 0.025, 0.135, 0.012)]);
  put(new THREE.TubeGeometry(liftCurve, 24, 0.0052, 10), mats.chrome, head);                     // finger lift
  // the cartridge: body, the pale stylus holder, cantilever and tip, and the four leads
  const body = new THREE.Shape(); body.moveTo(-0.058, -0.03); body.lineTo(0.05, -0.03); body.lineTo(0.058, -0.02); body.lineTo(0.058, 0.02); body.lineTo(0.05, 0.03); body.lineTo(-0.058, 0.03); body.closePath();
  const cz = -0.02;                                 // underside of the headshell
  put(slab(body, 0.042, cz, 0.003, 4), mats.black, head, reachH - 0.02, 0, 0);
  const holder = new THREE.Shape(); holder.moveTo(-0.03, -0.022); holder.lineTo(0.03, -0.014); holder.lineTo(0.03, 0.014); holder.lineTo(-0.03, 0.022); holder.closePath();
  put(slab(holder, 0.016, cz - 0.042, 0.002, 4), mats.ivory, head, reachH + 0.012, 0, 0);
  const tipZ = 0.0095 - H, rod = put(up(0.0024, 0.05, 8), mats.chrome, head, reachH - 0.012, 0, (cz - 0.058 + tipZ) / 2 + 0.004); rod.rotation.y = -0.62;
  put(new THREE.ConeGeometry(0.004, 0.012, 10).rotateX(-Math.PI / 2), mats.chrome, head, reachH, 0, tipZ + 0.006);
  [0xb3262b, 0xe8e6df, 0x2f8a4b, 0x2b5fae].forEach((color, i) => {
    const y = (i - 1.5) * 0.012, lead = new THREE.CatmullRomCurve3([new THREE.Vector3(0.032, y * 0.5, -0.004), new THREE.Vector3(0.055, y, -0.03), new THREE.Vector3(reachH - 0.078, y, cz - 0.02)]);
    put(new THREE.TubeGeometry(lead, 12, 0.0022, 6), M({ color, metalness: 0, roughness: 0.55 }), head);
  });
  return { swing, H, curve };
}
export function makeArm({ reach = 1.5, floor = -0.16 } = {}) {
  const K = kit(), group = new THREE.Group();
  const arm = armInto(K, group, reach, floor);
  return { group, swing: arm.swing, set: fader(K), meshes: () => { const all = []; group.traverse((o) => o.isMesh && all.push(o)); return all; } };
}

/* ---------- the whole player ---------- */
// pivot: where the arm turns, [x, y]. park: the swing angle at which the arm sits in its rest.
export function makePlayer({ pivot, reach, park, play }) {
  const K = kit(), { mats, M, T } = K, group = new THREE.Group(), put = placer(-3), Z = PLINTH_TOP;
  const flat = (mesh, x, y, z, ink = 1, parent = group, turn = 0) => {
    mesh.position.set(x, y, z); mesh.rotation.z = turn; mesh.renderOrder = -2; mesh.frustumCulled = false; mesh.material.userData.ink = ink; K.flat.push(mesh.material); parent.add(mesh); return mesh;
  };
  const shadow = (x, y, rx, ry, ink = 0.6, z = Z + 0.0012) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * rx, 2 * ry), new THREE.MeshBasicMaterial({ map: T.shade, color: 0x000000, transparent: true, depthWrite: false }));
    m.material.userData.shade = true; return flat(m, x, y, z, ink);
  };

  // the plinth: a brushed top plate on a dark moulded body, on four feet
  const X0 = -1.34, X1 = 1.74, Y0 = -1.3, Y1 = 1.7;
  // Dark things on a dark page need light, not a new colour: the top plate takes more of the studio lamps than the rest,
  // a fine bright trim runs round its edge, and light spills on the floor behind and beside the player.
  const top = M({ color: 0x2b2c31, metalness: 1, roughness: 0.66, roughnessMap: T.brushed, bumpMap: T.brushed, bumpScale: 0.12, envMapIntensity: 2.6, clearcoat: 0.7, clearcoatRoughness: 0.42 }, THREE.MeshPhysicalMaterial);
  put(slab(roundedRect(X0, Y0, X1, Y1, 0.16), 0.05, Z, 0.012), top, group);
  put(slab(roundedRect(X0 - 0.007, Y0 - 0.007, X1 + 0.007, Y1 + 0.007, 0.167), 0.012, Z - 0.018, 0.004), M({ color: 0xc9cace, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 }), group);
  // a lamp's pool of light across the top plate, strongest front right where the deck is in view
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.pool, transparent: true, depthWrite: false }));
  flat(pool, 0.75, -0.25, Z + 0.0005, 0.13).scale.set(5.2, 4.6, 1);
  const spill = { uTone: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 0 }, uHalf: { value: new THREE.Vector2((X1 - X0) / 2, (Y1 - Y0) / 2) } };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 7, Y1 - Y0 + 7), new THREE.ShaderMaterial({
    uniforms: spill, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTone; uniform float uOpacity; uniform vec2 uHalf; varying vec2 vP;
      void main(){
        vec2 q = abs(vP) - uHalf + 0.16; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.16;      // distance from the plinth's outline
        float halo = exp(-max(d, 0.0) * 1.15) * (1.0 - smoothstep(2.2, 3.4, d));
        gl_FragColor = vec4(uTone, halo * uOpacity);      // colour never brighter than its own alpha, so the page keeps it
        #include <colorspace_fragment>
      }`,
  }));
  floor.position.set((X0 + X1) / 2, (Y0 + Y1) / 2, Z - 0.44); floor.renderOrder = -6; floor.frustumCulled = false; group.add(floor);
  put(slab(roundedRect(X0 + 0.02, Y0 + 0.02, X1 - 0.02, Y1 - 0.02, 0.15), 0.3, Z - 0.05, 0.02), mats.moulded, group);
  for (const [x, y] of [[X0 + 0.32, Y0 + 0.3], [X1 - 0.32, Y0 + 0.3], [X0 + 0.32, Y1 - 0.3], [X1 - 0.32, Y1 - 0.3]]) {
    put(turnedPart([[0.15, -0.1], [0.17, -0.085], [0.17, -0.02], [0.14, 0]], 48), mats.black, group, x, y, Z - 0.35);
  }
  for (const x of [-0.55, 1.2]) put(slab(roundedRect(-0.13, -0.05, 0.13, 0.05, 0.02), 0.07, Z + 0.07, 0.006, 6), mats.moulded, group, x, Y1 - 0.03, 0);   // lid hinges

  // the platter: a turned aluminium wheel with a polished bevel and two fine grooves cut round its edge
  const P = 1.105, pt = -0.026;
  const wheel = M({ color: 0xaeb0b6, metalness: 1, roughness: 0.7, roughnessMap: T.turned });
  const platter = new THREE.Group(); group.add(platter);
  put(turnedPart([[P - 0.02, Z + 0.012], [P, Z + 0.028], [P, pt - 0.094], [P - 0.007, pt - 0.087], [P - 0.007, pt - 0.08], [P, pt - 0.073], [P, pt - 0.058], [P - 0.007, pt - 0.051], [P - 0.007, pt - 0.044], [P, pt - 0.037],
    [P, pt - 0.014], [P - 0.014, pt], [1.0, pt], [0.985, pt - 0.004], [0, pt - 0.004]], 192), wheel, platter);
  put(turnedPart([[P + 0.004, Z + 0.001], [P + 0.004, Z + 0.012], [P - 0.02, Z + 0.012]], 128), mats.black, group);          // the dark gap the platter turns in
  // the mat, ribbed like rubber, and the spindle
  put(turnedPart([[0.985, pt - 0.004], [0.985, -0.0135], [0.975, -0.0118], [0.62, -0.0118], [0.6, -0.0135], [0.5, -0.0135], [0.48, -0.0118], [0, -0.0118]], 128), M({ color: 0x070708, metalness: 0, roughness: 0.92, bumpMap: tiled(T.turned, 1, 3), bumpScale: 0.6 }), platter);
  put(turnedPart([[0.0165, -0.012], [0.0165, 0.04], [0.013, 0.049], [0.006, 0.054], [0, 0.055]], 32), mats.chrome, group).renderOrder = 2;
  shadow(0, 0, P * 1.13, P * 1.13, 0.75);

  // the tonearm, its rest and its lift
  const armGroup = new THREE.Group(); armGroup.position.set(pivot[0], pivot[1], 0); group.add(armGroup);
  const arm = armInto(K, armGroup, reach, Z);
  shadow(pivot[0], pivot[1], 0.24, 0.24, 0.6);
  const fixed = placer(2), at = (angle, r) => [pivot[0] + Math.cos(angle) * r, pivot[1] + Math.sin(angle) * r];
  // the rest: a post with a cradle, under the tube where the arm parks
  const hold = arm.curve.getPointAt(0.6), holdR = Math.hypot(hold.x, hold.y), [rx, ry] = at(park + Math.atan2(hold.y, hold.x), holdR);
  fixed(up(0.026, arm.H - 0.03 - Z, 24), mats.black, group, rx, ry, (arm.H - 0.03 + Z) / 2);
  fixed(turnedPart([[0.05, 0], [0.05, 0.012], [0.03, 0.02]], 32), mats.black, group, rx, ry, Z);
  const run = arm.curve.getTangentAt(0.6), cradle = fixed(new THREE.TorusGeometry(0.021, 0.007, 10, 24, Math.PI), mats.black, group, rx, ry, arm.H - 0.012);
  cradle.rotation.order = 'ZXY'; cradle.rotation.x = -Math.PI / 2; cradle.rotation.z = park + Math.atan2(run.y, run.x) + Math.PI / 2;      // a U across the tube, open at the top
  shadow(rx, ry, 0.08, 0.08, 0.5);
  // the lift: a padded bar that follows the arm's sweep, on its post, with the lever that raises it
  const mid = arm.curve.getPointAt(0.3), midR = Math.hypot(mid.x, mid.y), off = Math.atan2(mid.y, mid.x), a0 = play[1] + off - 0.08, a1 = park + off + 0.08;
  const bar = fixed(new THREE.TorusGeometry(midR, 0.011, 10, 40, a1 - a0), mats.moulded, group, pivot[0], pivot[1], arm.H - 0.036); bar.rotation.z = a0;
  const [lx, ly] = at((a0 + a1) / 2, midR);
  fixed(up(0.016, arm.H - 0.04 - Z, 16), mats.chrome, group, lx, ly, (arm.H - 0.04 + Z) / 2);
  const [vx, vy] = at(park + off + 0.42, midR + 0.2);
  fixed(turnedPart([[0.06, 0], [0.06, 0.014], [0.03, 0.026]], 32), mats.black, group, vx, vy, Z);
  const lever = fixed(up(0.011, 0.19, 12), mats.chrome, group, vx, vy - 0.05, Z + 0.07); lever.rotation.x = -0.75;
  fixed(new THREE.SphereGeometry(0.024, 20, 14), mats.black, group, vx, vy - 0.115, Z + 0.135);
  shadow(vx, vy, 0.1, 0.1, 0.45);

  // the controls. Front left: start and stop, and the two speeds. Front right: the pitch knob. Back right: the 45 adapter.
  const sx = X0 + 0.36, sy = Y0 + 0.26;
  put(slab(roundedRect(-0.2, -0.13, 0.2, 0.13, 0.035), 0.036, Z + 0.03, 0.007, 8), mats.black, group, sx, sy, 0);
  flat(printed(0.3, 0.07, (x, w) => { x.font = `600 ${w * 0.13}px "Mona Sans", sans-serif`; x.fillText('START · STOP', 0, 0); }), sx, sy, Z + 0.0308, 0.7);
  shadow(sx, sy, 0.27, 0.19, 0.4);
  ['33', '45'].forEach((speed, i) => {
    const bx = sx + 0.34 + i * 0.19;
    put(slab(roundedRect(-0.075, -0.06, 0.075, 0.06, 0.02), 0.024, Z + 0.02, 0.005, 6), mats.black, group, bx, sy - 0.08, 0);
    flat(printed(0.1, 0.07, (x, w) => { x.font = `600 ${w * 0.42}px "Geist Mono", monospace`; x.fillText(speed, 0, 2); }), bx, sy - 0.08, Z + 0.0208, 0.7);
    put(up(0.011, 0.006, 16), i ? mats.black : mats.ivory, group, bx, sy + 0.02, Z + 0.003);       // the lamp over the speed in use
  });
  const kx = X1 - 0.36, ky = Y0 + 0.34;
  put(turnedPart([[0.14, 0], [0.14, 0.008], [0.125, 0.014]], 64), mats.chrome, group, kx, ky, Z);
  put(up(0.112, 0.085, 64), M({ color: 0x8f9096, metalness: 1, roughness: 0.4, bumpMap: tiled(T.knurl, 40, 5), bumpScale: 1.5 }), group, kx, ky, Z + 0.056);
  put(turnedPart([[0.112, 0], [0.104, 0.01], [0, 0.01]], 64), mats.alu, group, kx, ky, Z + 0.0985);
  put(new THREE.BoxGeometry(0.008, 0.06, 0.003), mats.black, group, kx, ky + 0.065, Z + 0.1095);
  shadow(kx, ky, 0.2, 0.2, 0.55);
  flat(printed(0.42, 0.42, (x, w) => {
    x.lineWidth = w * 0.006;
    for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.3; x.beginPath(); x.moveTo(Math.cos(a) * w * 0.4, Math.sin(a) * w * 0.4); x.lineTo(Math.cos(a) * w * (i % 2 ? 0.44 : 0.47), Math.sin(a) * w * (i % 2 ? 0.44 : 0.47)); x.stroke(); }
    x.font = `500 ${w * 0.07}px "Geist Mono", monospace`; x.fillText('PITCH', 0, w * 0.44);
  }), kx, ky, Z + 0.0009, 0.55);
  const ax = X1 - 0.3, ay = Y1 - 0.34;
  put(turnedPart([[0.15, 0], [0.15, 0.006], [0.134, 0.006]], 64), mats.black, group, ax, ay, Z);
  put(turnedPart([[0.127, 0.004], [0.127, 0.03], [0.118, 0.04], [0.06, 0.062], [0.028, 0.062], [0.024, 0.05], [0.024, 0.004]], 64), mats.alu, group, ax, ay, Z);
  shadow(ax, ay, 0.2, 0.2, 0.5);
  // the maker's line, front right
  flat(printed(0.9, 0.07, (x, w) => { x.font = `500 ${w * 0.024}px "Geist Mono", monospace`; x.letterSpacing = `${w * 0.004}px`; x.fillText('REPLAY 2026  ·  QUARTZ DIRECT DRIVE  ·  33⅓', 0, 0); }, 1024), 0.55, Y0 + 0.1, Z + 0.0009, 0.42);

  const paint = () => group.traverse((o) => o.userData.paint?.());
  return { group, platter, arm: { group: armGroup, swing: arm.swing }, top: Z, set: fader(K), paint, spill, pool: pool.material };
}
