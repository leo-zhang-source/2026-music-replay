// Direct mode: pin notes on the page, tune the scene with sliders and frame
// camera shots, all saved to files Claude reads. Loaded only on the dev server
// with ?direct (see the end of main.js and tools/direct-server.js).
import { Pane } from 'tweakpane';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DEFAULTS } from '../tune.js';
import { applyLayout } from '../layout.js';
import { SCHEMA } from './schema.js';
import { mountMover } from './move.js';
import { mountTextEditor } from './text.js';
import { mountRingEditor } from './rings.js';
import './direct.css';

const FIXED_ROOMS = new Set([1]); // the helix moves its own camera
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
    : mode === 'free' ? 'Free camera · drag to orbit · right-drag to pan · scroll to zoom · Esc to stop'
    : mode === 'move' ? 'Move mode · click any text or control, then drag it · “Reset position” on the block puts it back · ⌘Z undoes · Esc to stop'
    : mode === 'text' ? 'Text mode · click any words to rewrite or restyle them · drag to move them · ⌘Z undoes · Esc to stop'
    : mode === 'rings' ? 'Ring editor · click a ring to pick it · drag sideways to turn it, up or down to open or flatten it · scroll to resize · Esc to stop' : '';

  /* ---------- the panel ---------- */
  const pane = new Pane({ container: shell, title: 'Direct' });
  const status = { where: '' };
  pane.addBinding(status, 'where', { readonly: true, label: 'room' });
  const pinBtn = pane.addButton({ title: 'Pin a note   N' });
  const freeBtn = pane.addButton({ title: 'Free camera   C' });
  const moveBtn = pane.addButton({ title: 'Move things   M' });
  const textBtn = pane.addButton({ title: 'Edit text   T' });
  pane.addButton({ title: 'Undo last move, edit or reset   ⌘Z' }).on('click', () => undo());
  textBtn.on('click', () => setMode(mode === 'text' ? null : 'text'));
  moveBtn.on('click', () => setMode(mode === 'move' ? null : 'move'));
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

  // Sliders, switches and colours, built from schema.js. A folder tied to a room opens when you enter it.
  const at = (path) => { const keys = path.split('.'); const key = keys.pop(); return [keys.reduce((o, k) => o[k], tune), keys.reduce((o, k) => o[k], DEFAULTS), key]; };
  const roomFolders = [];
  for (const group of SCHEMA) {
    const folder = pane.addFolder({ title: group.title, expanded: false });
    if (group.room != null) roomFolders.push({ folder, room: group.room });
    for (const [path, label, min, max, step] of group.rows) {
      const [obj, , key] = at(path);
      folder.addBinding(obj, key, min == null ? { label } : typeof min === 'object' ? { label, ...min } : { label, min, max, step });
    }
    folder.addButton({ title: 'Reset this group' }).on('click', () => {
      // a slip of the hand here used to throw the owner's settings away, so the reset can be undone
      const before = group.rows.map(([path]) => { const [obj, , key] = at(path); return [obj, key, structuredClone(obj[key])]; });
      for (const [path] of group.rows) { const [obj, def, key] = at(path); obj[key] = structuredClone(def[key]); }
      pane.refresh(); saveTune();
      past.push(() => { for (const [obj, key, value] of before) obj[key] = value; pane.refresh(); saveTune(); });
      setTimeout(() => toast(`${group.title} reset · ⌘Z brings your settings back`), 400);
    });
  }
  const layoutFolder = pane.addFolder({ title: 'Layout and text (Move, Edit text)', expanded: false });
  layoutFolder.addButton({ title: 'Reset the selected block’s position' }).on('click', () => { if (mode !== 'move') setMode('move'); mover.resetPicked(); });
  layoutFolder.addButton({ title: 'Show hidden things in this room' }).on('click', () => mover.showHidden());
  layoutFolder.addButton({ title: 'Put this room back as designed' }).on('click', () => { mover.resetRoom(); texter.resetRoom(); saveLayout(); });
  let openRoom = -1;
  const followRoom = (k) => {
    if (k === openRoom) return; openRoom = k;
    for (const f of roomFolders) f.folder.expanded = f.room === k;
  };

  let tuneTimer = 0;
  function saveTune() {
    clearTimeout(tuneTimer);
    tuneTimer = setTimeout(() => post('tune', tune).then(() => toast('Saved')).catch((e) => toast('Could not save: ' + e.message)), 300);
    api.applyPage(); api.queueFrame();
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
    layer.dataset.mode = mode === 'move' || mode === 'text' ? '' : mode || '';
    texter.set(mode === 'text');
    textBtn.title = mode === 'text' ? 'Stop editing text   Esc' : 'Edit text   T';
    ringEditor.set(mode === 'rings');
    mover.set(mode === 'move');
    if (mode === 'move' || mode === 'text') layoutFolder.expanded = true;
    moveBtn.title = mode === 'move' ? 'Stop moving   Esc' : 'Move things   M';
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
    gallery.draw();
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
    const onRecord = !hit && !gallery.viewCamera && gallery.rec.mesh.visible && gallery.ray.intersectObject(gallery.rec.mesh, true).length > 0;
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
    const asked = notes.filter((n) => n.status === 'question').length;
    listHead.textContent = notes.length ? `Notes · ${open} open` + (asked ? ` · ${asked} need your answer` : '') : 'No notes. Press N and click anything. Finished notes clear themselves.';
    list.replaceChildren(...notes.slice().reverse().map((n) => {
      const li = el('li', n.status === 'open' ? '' : n.status === 'question' ? 'is-question' : 'is-done');
      const go = el('button', 'direct-notes__go');
      go.append(el('b', null, n.id), el('span', null, n.text), el('small', null, n.status === 'open' ? n.room.name : n.status === 'question' ? 'Claude asks' : 'done'));
      if (n.reply) go.append(el('em', 'direct-notes__reply', n.reply));
      go.addEventListener('click', () => showNote(n));
      const del = el('button', 'direct-notes__del', '×'); del.title = 'Delete note';
      del.addEventListener('click', async () => {
        await post('note-delete', { id: n.id }); notes = notes.filter((m) => m !== n); renderList(); drawPins();
      });
      li.append(go, del); return li;
    }));
  }
  function showNote(n) {
    if (n.freeCamera) { setMode(null); api.goTo(n.scrollY); mode = 'free'; startFree(n.camera); layer.dataset.mode = 'free'; setBanner(modeHint()); return; }
    setMode(null); api.goTo(n.scrollY); requestAnimationFrame(drawPins);
  }

  /* ---------- undo for the Move and Text tools ---------- */
  const shape = () => JSON.stringify({ layout: tune.layout, text: tune.text });
  const past = []; let present = shape();
  function saveLayout() {
    const now = shape();
    if (now !== present) { past.push(present); if (past.length > 400) past.shift(); present = now; }
    saveTune();
  }
  function undo() {
    const back = past.pop();
    if (!back) return toast('Nothing to undo');
    if (typeof back === 'function') { back(); setTimeout(() => toast('Undone'), 400); return; }
    const was = JSON.parse(back);
    for (const key of ['layout', 'text']) { for (const k of Object.keys(tune[key])) delete tune[key][k]; Object.assign(tune[key], was[key]); }
    present = back; applyLayout(); saveTune(); toast('Undone');
    requestAnimationFrame(() => { mover.refresh(); texter.refresh(); });
  }
  addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z' || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); undo();
  }, true);

  /* ---------- keys ---------- */
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'n') setMode(mode === 'pin' ? null : 'pin');
    else if (key === 'c') setMode(mode === 'free' ? null : 'free');
    else if (key === 'm') setMode(mode === 'move' ? null : 'move');
    else if (key === 't') setMode(mode === 'text' ? null : 'text');
    else if (key === 'r') { if (mode !== 'rings') api.goTo(0); setMode(mode === 'rings' ? null : 'rings'); }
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
    followRoom(k);
  }, 250);

  fetch('/__direct/notes').then((r) => r.json()).then((data) => {
    notes = data; renderList();
    // ?direct&note=3 opens straight onto that note's view.
    const wanted = Number(new URLSearchParams(location.search).get('note'));
    const n = wanted && notes.find((m) => m.id === wanted);
    if (n) setTimeout(() => showNote(n), 600); else drawPins();
  });
  const mover = mountMover({ api, tune, save: saveLayout, toast });
  const texter = mountTextEditor({ api, tune, save: saveLayout, toast });
  const ringEditor = mountRingEditor({ api: { ...api, setMode: (m) => { if (m === 'rings') api.goTo(0); setMode(m); } }, gallery, tune, pane, layer, save: () => saveTune(), toast });
  roomFolders.push({ folder: ringEditor.folder, room: 0 });
  setMode(null);
  return { setMode };
}
