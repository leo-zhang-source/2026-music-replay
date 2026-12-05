// Direct mode: pin notes on the page, tune the scene with sliders and frame
// camera shots, all saved to files Claude reads. Loaded only on the dev server
// with ?direct (see the end of main.js and tools/direct-server.js).
import { Pane } from 'tweakpane';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './direct.css';

const FIXED_ROOMS = new Set([1, 4]); // the helix and the corridor move their own camera
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
const vec = (v) => [round(v.x), round(v.y), round(v.z)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

async function post(route, body) {
  const res = await fetch('/__direct/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

export function mount(api) {
  const { gallery, canvas } = api;
  const tune = gallery.tune;
  let mode = null;            // null | 'pin' | 'free'
  let notes = [];
  let freeCam = null, controls = null, freeLoop = 0;

  /* ---------- layers ---------- */
  const layer = el('div', 'direct-layer');           // catches clicks and drags in pin / free mode
  const pins = el('div', 'direct-pins');             // markers for notes taken at this spot
  const shell = el('aside', 'direct-panel');
  const banner = el('div', 'direct-banner');
  document.body.append(pins, layer, shell, banner);

  const setBanner = (text) => { banner.textContent = text || ''; banner.hidden = !text; };
  let toastTimer = 0;
  const toast = (text) => { setBanner(text); clearTimeout(toastTimer); toastTimer = setTimeout(() => setBanner(modeHint()), 1600); };
  const modeHint = () => mode === 'pin' ? 'Pin mode · click anything to leave a note · Esc to stop'
    : mode === 'free' ? 'Free camera · drag to orbit · right-drag to pan · scroll to zoom · Esc to stop' : '';

  /* ---------- the panel ---------- */
  const pane = new Pane({ container: shell, title: 'Direct' });
  const status = { where: '' };
  pane.addBinding(status, 'where', { readonly: true, label: 'room' });
  const pinBtn = pane.addButton({ title: 'Pin a note   N' });
  const freeBtn = pane.addButton({ title: 'Free camera   C' });
  pinBtn.on('click', () => setMode(mode === 'pin' ? null : 'pin'));
  freeBtn.on('click', () => setMode(mode === 'free' ? null : 'free'));

  const shot = pane.addFolder({ title: 'This room’s camera', expanded: false });
  const useShot = shot.addButton({ title: 'Use free-camera view for this room' });
  const clearShot = shot.addButton({ title: 'Back to the built-in camera' });
  useShot.on('click', () => {
    const k = api.room;
    if (FIXED_ROOMS.has(k)) return toast(`${api.rooms[k]} moves its own camera; pin a note instead`);
    if (mode !== 'free') return toast('Turn on Free camera and frame the shot first');
    tune.rooms[k] = { camera: { pos: vec(freeCam.position), look: vec(controls.target), fov: round(freeCam.fov, 2) } };
    saveTune(); setMode(null); toast(`Saved the camera for ${api.rooms[k]}`);
  });
  clearShot.on('click', () => { delete tune.rooms[api.room]; saveTune(); toast('Built-in camera restored'); });

  const slider = (folder, obj, key, min, max, step, label) => folder.addBinding(obj, key, { min, max, step, label });
  const entrance = pane.addFolder({ title: 'Entrance', expanded: false });
  slider(entrance, tune.entrance, 'orbitSpeed', 0, 0.3, 0.002, 'orbit speed');
  slider(entrance, tune.entrance, 'cardScale', 0.4, 1.8, 0.01, 'card size');
  slider(entrance, tune.entrance, 'recordScale', 0.4, 1.8, 0.01, 'record size');
  const wall = pane.addFolder({ title: 'Album wall', expanded: false });
  slider(wall, tune.albumWall, 'step', 0.2, 0.7, 0.005, 'spacing');
  slider(wall, tune.albumWall, 'plate', 1.2, 3.6, 0.01, 'sleeve size');
  slider(wall, tune.albumWall, 'y', -1, 1.5, 0.01, 'height');
  const cam = pane.addFolder({ title: 'Camera feel', expanded: false });
  slider(cam, tune.camera, 'fovOffset', -15, 25, 0.5, 'lens (fov +/-)');
  slider(cam, tune.camera, 'parallax', 0, 3, 0.05, 'mouse parallax');
  slider(cam, tune.camera, 'follow', 1, 15, 0.25, 'camera follow');

  let tuneTimer = 0;
  function saveTune() {
    clearTimeout(tuneTimer);
    tuneTimer = setTimeout(() => post('tune', tune).then(() => toast('Saved')).catch((e) => toast('Could not save: ' + e.message)), 300);
    api.queueFrame();
  }
  pane.on('change', (ev) => { if (ev.target.key !== 'where') saveTune(); });

  const list = el('ol', 'direct-notes');
  const listHead = el('p', 'direct-notes__head');
  shell.append(listHead, list);

  /* ---------- modes ---------- */
  function setMode(next) {
    if (mode === 'free' && next !== 'free') stopFree();
    mode = next;
    if (mode === 'free') startFree();
    layer.dataset.mode = mode || '';
    pinBtn.title = mode === 'pin' ? 'Stop pinning   Esc' : 'Pin a note   N';
    freeBtn.title = mode === 'free' ? 'Back to the tour   Esc' : 'Free camera   C';
    setBanner(modeHint());
    drawPins();
  }

  function startFree(pose) {
    freeCam = gallery.camera.clone();
    if (pose) { freeCam.position.fromArray(pose.pos); freeCam.fov = pose.fov; freeCam.updateProjectionMatrix(); }
    gallery.viewCamera = freeCam;
    controls = new OrbitControls(freeCam, layer);
    controls.enableDamping = true;
    if (pose) controls.target.fromArray(pose.look); else controls.target.copy(gallery.camLook);
    const tick = () => {
      freeLoop = requestAnimationFrame(tick);
      if (freeCam.aspect !== gallery.camera.aspect) { freeCam.aspect = gallery.camera.aspect; freeCam.updateProjectionMatrix(); }
      controls.update(); api.queueFrame();
    };
    tick();
  }
  function stopFree() {
    cancelAnimationFrame(freeLoop); controls?.dispose();
    gallery.viewCamera = null; freeCam = controls = null; api.queueFrame();
  }

  /* ---------- pins ---------- */
  function currentCamera() {
    const c = gallery.viewCamera || gallery.camera;
    return { pos: vec(c.position), look: vec(mode === 'free' ? controls.target : gallery.camLook), fov: round(c.fov, 2) };
  }

  function capture(x, y) {
    // Render now so the drawing buffer still holds this frame when it is read.
    gallery.renderer.render(gallery.scene, gallery.viewCamera || gallery.camera);
    const scale = Math.min(1, 1600 / canvas.width);
    const out = document.createElement('canvas');
    out.width = Math.round(canvas.width * scale); out.height = Math.round(canvas.height * scale);
    const g = out.getContext('2d');
    g.fillStyle = getComputedStyle(document.body).backgroundColor || '#0b0a09';
    g.fillRect(0, 0, out.width, out.height);
    g.drawImage(canvas, 0, 0, out.width, out.height);
    const px = x / innerWidth * out.width, py = y / innerHeight * out.height, r = 18 * out.width / 1600 + 8;
    g.lineWidth = r / 4; g.strokeStyle = '#ff3b6b'; g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(px - r * 1.8, py); g.lineTo(px - r, py); g.moveTo(px + r, py); g.lineTo(px + r * 1.8, py);
    g.moveTo(px, py - r * 1.8); g.lineTo(px, py - r); g.moveTo(px, py + r); g.lineTo(px, py + r * 1.8); g.stroke();
    return out.toDataURL('image/jpeg', 0.86);
  }

  let draft = null;
  layer.addEventListener('click', (e) => {
    if (mode !== 'pin' || draft) return;
    const x = e.clientX, y = e.clientY;
    const hit = gallery.viewCamera ? null : gallery.pick(x, y);
    // pick() ignores the record itself; name it so a note about it says so.
    const onRecord = !hit && !gallery.viewCamera && gallery.rec.mesh.visible && gallery.ray.intersectObject(gallery.rec.mesh).length > 0;
    const image = capture(x, y);
    const context = {
      room: { index: api.room, name: api.rooms[api.room] },
      item: api.item >= 0 ? { index: api.item, of: api.itemCount() } : null,
      target: hit ? { id: hit.id, title: hit.title, kind: hit.kind } : onRecord ? { id: 'record', title: 'The record', kind: 'record' } : null,
      scrollY: Math.round(scrollY), viewport: [innerWidth, innerHeight],
      point: [Math.round(x), Math.round(y)], camera: currentCamera(), freeCamera: !!gallery.viewCamera,
      hash: location.hash,
    };
    openDraft(x, y, context, image);
  });

  function openDraft(x, y, context, image) {
    const box = el('form', 'direct-draft');
    const about = el('p', 'direct-draft__about', [context.room.name, context.target?.title].filter(Boolean).join(' · '));
    const text = el('textarea'); text.rows = 3; text.placeholder = 'What should change here?';
    const row = el('div', 'direct-draft__row');
    const cancel = el('button', null, 'Cancel'); cancel.type = 'button';
    const save = el('button', 'is-primary', 'Save note  ⏎'); save.type = 'submit';
    row.append(cancel, save); box.append(about, text, row);
    box.style.left = Math.min(x + 14, innerWidth - 300) + 'px';
    box.style.top = Math.min(y + 14, innerHeight - 170) + 'px';
    document.body.append(box);
    draft = box; text.focus();
    const close = () => { box.remove(); draft = null; };
    cancel.addEventListener('click', close);
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); box.requestSubmit(); }
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    });
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!text.value.trim()) return close();
      save.disabled = true;
      try {
        const note = await post('note', { note: { text: text.value.trim(), ...context }, shot: image });
        notes.push(note); renderList(); drawPins(); toast(`Note ${note.id} saved`);
      } catch (err) { toast('Could not save: ' + err.message); }
      close();
    });
  }

  function drawPins() {
    pins.replaceChildren();
    if (mode === 'free') return;
    for (const n of notes) {
      if (n.status !== 'open' || n.freeCamera || Math.abs(n.scrollY - scrollY) > 24) continue;
      const p = el('span', 'direct-pin', String(n.id));
      p.style.left = n.point[0] / n.viewport[0] * innerWidth + 'px';
      p.style.top = n.point[1] / n.viewport[1] * innerHeight + 'px';
      p.title = n.text; pins.append(p);
    }
  }
  addEventListener('scroll', drawPins, { passive: true });
  addEventListener('resize', drawPins);

  /* ---------- the notes list ---------- */
  function renderList() {
    const open = notes.filter((n) => n.status === 'open').length;
    listHead.textContent = notes.length ? `Notes · ${open} open · ${notes.length - open} done` : 'No notes yet. Press N and click anything.';
    list.replaceChildren(...notes.slice().reverse().map((n) => {
      const li = el('li', n.status === 'open' ? '' : 'is-done');
      const go = el('button', 'direct-notes__go');
      go.append(el('b', null, n.id), el('span', null, n.text), el('small', null, n.status === 'open' ? n.room.name : n.status));
      go.addEventListener('click', () => showNote(n));
      const del = el('button', 'direct-notes__del', '×'); del.title = 'Delete note';
      del.addEventListener('click', async () => {
        await post('note-delete', { id: n.id }); notes = notes.filter((m) => m !== n); renderList(); drawPins();
      });
      if (n.reply) li.title = n.reply;
      li.append(go, del); return li;
    }));
  }
  function showNote(n) {
    if (n.freeCamera) { setMode(null); api.goTo(n.scrollY); mode = 'free'; startFree(n.camera); layer.dataset.mode = 'free'; setBanner(modeHint()); return; }
    setMode(null); api.goTo(n.scrollY); requestAnimationFrame(drawPins);
  }

  /* ---------- keys ---------- */
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'n') setMode(mode === 'pin' ? null : 'pin');
    else if (key === 'c') setMode(mode === 'free' ? null : 'free');
    else if (key === 'h') shell.hidden = !shell.hidden;
    else if (e.key === 'Escape' && mode && !draft) setMode(null);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  /* ---------- keep the room readout current, load notes ---------- */
  setInterval(() => {
    const k = api.room, item = api.item >= 0 ? ` · ${api.item + 1}/${api.itemCount()}` : '';
    const where = `${String(k).padStart(2, '0')} ${api.rooms[k]}${item}${tune.rooms[k] ? ' · framed' : ''}`;
    if (status.where !== where) { status.where = where; pane.refresh(); }
  }, 250);

  fetch('/__direct/notes').then((r) => r.json()).then((data) => {
    notes = data; renderList();
    // ?direct&note=3 opens straight onto that note's view.
    const wanted = Number(new URLSearchParams(location.search).get('note'));
    const n = wanted && notes.find((m) => m.id === wanted);
    if (n) setTimeout(() => showNote(n), 600); else drawPins();
  });
  setMode(null);
  return { setMode };
}
