// Ring editor: every ring of the entrance has its own sliders, and in ring
// mode (R) you can grab a ring on the page and reshape it by hand.
import * as THREE from 'three';
import { PRESETS, ringPoint, MIN_RADIUS } from '../orbit.js';

const TAU = Math.PI * 2, SEG = 120;
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function mountRingEditor({ api, gallery, tune, pane, layer, save, toast }) {
  const E = tune.entrance;
  let on = false, picked = 0, drag = null, loop = 0, blades = [];
  const folder = pane.addFolder({ title: 'Entrance rings', expanded: false });

  /* ---------- sliders, rebuilt whenever a ring is added or removed ---------- */
  function build() {
    for (const b of blades) b.dispose();
    blades = [];
    const add = (b) => { blades.push(b); return b; };
    const presets = add(folder.addBlade({ view: 'list', label: 'start from', options: [{ text: 'choose a shape…', value: '' }, ...Object.keys(PRESETS).map((k) => ({ text: k, value: k }))], value: '' }));
    presets.on('change', (ev) => { if (!ev.value) return; E.rings = structuredClone(PRESETS[ev.value]); picked = 0; build(); save(); toast(`${ev.value} rings`); });
    E.rings.forEach((ring, i) => {
      const f = add(folder.addFolder({ title: `Ring ${i + 1}`, expanded: i === picked }));
      f.addBinding(ring, 'radius', { label: 'size', min: MIN_RADIUS, max: 6.5, step: 0.01 });
      f.addBinding(ring, 'lean', { label: 'open (0 flat, 90 circle)', min: 0, max: 90, step: 0.5 });
      f.addBinding(ring, 'turn', { label: 'turn', min: -180, max: 180, step: 0.5 });
      f.addBinding(ring, 'speed', { label: 'speed (− reverses)', min: -3, max: 3, step: 0.01 });
      f.addBinding(ring, 'share', { label: 'share of covers', min: 0.1, max: 3, step: 0.01 });
      f.addBinding(ring, 'size', { label: 'cover size', min: 0.3, max: 1.3, step: 0.01 });
      f.addButton({ title: 'Copy this ring' }).on('click', () => {
        if (E.rings.length >= 6) return toast('Six rings is the most');
        E.rings.splice(i + 1, 0, { ...ring, radius: round(ring.radius + 0.3, 2), turn: round(ring.turn + 30) }); picked = i + 1; build(); save();
      });
      f.addButton({ title: 'Remove this ring' }).on('click', () => {
        if (E.rings.length <= 1) return toast('At least one ring has to stay');
        E.rings.splice(i, 1); picked = Math.min(picked, E.rings.length - 1); build(); save();
      });
      f.on('fold', (ev) => { if (ev.expanded) { picked = i; } });
    });
    add(folder.addButton({ title: 'Add a ring' })).on('click', () => {
      if (E.rings.length >= 6) return toast('Six rings is the most');
      const outer = Math.max(...E.rings.map((r) => r.radius));
      E.rings.push({ radius: round(outer + 0.3, 2), lean: 21, turn: 0, speed: 1, share: 1, size: 1 }); picked = E.rings.length - 1; build(); save();
    });
    add(folder.addButton({ title: on ? 'Stop reshaping   Esc' : 'Reshape rings by hand   R' })).on('click', () => api.setMode(on ? null : 'rings'));
    makeGuides();
  }

  /* ---------- guide lines drawn over the scene while editing ---------- */
  const guides = new THREE.Group(); guides.visible = false; guides.renderOrder = 50; gallery.scene.add(guides);
  function makeGuides() {
    for (const line of [...guides.children]) { guides.remove(line); line.geometry.dispose(); line.material.dispose(); }
    E.rings.forEach(() => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 3), 3));
      const line = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ transparent: true, depthTest: false }));
      line.frustumCulled = false; guides.add(line);
    });
  }
  // Each ring's path in world space, as the scene itself lays it out.
  function paths() {
    gallery.syncRings();
    const frame = gallery.ringFrame();
    return gallery.orbit.rings.map((ring) => Array.from({ length: SEG }, (_, k) => {
      const p = ringPoint(ring, (k / SEG) * TAU);
      return [p[0] * frame.scale + frame.x, p[1] * frame.scale + frame.y, p[2] * frame.scale];
    }));
  }
  function drawGuides() {
    loop = requestAnimationFrame(drawGuides);
    if (guides.children.length !== E.rings.length) makeGuides();
    paths().forEach((pts, i) => {
      const line = guides.children[i], pos = line.geometry.attributes.position;
      pts.forEach((p, k) => pos.setXYZ(k, p[0], p[1], p[2])); pos.needsUpdate = true;
      line.material.color.set(i === picked ? 0xff3b6b : 0xffffff); line.material.opacity = i === picked ? 1 : 0.28;
    });
    api.queueFrame();
  }
  function ringAt(x, y) {
    let best = -1, bestD = 46;
    paths().forEach((pts, i) => pts.forEach((p) => {
      const [sx, sy] = gallery.project(p[0], p[1], p[2]), d = Math.hypot(sx - x, sy - y);
      if (d < bestD) { bestD = d; best = i; }
    }));
    return best;
  }

  /* ---------- reshaping by hand ---------- */
  const commit = () => { pane.refresh(); save(); };
  layer.addEventListener('pointerdown', (e) => {
    if (!on || e.button) return;
    const hit = ringAt(e.clientX, e.clientY);
    if (hit >= 0 && hit !== picked) { picked = hit; build(); }
    const ring = E.rings[picked];
    drag = { x: e.clientX, y: e.clientY, turn: ring.turn, lean: ring.lean, id: e.pointerId };
    layer.setPointerCapture(e.pointerId);
  });
  layer.addEventListener('pointermove', (e) => {
    if (!on || !drag) return;
    const ring = E.rings[picked];
    ring.turn = round(((drag.turn - (e.clientX - drag.x) * 0.25 + 540) % 360) - 180);   // sideways: turn it like a wheel
    ring.lean = round(clamp(drag.lean - (e.clientY - drag.y) * 0.2, 0, 90));          // up: open it, down: flatten it
    pane.refresh();
  });
  const drop = () => { if (drag) { drag = null; commit(); } };
  layer.addEventListener('pointerup', drop); layer.addEventListener('pointercancel', drop);
  layer.addEventListener('wheel', (e) => {
    if (!on) return;
    e.preventDefault();
    const ring = E.rings[picked];
    ring.radius = round(clamp(ring.radius - e.deltaY * 0.0012, MIN_RADIUS, 6.5), 2);
    commit();
  }, { passive: false });

  build();
  return {
    folder,
    set(value) {
      if (on === value) return;
      on = value; guides.visible = on;
      cancelAnimationFrame(loop);
      if (on) { folder.expanded = true; drawGuides(); }
      build(); api.queueFrame();
    },
  };
}
