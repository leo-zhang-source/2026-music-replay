// What the owner set by hand in Direct mode, applied to the page: blocks moved,
// resized or hidden with the Move tool (tune.layout), and text rewritten or
// restyled with the Text tool (tune.text). Offsets are stored in viewport units
// so they keep their place on other screen sizes.
import { tune } from './tune.js';

// The type scale of tokens.css, as the Text tool offers it.
export const STEPS = { micro: 'Micro · 11', label: 'Label · 12', small: 'Small · 14', body: 'Body · 16', lead: 'Lead', h3: 'Heading 3', h2: 'Heading 2', h1: 'Heading 1', display: 'Display' };
export const FONTS = { sans: 'var(--sans)', serif: 'var(--serif)', mono: 'var(--mono)', zh: 'var(--zh)' };
let sheet;
export const layoutState = { stamp: 0 };   // goes up whenever the rules change, for code that places elements itself
const original = new Map();     // selector → the element and what it said before it was rewritten

// Text is stored plain: *word* is emphasis, a new line is a line break. Nothing is ever read as markup.
export function writeText(el, text) {
  el.replaceChildren(...text.split('\n').flatMap((line, i) => {
    const parts = line.split(/\*([^*]+)\*/).map((part, j) => (j % 2 ? Object.assign(document.createElement('em'), { textContent: part }) : part)).filter((part) => part !== '');
    return i ? [document.createElement('br'), ...parts] : parts;
  }));
}
export function readText(el) {
  return [...el.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.tagName === 'BR' ? '\n' : n.tagName === 'EM' ? `*${n.textContent}*` : n.classList?.contains('sr') ? '' : n.textContent)).join('').replace(/[ \t]+/g, ' ').trim();
}

export function applyLayout() {
  sheet ||= document.head.appendChild(document.createElement('style'));
  const rules = Object.entries(tune.layout || {}).map(([selector, v]) =>
    `${selector}{translate:${v.x || 0}vw ${v.y || 0}vh;scale:${v.s ?? 1};${v.hidden ? 'visibility:hidden;' : ''}}`);
  for (const [selector, v] of Object.entries(tune.text || {})) {
    rules.push(`${selector}{${STEPS[v.step] ? `font-size:var(--t-${v.step}) !important;` : ''}${v.size && v.size !== 1 ? `zoom:${v.size};` : ''}${FONTS[v.font] ? `font-family:${FONTS[v.font]} !important;` : ''}${v.weight ? `font-weight:${v.weight} !important;` : ''}${v.italic == null ? '' : `font-style:${v.italic ? 'italic' : 'normal'} !important;`}}`);
    if (v.text == null) continue;
    const el = original.get(selector)?.el || document.querySelector(selector);
    if (!el) continue;
    if (!original.has(selector)) original.set(selector, { el, nodes: [...el.childNodes].map((n) => n.cloneNode(true)) });
    if (readText(el) !== v.text) writeText(el, v.text);
  }
  // text whose rewrite was taken away goes back to what the page says
  for (const [selector, { el, nodes }] of original) {
    if (tune.text?.[selector]?.text != null) continue;
    el.replaceChildren(...nodes); original.delete(selector);
  }
  sheet.textContent = rules.join('\n');
  layoutState.stamp++;
}
