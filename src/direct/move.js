// Move tool: drag any block of text or interface to a new place, resize it
// with [ and ], hide it with Delete. Everything is saved to tune.layout.
import { applyLayout } from '../layout.js';

const BLOCKS = '.stage > *, .room--flow > *, .ledger__grid > *, .location, .steps, .controls, .marquee__set, .colophon > *';
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

export function selectorFor(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  const parts = [];
  let node = el;
  while (node && node !== document.body && !node.id) {
    const index = [...node.parentElement.children].indexOf(node) + 1;
    parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`);
    node = node.parentElement;
  }
  return (node && node.id ? '#' + CSS.escape(node.id) : 'body') + ' > ' + parts.join(' > ');
}

export function mountMover({ api, tune, save, toast }) {
  tune.layout ||= {};
  let on = false, hover = null, picked = null, drag = null;
  const frame = document.createElement('div'); frame.className = 'direct-frame'; frame.hidden = true;
  const tag = document.createElement('span'); frame.append(tag); document.body.append(frame);
  // a button anyone can find, for putting the picked block back where it was designed
  const back = document.createElement('button'); back.type = 'button'; back.className = 'direct-frame__reset'; back.textContent = 'Reset position'; back.hidden = true; frame.append(back);
  back.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); resetPicked(); }, true);
  const rooms = [...document.querySelectorAll('.room')];

  function blockAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el.closest('[class^="direct-"], .tp-dfwv, .direct-panel')) return null;
      const block = el.closest(BLOCKS);
      if (!block || block.tagName === 'CANVAS') continue;
      const room = block.closest('.room');
      if (room && rooms.indexOf(room) !== api.room) continue;
      if (getComputedStyle(block).visibility === 'hidden') continue;
      return block;
    }
    return null;
  }
  function outline(el) {
    frame.hidden = !el; if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(frame.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    frame.classList.toggle('is-picked', el === picked);
    back.hidden = el !== picked || !tune.layout[selectorFor(el)];
    tag.textContent = el === picked ? 'drag to move · [ ] to resize · Delete hides · 0 resets' : 'click to select';
  }
  const entry = (el) => (tune.layout[selectorFor(el)] ||= { x: 0, y: 0, s: 1 });
  const commit = () => { applyLayout(); save(); requestAnimationFrame(() => outline(picked || hover)); };
  function resetPicked() {
    if (!picked) return toast('Click a block first, then reset it');
    delete tune.layout[selectorFor(picked)]; commit(); toast('Back where it was designed');
  }

  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  addEventListener('pointerdown', (e) => {
    if (!on || e.button || e.target.closest?.('.direct-panel, .direct-frame__reset')) return;
    const el = blockAt(e.clientX, e.clientY);
    picked = el; outline(el);
    if (!el) return;
    stop(e);
    const v = entry(el);
    drag = { el, x: e.clientX, y: e.clientY, x0: v.x, y0: v.y };
  }, true);
  addEventListener('pointermove', (e) => {
    if (!on) return;
    if (drag) {
      const v = entry(drag.el);
      v.x = round(drag.x0 + ((e.clientX - drag.x) / innerWidth) * 100); v.y = round(drag.y0 + ((e.clientY - drag.y) / innerHeight) * 100);
      applyLayout(); outline(drag.el); return;
    }
    hover = blockAt(e.clientX, e.clientY); outline(picked || hover);
  }, true);
  addEventListener('pointerup', () => { if (drag) { drag = null; commit(); } }, true);
  addEventListener('click', (e) => { if (on && !e.target.closest?.('.direct-panel')) stop(e); }, true);
  addEventListener('scroll', () => { if (on) { picked = null; outline(null); } }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!on || !picked || e.target.closest?.('input, textarea')) return;
    const v = entry(picked);
    if (e.key === ']') v.s = round(Math.min(3, (v.s ?? 1) * 1.05), 3);
    else if (e.key === '[') v.s = round(Math.max(0.3, (v.s ?? 1) / 1.05), 3);
    else if (e.key === '0') delete tune.layout[selectorFor(picked)];
    else if (e.key === 'Delete' || e.key === 'Backspace') { v.hidden = true; toast('Hidden. “Show hidden things” in the Layout folder brings it back.'); }
    else if (e.key.startsWith('Arrow')) {
      const step = e.shiftKey ? 1 : 0.1;
      if (e.key === 'ArrowLeft') v.x = round(v.x - step); if (e.key === 'ArrowRight') v.x = round(v.x + step);
      if (e.key === 'ArrowUp') v.y = round(v.y - step); if (e.key === 'ArrowDown') v.y = round(v.y + step);
    } else return;
    stop(e);
    if (v.hidden) { picked = null; }
    commit();
  }, true);

  const inRoom = (selector) => { const el = document.querySelector(selector); const room = el?.closest('.room'); return !room || rooms.indexOf(room) === api.room; };
  return {
    set(value) { on = value; document.body.classList.toggle('direct-moving', on); if (!on) { picked = hover = drag = null; outline(null); } },
    resetPicked,
    showHidden() { for (const [sel, v] of Object.entries(tune.layout)) if (v.hidden && inRoom(sel)) delete v.hidden; commit(); },
    resetRoom() { for (const sel of Object.keys(tune.layout)) if (inRoom(sel)) delete tune.layout[sel]; picked = null; commit(); },
  };
}
