// Text tool: click any words on the page to rewrite them and set their size,
// typeface and weight; drag them to move them. Saved to tune.text (and
// tune.layout for the position) and applied by src/layout.js, which ships.
import { applyLayout, readText, FONTS, STEPS } from '../layout.js';
import { selectorFor, placeBar } from './move.js';

const WORDS = 'h1, h2, h3, h4, p, li, dt, dd, small, figcaption, blockquote, button, a, b, label, span';
const INLINE = new Set(['EM', 'BR']);
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function mountTextEditor({ api, tune, save, toast }) {
  tune.text ||= {}; tune.layout ||= {};
  let on = false, hover = null, picked = null, press = null;
  const frame = el('div', 'direct-frame'); frame.hidden = true; const tag = el('span'); frame.append(tag);
  const box = el('form', 'direct-textbox'); box.hidden = true;
  document.body.append(frame, box);
  const rooms = [...document.querySelectorAll('.room')];

  // The words under the pointer: the smallest element that holds text of its own.
  function wordsAt(x, y) {
    for (const node of document.elementsFromPoint(x, y)) {
      if (node.closest('[class^="direct-"], .tp-dfwv, .direct-panel')) return null;
      if (node.tagName === 'CANVAS' || !node.closest('main, .location, .controls, .colophon, .marquee, .obi')) continue;
      let target = INLINE.has(node.tagName) ? node.parentElement : node;
      target = target.closest(WORDS);
      if (!target || !target.textContent.trim() || target.querySelector('h1, h2, h3, p, li, ul, ol')) continue;
      const room = target.closest('.room');
      if (room && rooms.indexOf(room) !== api.room) continue;
      if (getComputedStyle(target).visibility === 'hidden') continue;
      return target;
    }
    return null;
  }
  // Words the page fills in from the Replay data, or that carry more than plain text, keep their content.
  const fixed = (node) => !!node.closest('[data-f], [data-name], [data-rank]') || !!node.querySelector('[data-f]') || [...node.children].some((c) => !INLINE.has(c.tagName) && !c.classList.contains('sr'));
  function outline(node) {
    frame.hidden = !node; if (!node) return;
    const r = node.getBoundingClientRect();
    Object.assign(frame.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    frame.classList.toggle('is-picked', node === picked); placeBar(frame, r);
    tag.textContent = node === picked ? 'drag to move' : 'click to edit · drag to move';
  }
  const commit = () => { applyLayout(); save(); requestAnimationFrame(() => outline(picked || hover)); };
  const entry = () => (tune.text[selectorFor(picked)] ||= {});
  const tidy = (selector) => { const v = tune.text[selector]; if (v && !Object.keys(v).length) delete tune.text[selector]; };

  function field(label, control) { const row = el('label', 'direct-textbox__row'); row.append(el('span', null, label), control); return row; }
  function select(options, value, change) {
    const s = el('select');
    for (const [name, v] of options) { const o = el('option', null, name); o.value = v; s.append(o); }
    s.value = value; s.addEventListener('change', () => change(s.value)); return s;
  }
  function open(node) {
    picked = node; outline(node);
    const selector = selectorFor(node), v = tune.text[selector] || {}, locked = fixed(node);
    const set = (key, value) => { const e = entry(); if (value === '' || value == null) delete e[key]; else e[key] = value; tidy(selector); commit(); };
    box.replaceChildren();
    const words = el('textarea'); words.rows = 3; words.value = v.text ?? readText(node); words.disabled = locked;
    words.addEventListener('input', () => set('text', words.value));
    const size = el('input'); size.type = 'range'; size.min = 0.5; size.max = 2.5; size.step = 0.01; size.value = v.size ?? 1;
    const sizeOut = el('output', null, Math.round((v.size ?? 1) * 100) + '%');
    size.addEventListener('input', () => { sizeOut.textContent = Math.round(size.value * 100) + '%'; set('size', Number(size.value) === 1 ? null : round(Number(size.value))); });
    const sizeRow = el('span', 'direct-textbox__size'); sizeRow.append(size, sizeOut);
    const reset = el('button', null, 'Reset this text'); reset.type = 'button';
    reset.addEventListener('click', () => { delete tune.text[selector]; delete tune.layout[selector]; commit(); open(node); toast('Back as designed'); });
    const done = el('button', 'is-primary', 'Done'); done.type = 'button'; done.addEventListener('click', close);
    const place = el('button', null, 'Reset position'); place.type = 'button'; place.hidden = !tune.layout[selector];
    place.addEventListener('click', () => { delete tune.layout[selector]; commit(); open(node); toast('Back where it was designed'); });
    const buttons = el('div', 'direct-textbox__buttons'); buttons.append(reset, place, done);
    box.append(
      el('p', 'direct-textbox__about', locked ? 'These words come from your Replay data, so only their look can change here.' : 'Type to rewrite. Put *stars* round a word for italics.'),
      words,
      field('Size', select([['As designed', ''], ...Object.entries(STEPS).map(([k, name]) => [name, k])], v.step || '', (value) => set('step', value))),
      field('Fine-tune', sizeRow),
      field('Typeface', select([['As designed', ''], ['Sans (Mona Sans)', 'sans'], ['Serif (Bodoni Moda)', 'serif'], ['Mono (Geist Mono)', 'mono'], ['Chinese serif', 'zh']].filter(([, k]) => !k || FONTS[k]), v.font || '', (value) => set('font', value))),
      field('Weight', select([['As designed', ''], ['Light', 300], ['Regular', 400], ['Medium', 500], ['Semibold', 600], ['Bold', 700], ['Heavy', 800]], v.weight || '', (value) => set('weight', value ? Number(value) : null))),
      field('Slant', select([['As designed', ''], ['Italic', '1'], ['Upright', '0']], v.italic == null ? '' : v.italic ? '1' : '0', (value) => set('italic', value === '' ? null : value === '1'))),
      buttons,
    );
    box.hidden = false;
    const r = node.getBoundingClientRect(), w = 300, h = box.offsetHeight || 330;
    box.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    box.style.top = (r.bottom + h + 16 < innerHeight ? r.bottom + 12 : Math.max(8, r.top - h - 12)) + 'px';
    if (!locked) words.focus();
  }
  function close() { box.hidden = true; picked = null; outline(hover); }

  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  const inTool = (e) => e.target.closest?.('.direct-panel, .direct-textbox');
  addEventListener('pointerdown', (e) => {
    if (!on || e.button || inTool(e)) return;
    const node = wordsAt(e.clientX, e.clientY);
    stop(e);
    if (!node) return close();
    const v = tune.layout[selectorFor(node)] || {};
    press = { node, x: e.clientX, y: e.clientY, x0: v.x || 0, y0: v.y || 0, moved: false };
  }, true);
  addEventListener('pointermove', (e) => {
    if (!on) return;
    if (press) {
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return;
      press.moved = true; box.hidden = true; picked = press.node;
      const v = (tune.layout[selectorFor(press.node)] ||= { x: 0, y: 0, s: 1 });
      v.x = round(press.x0 + ((e.clientX - press.x) / innerWidth) * 100); v.y = round(press.y0 + ((e.clientY - press.y) / innerHeight) * 100);
      applyLayout(); outline(press.node); return;
    }
    if (inTool(e)) return;
    hover = wordsAt(e.clientX, e.clientY); outline(picked || hover);
  }, true);
  addEventListener('pointerup', () => {
    if (!press) return;
    const { node, moved } = press; press = null;
    if (moved) commit();
    open(node);
  }, true);
  addEventListener('click', (e) => { if (on && !inTool(e)) stop(e); }, true);
  addEventListener('scroll', () => { if (on && picked) close(); }, { passive: true });
  box.addEventListener('submit', (e) => e.preventDefault());
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  const inRoom = (selector) => { const node = document.querySelector(selector); const room = node?.closest('.room'); return !room || rooms.indexOf(room) === api.room; };
  return {
    set(value) { on = value; document.body.classList.toggle('direct-texting', on); if (!on) { hover = press = null; close(); outline(null); } },
    refresh() { if (picked && !box.hidden) open(picked); else outline(picked || hover); },
    resetRoom() { for (const selector of Object.keys(tune.text)) if (inRoom(selector)) delete tune.text[selector]; close(); commit(); },
  };
}
