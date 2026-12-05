// Positions set by hand in Direct mode's Move tool: each entry nudges, scales
// or hides one block of the page. Offsets are stored in viewport units so
// they keep their place on other screen sizes.
import { tune } from './tune.js';

let sheet;
export function applyLayout() {
  sheet ||= document.head.appendChild(document.createElement('style'));
  sheet.textContent = Object.entries(tune.layout || {}).map(([selector, v]) =>
    `${selector}{translate:${v.x || 0}vw ${v.y || 0}vh;scale:${v.s ?? 1};${v.hidden ? 'visibility:hidden;' : ''}}`).join('\n');
}
