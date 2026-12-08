import './tokens.css';
import './style.css';
import { studies, mountGenreRoom } from './genres.js';
import { HELIX, OBJECT_BY_ID, PREFIX, ROOMS, COUNTS, HELIX_ROOM, ALBUM_ROOM, albumAt, albumSlot } from './collection.js';
import { createStillGallery } from './still-gallery.js';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { tune } from './tune.js';
import { applyLayout, layoutState } from './layout.js';
import { ARTISTS, SONGS, ALBUMS, MONTHS, MILESTONES, KIND, PLAYLISTS, fmt, dur, hours, amUrl, thumb, guideTrack } from './data.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pad = (n, w = 2) => String(n).padStart(w, '0');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionPreference.matches;

// tiny element builder: text goes in as text, never as markup
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
  return e;
}

const ROOM_META = ['Prologue', 'Artists', 'Top Songs', 'Top Albums', 'Month by Month', 'Listening Milestones', 'Top Playlists', 'Genre Studies', 'Epilogue'];
const DISC_TONE = { m: [236, 178, 86], s: [240, 128, 104], a: [130, 222, 180], top: [206, 218, 255] };

const sections = $$('.room');
const genreRoom = ROOMS.indexOf('genres');
let genreView;
const canvas = $('#gl');
const body = document.body;

/* ---------- the 3D gallery ---------- */
let gallery = null, still = null;
function useStillGallery() {
  if (still) return;
  gallery = null;
  body.classList.add('no-gl');
  still = createStillGallery($('#still-gallery'), openDetail);
  if (detailPlate) showDetailImage(detailPlate);
  queueFrame();
}
canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); useStillGallery(); });

/* ---------- smooth scrolling ---------- */
// A mouse wheel moves the page in steps, and the browser scrolls on a different
// beat from the 3D scene. Lenis turns wheel and trackpad input into a glide, and
// it is advanced inside the same frame that draws the scene (see frame()), so
// the page, the labels and the 3D layer always move together.
let lenis = null;
function startSmoothScroll() {
  if (lenis || reduced) return;
  lenis = new Lenis({
    autoRaf: false, smoothWheel: true, syncTouch: false, anchors: false,
    lerp: tune.page.scrollEase, wheelMultiplier: tune.page.scrollSpeed,
    // Panels that scroll on their own, and Direct mode's tools, keep the browser's own scrolling.
    prevent: (node) => !!node.closest?.(OWN_SCROLL),
    // the tail of a flick that already has its landing moves nothing, here or in the browser
    virtualScroll: ({ event }) => { if (event.type !== 'wheel' || !readWheel(event)) return true; if (event.cancelable) event.preventDefault(); return false; },
  });
}
const OWN_SCROLL = 'dialog, .detail, [data-lenis-prevent], [class^="direct-"], .tp-dfwv';
const scrollNow = () => (lenis ? lenis.scroll : scrollY);
function jumpTo(y) { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: 'instant' }); }
function glideTo(y) { if (lenis) springTo(y, 0); else scrollTo({ top: y, behavior: 'smooth' }); }

/* ---------- coming to rest ---------- */
// The scene is composed for certain places on the page: each exhibit of a room, and either side of a doorway between
// two rooms. A visitor who stops scrolling anywhere else is carried on to the nearest of them, so nothing is ever left
// half-way through its move. The landing is chosen the way a phone's pager chooses it: from where the scroll was
// heading (Lenis's own target) and the direction of travel, not from where the page happens to be. The move is a
// critically damped spring that starts at the page's present speed, so the glide becomes the landing with no stop in
// between, and any wheel, touch or key takes the page back at once.
let restMap = [];                                  // [from, to] stretches of the page where nothing should stay
const rest = { armed: false, from: null, at: 0, keys: false, click: 0, past: null, kick: null, ahead: null, on: false, target: 0, y: 0, v: 0, w: 0 };
const flow = { dir: 0, at: 0, last: 0, log: [], coast: false, event: null, swallow: false };      // the wheel or trackpad, as it is arriving
let touching = false, keyAt = 0, pageSpeed = 0, lastY = 0;
function mapRests() {
  restMap = [];
  rooms.forEach((r, k) => {
    const pin = r.h - stageH, n = COUNTS[ROOMS[k]];
    if (pin < 0) return;
    // a room of exhibits rests on each of them; the reading rooms (and the genre sleeves, where they are a plain list) scroll freely
    if (n > 1 && (k !== genreRoom || r.el.classList.contains('is-pinned'))) {
      for (let i = 0; i < n - 1; i++) restMap.push([Math.round(r.top + pin * i / (n - 1)), Math.round(r.top + pin * (i + 1) / (n - 1))]);
    }
    if (k < rooms.length - 1) restMap.push([Math.round(r.top + pin), Math.round(rooms[k + 1].top)]);      // the doorway to the next room
  });
  if (rest.on) rearm(null);      // the window changed under a landing: choose again
}
function restFor(land, dir, slack) {
  for (const [a, b] of restMap) {
    if (land <= a + .5 || land >= b - .5) continue;
    const give = Math.min(slack, (b - a) * .2);      // a nudge smaller than this goes back where it came from
    if (dir > 0) return land - a > give ? b : a;
    if (dir < 0) return b - land > give ? a : b;
    return land - a < b - land ? a : b;
  }
  return null;
}
function springTo(y, speed) {
  const from = scrollNow(), gap = Math.abs(y - from);
  // short moves land quickly, a whole doorway takes about a second; never so soft that the page runs past
  const time = (.42 + .7 * Math.min(1, gap / stageH)) / (tune.page.restSpeed || 1);
  const toward = (y - from) * speed > 0 ? Math.abs(speed) / Math.max(gap, 1) : 0;
  Object.assign(rest, { on: true, armed: false, target: y, y: from, v: speed, w: clamp(Math.max(6.64 / time, toward), 3, 30) });
  queueFrame();
}
function stepRest(dt) {
  const w = rest.w, d = rest.y - rest.target, c = rest.v + w * d, e = Math.exp(-w * dt);
  rest.y = rest.target + (d + c * dt) * e;
  rest.v = (rest.v - c * w * dt) * e;
  if (Math.abs(rest.y - rest.target) < .5 && Math.abs(rest.v) < 12) { rest.on = false; jumpTo(rest.target); }
  else jumpTo(rest.y);
}
// the visitor moved the page themselves: let go of any landing, and look again once they stop
// One click of a mouse wheel (`click`, its direction) is a whole step by itself: it sets off at once, from the speed the
// page already had, and a second click while the first is still landing asks for the place after that one.
function stir(keys = false, click = 0, landing = null) {
  if (!lenis) return;
  rest.past = click && landing != null && (landing - scrollNow()) * click > 0 ? landing : null;
  rest.on = false;
  if (!rest.armed) { rest.armed = true; rest.from = scrollNow(); rest.keys = keys; }
  rest.click = click; rest.kick = click ? pageSpeed : null; rest.ahead = null;
  rest.at = click ? 0 : performance.now();
}
/* A trackpad does not say when the fingers lift, but what follows has a shape: a dense stream that only ever gets
   smaller. Once three short stretches in a row have each been smaller than the last, the page is coasting, and how far
   it still has to run can be worked out from how fast the stream is dying away. The landing is chosen from that, while
   the page is still moving fast, so the flick runs straight into it instead of slowing down first and setting off
   again. The rest of that stream is then ignored (it is the same flick), until something larger or the other way
   arrives. Returns true for an event that should move nothing. */
function readWheel(e) {
  if (flow.event === e) return flow.swallow;
  flow.event = e; flow.swallow = false;
  const landing = rest.on ? rest.target : null;
  const now = performance.now(), size = Math.abs(e.deltaY), dir = Math.sign(e.deltaY), since = now - flow.at;
  // a wheel over a panel that scrolls by itself, or a pinch to zoom, does not move the page
  const page = dir && !e.ctrlKey && lenis && !lenis.isStopped && !e.target.closest?.(OWN_SCROLL);
  if (page && flow.coast && dir === flow.dir && since < 90 && size <= flow.last * 1.1 + 1) { flow.at = now; flow.last = size; return (flow.swallow = true); }
  cancelJump(); pendingStep = null; pendingRoom = null;
  if (!page) return false;
  if (dir !== flow.dir || since > 90) flow.log.length = 0;
  // a trackpad begins gently; a large first movement after a pause is the click of a mouse wheel
  const click = size >= 60 && since > 80 ? dir : 0;
  Object.assign(flow, { dir, at: now, last: size, coast: false });
  stir(false, click, landing);
  const log = flow.log; log.push(now, size);
  while (log[0] < now - 150) log.splice(0, 2);
  const sum = [0, 0, 0], count = [0, 0, 0];
  for (let i = 0; i < log.length; i += 2) { const w = Math.min(2, Math.floor((now - log[i]) / 50)); sum[w] += log[i + 1]; count[w]++; }
  if (!click && Math.min(...count) >= 2 && sum[2] > sum[1] * 1.04 && sum[1] > sum[0] * 1.04) {
    const fade = clamp(100 / Math.log(sum[2] / sum[0]), 120, 450);      // milliseconds for the stream to fall to about a third
    rest.ahead = dir * (sum[0] / 50) * fade * Math.exp(-25 / fade) * tune.page.scrollSpeed;
  }
  return false;
}
function letBe() { rest.on = rest.armed = false; }
function rearm(from) { Object.assign(rest, { on: false, armed: true, from, keys: false, click: 0, past: null, kick: null, at: 0 }); queueFrame(); }
function comeToRest(now, y) {
  if (!lenis) return;
  if (activeJump) { rest.armed = false; return; }      // a walk to another room is already under way
  if (!rest.on && lenis.isScrolling === 'native' && Math.abs(y - lastY) > .01) stir(now - keyAt < 600);      // touch, keys, the scrollbar
  if (!rest.armed) return;
  if (!tune.page.rest || lenis.isStopped) { rest.armed = false; return; }
  if (touching || dragging) { rest.at = now; return; }
  if (rest.ahead != null) {      // coasting: where will it run out?
    const to = restFor(lenis.targetScroll + rest.ahead, Math.sign(rest.ahead), 48);
    rest.ahead = null;
    if (to != null) { flow.coast = true; springTo(to, pageSpeed); return; }
  }
  if (now - rest.at < 90) return;      // a trackpad sends a steady stream until it has finished; a gap this long means the hand has stopped
  rest.armed = false;
  const land = rest.past == null ? lenis.targetScroll : rest.past + rest.click * 60, moved = rest.from == null ? 0 : land - rest.from;
  const to = restFor(land, Math.abs(moved) < 1 ? 0 : Math.sign(moved), rest.keys ? 6 : 48) ?? rest.past;
  if (to != null && Math.abs(to - y) >= .5) springTo(to, rest.kick ?? pageSpeed);
}

/* ---------- scroll geometry ---------- */
let logoScale = .18;
let rooms = [], stageH = innerHeight, layoutWidth = innerWidth, layoutHeight = innerHeight;
let presentedY = 0, colophonTop = Infinity;
const svhProbe = document.body.appendChild(Object.assign(document.createElement('div'), { ariaHidden: 'true' }));
svhProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
function measure() {
  layoutWidth = innerWidth;
  layoutHeight = innerHeight;
  stageH = svhProbe.offsetHeight || innerHeight;    // the stages are drawn at dvh; the scroll is measured at svh, which a phone's toolbar does not change
  logoScale = Math.min(1, (layoutWidth < 650 ? 23 : 30) / parseFloat(getComputedStyle($('.marquee__word')).fontSize));
  genreView?.measure(stageH);
  colophonTop = $('.colophon').offsetTop;
  if (gallery) gallery.listEdge = $('.ledger').getBoundingClientRect().right / layoutWidth;   // the stacks of sleeves keep to the right of it
  rooms = sections.map((el, i) => Object.assign(rooms[i] || { el, stage: $('.stage', el) }, { top: el.offsetTop, h: el.offsetHeight }));
  mapRests();
}
function stateAt(y) {
  let k = 0;
  for (let i = 0; i < rooms.length; i++) if (y >= rooms[i].top - 0.5) k = i;
  const r = rooms[k], pin = Math.max(1, r.h - stageH);
  return { k, u: clamp((y - r.top) / pin), b: k < rooms.length - 1 ? clamp((y - r.top - pin) / stageH) : 0 };
}
function itemY(k, i) {
  const room = rooms[k];
  if (k === HELIX_ROOM) i = albumSlot(i);
  const offset = k === genreRoom ? genreView.offset(i, room, stageH) : i * (room.h - stageH) / (COUNTS[ROOMS[k]] - 1);
  return room.top + offset;
}
let pendingStep = null, pendingRoom = null, activeJump = null;
const curtain = $('.room-curtain');
// A phone fades with the curtain instead of the browser's view transition, which captures the whole page (the 3D layer
// included) twice over at three times the screen's size, just when a jump starts: Safari on a phone closed the page
// there. The same test as LEAN in record.js (not imported here, which would pull the 3D code into the first download).
const phone = Math.min(screen.width, screen.height) < 600;
function cancelJump() {
  const jump = activeJump;
  activeJump = null;
  jump?.cancel?.();
  letBe();
}
function landAt(y) {
  jumpTo(y);
  const st = stateAt(scrollNow());
  if (gallery) {
    gallery.snap = true;
    gallery.update(0, st);
  }
  sync(st, 0);
  queueFrame();
}
async function go(y, animate) {
  cancelJump();
  y = Math.round(y);
  if (!animate || reduced) { landAt(y); return; }
  // Keep both ends of the opening transition in the same live scene.
  const entrance = rooms[0], helix = rooms[HELIX_ROOM];
  const here = scrollNow();
  const entering = y === Math.round(helix.top) && here < helix.top;
  const returning = y === entrance.top && here >= entrance.top && here < helix.top + helix.h;
  if (entering || returning) {
    const from = here, start = performance.now();
    const duration = entering ? 1900 : 1350;
    let frameId;
    const jump = {cancel: () => cancelAnimationFrame(frameId)};
    activeJump = jump;
    const travel = now => {
      if (activeJump !== jump) return;
      const progress = clamp((now - start) / duration);
      const endOfPin = helix.top - stageH;
      let position = from + (y - from) * smooth(0, 1, progress);
      if (entering && from < endOfPin) {
        position = progress < .20
          ? from + (endOfPin - from) * smooth(0, .20, progress)
          : endOfPin + stageH * smooth(.20, 1, progress);
      }
      jumpTo(position);
      if (progress < 1) frameId = requestAnimationFrame(travel);
      else { activeJump = null; landAt(y); }
    };
    frameId = requestAnimationFrame(travel);
    return;
  }
  if (Math.abs(here - y) <= stageH * 1.5) {
    glideTo(y);
    queueFrame();
    return;
  }
  const jump = {};
  activeJump = jump;
  const arrive = () => { if (activeJump === jump) landAt(y); };
  try {
    if (document.startViewTransition && !phone) {
      // The browser composites both real views, including the WebGL canvas.
      const transition = document.startViewTransition(arrive);
      // A fade the browser gives up on (another jump, the window resized, the tab put away) still lands; it is not an error.
      transition.ready.catch(() => {});
      jump.cancel = () => transition.skipTransition();
      await transition.finished;
    } else {
      // the same length as the browser's own cross-fade (--d-base in tokens.css): two fifths to cover, three to reveal
      const fade = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--d-base')) || 450;
      const cover = curtain.animate([{ opacity: 0, visibility: 'visible' }, { opacity: 1, visibility: 'visible' }], { duration: fade * 0.4, easing: 'ease-in', fill: 'forwards' });
      jump.cancel = () => cover.cancel();
      await cover.finished;
      if (activeJump !== jump) return;
      arrive();
      const reveal = curtain.animate([{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], { duration: fade * 0.6, easing: 'ease-out' });
      cover.cancel();
      jump.cancel = () => reveal.cancel();
      await reveal.finished;
    }
  } catch (error) {
    if (activeJump === jump && error.name !== 'AbortError') arrive();
  } finally {
    if (activeJump === jump) activeJump = null;
  }
}
function toRoom(k, recordHistory = true, animate = true) {
  if (!rooms[k]) return;
  pendingStep = null; pendingRoom = k;
  const hash = '#' + sections[k].id;
  if (recordHistory && location.hash !== hash) history.pushState(null, '', hash);
  go(rooms[k].top, animate);
}
function toItem(k, i, animateRoom = true) {
  const dest = Math.round(itemY(k, i));
  pendingStep = { k, i };
  if (cur.k !== k) {
    pendingRoom = k;
    go(dest, animateRoom);
  } else {
    cancelJump();
    pendingRoom = null;
    jumpTo(dest);
    queueFrame();
  }
}
function stepItem(direction) {
  const n = COUNTS[ROOMS[cur.k]];
  if (!n) return;
  const at = pendingStep?.k === cur.k ? pendingStep.i : cur.idx;
  toItem(cur.k, cur.k === HELIX_ROOM ? (at + direction + n) % n : clamp(at + direction, 0, n - 1));
}
function followLocation(animate = true) {
  const [route, slug] = location.hash.split('/');
  const id = route === '#room-since' ? '#room-genres' : route;
  const k = sections.findIndex((el) => '#' + el.id === id);
  if (k === genreRoom && slug) {
    toItem(k, Math.max(0, studies.findIndex((study) => study.slug === slug)), animate);
  } else {
    toRoom(Math.max(0, k), false, animate);
  }
}
addEventListener('popstate', () => followLocation());
addEventListener('wheel', (e) => { readWheel(e); queueFrame(); }, { passive: true });
addEventListener('touchstart', () => { cancelJump(); pendingStep = null; pendingRoom = null; touching = true; queueFrame(); }, { passive: true });
for (const name of ['touchend', 'touchcancel']) addEventListener(name, (e) => { touching = e.touches.length > 0; if (rest.armed) rest.at = performance.now(); queueFrame(); }, { passive: true });
addEventListener('keydown', (e) => { if (/^(Arrow(Up|Down)|Page(Up|Down)| |Home|End)$/.test(e.key)) keyAt = performance.now(); });

/* ---------- build the wayfinding and the lists from the data ---------- */
const navButtons = ROOM_META.map((en, i) => {
  const b = h('button', { type: 'button', 'aria-label': `Room ${i}: ${en}`, onclick: () => toRoom(i) },
    h('i'), h('span', { class: 'obi__tip' }, `${pad(i)}  ${en}`));
  $('#rooms-nav').append(h('li', {}, b));
  return b;
});

const indexSheet = $('#gallery-index'), openIndex = $('#open-index');
const indexArt = [null, 'l5', 's0', 'l0', 'ms2', null, 's3', null, null];
const indexLinks = ROOM_META.map((title, i) => {
  const obj = OBJECT_BY_ID[indexArt[i]];
  const tile = obj ? h('img', { src: obj.url, alt: '', width: 34, height: 34, loading: 'lazy' }) : h('i', { class: 'index-record', 'aria-hidden': true });
  const a = h('a', { href: '#' + sections[i].id }, h('span', { class: 'index-number' }, pad(i)), tile, h('span', {}, title));
  $('#index-rooms').append(h('li', {}, a));
  return a;
});
openIndex.addEventListener('click', () => {
  const active = Math.max(0, cur.k);
  indexSheet.showModal(); openIndex.setAttribute('aria-expanded', 'true'); lenis?.stop();
  indexLinks[active].focus({ preventScroll: true });
});
$('#close-index').addEventListener('click', () => indexSheet.close());
indexSheet.addEventListener('close', () => { openIndex.setAttribute('aria-expanded', 'false'); lenis?.start(); });
indexSheet.addEventListener('click', (e) => {
  if (e.target === indexSheet) {
    const rect = indexSheet.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) indexSheet.close();
  }
});
$('#step-prev').addEventListener('click', () => stepItem(-1));
$('#step-next').addEventListener('click', () => stepItem(1));

function buildTicks(id, k, items, label, extra) {
  const host = $(id);
  return items.map((it, i) => {
    const b = h('button', { type: 'button', 'aria-label': label(it, i), onclick: () => toItem(k, i), style: extra ? extra(it, i) : null }, extra?.text ? extra.text(it) : h('i'));
    host.append(h('li', {}, b));
    return b;
  });
}
const ticks = {
  albums: buildTicks('#ticks-albums', ALBUM_ROOM, ALBUMS, (a) => `${a.rank}. ${a.title}`),
  songs: buildTicks('#ticks-songs', 2, SONGS, (s) => `${s.rank}. ${s.title}, ${s.plays} plays`, (s) => `--v:${((s.plays - 70) / (201 - 70)).toFixed(3)}`),
  months: MONTHS.map((m, i) => {
    const b = h('button', { type: 'button', 'aria-label': m.en, onclick: () => toItem(4, i) }, m.short);
    $('#ticks-months').append(h('li', { style: 'flex:1;display:flex' }, b));
    return b;
  }),
  milestones: buildTicks('#ticks-milestones', 5, MILESTONES, (m) => `${fmt(m.n)} ${KIND[m.kind].en}, ${m.date}`, (m, i) => `--at:${(m.day / 365 + (i % 2 ? 0.006 : -0.006) * (m.day < 30 ? 1 : 0)).toFixed(4)}`),
};

PLAYLISTS.forEach((p, i) => $('#list-playlists').append(h('li', { style: `--v:${(p.minutes / PLAYLISTS[0].minutes).toFixed(3)};--i:${i}` }, h('span', {}, pad(p.rank)), h('b', {}, p.name), h('small', {}, `${fmt(p.minutes)} min`))));
new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('is-in')), { threshold: 0.25 }).observe($('.ledger__grid'));

/* ---------- object labels ---------- */
function setFields(root, map) {
  for (const [k, v] of Object.entries(map)) {
    const n = root.querySelector(`[data-f="${k}"]`); if (!n) continue;
    const text = v ?? '';
    if (n.textContent === text) continue;
    n.textContent = text;
  }
}
const hm = (min) => `${Math.floor(min / 60)} h ${pad(Math.round(min % 60))} min`;
function pace(m, i) {
  // only the last one earns a footnote
  return i === MILESTONES.length - 1 ? `≈ ${hm(m.n / m.day)} a day` : '';
}

const monthSteps = $$('[data-month-step]');
for (const b of monthSteps) b.addEventListener('click', () => stepItem(Number(b.dataset.monthStep)));
const plaques = { helix: $('#plaque-helix'), songs: $('#plaque-songs'), albums: $('#plaque-albums'), months: $('#plaque-months'), milestones: $('#plaque-milestones') };
function showFocus(room, i) {
  ticks[room]?.forEach((b, j) => (j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  if (room === 'genres') { genreView.show(i); return; }
  const P = plaques[room]; if (!P) return;
  if (!reduced && room !== 'helix') P.animate([{ opacity: 0.58 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  if (room === 'songs') {
    const s = SONGS[i];
    setFields(P, { rank: pad(s.rank), title: s.title, sub: s.artist, stat: `${s.plays} plays` });
    bindPlay(P.querySelector('[data-act="preview"]'), s);
  } else if (room === 'helix') {
    const a = HELIX[i];
    const line = a.title;
    setFields(P, {position: pad(a.rank) + ' / ' + pad(HELIX.length), rank: 'No. ' + pad(a.rank),
      line, italic: '', edition: '', artist: a.description, stat: a.minutes + ' minutes listened'});
    const title = $('.album-title', P);
    title.style.setProperty('--line-ch', line.length);
    title.style.setProperty('--italic-ch', 1);
    title.setAttribute('aria-label', 'View details for ' + a.title);
  } else if (room === 'albums') {
    const a = ALBUMS[i];
    setFields(P, { rank: pad(a.rank), title: a.title, sub: a.artist });
  } else if (room === 'months') {
    const m = MONTHS[i], q = (k) => P.querySelector(`[data-f="${k}"]`);
    setFields(P, { month: m.en, song: m.song.title, songby: m.song.artist || '', artist: m.artist ? m.artist[0] : '', album: m.album ? m.album[0] : '' });
    q('artistrow').hidden = !m.artist; q('albumrow').hidden = !m.album;
    if (m.artist) q('artistimg').src = thumb(m.artist[1]);
    if (m.album) q('albumimg').src = thumb(m.album[2]);
    bindPlay(P.querySelector('[data-act="preview"]'), m.song);
    monthSteps.forEach((b) => (b.disabled = i + Number(b.dataset.monthStep) < 0 || i + Number(b.dataset.monthStep) >= MONTHS.length));
  } else if (room === 'milestones') {
    const m = MILESTONES[i];
    setFields(P, { n: fmt(m.n), kind: KIND[m.kind].en, date: `Reached ${m.date}`, pace: pace(m, i) });
  }
}

/* ---------- thirty seconds of the real thing ---------- */
const audio = new Audio(); audio.preload = 'none'; audio.crossOrigin = 'anonymous';
// the previews are served with open CORS, so the page can listen to what it plays
// player → trim (this song's own level) → analyser → gain (the fades) → limiter → speakers
let actx = null, analyser = null, gain = null, trim = null, freq = null;
// Every clip is brought to one loudness, or a quiet recording after a loud master sends the visitor to the volume
// knob. `lufs` in catalog.json is measured by tools/loudness.py; the limiter catches the few peaks a lift pushes over.
const LEVEL = -16;
const trimFor = (song) => Math.min(16, Math.max(0.05, 10 ** ((LEVEL - (song?.lufs ?? -14)) / 20)));
function listen() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!actx) { actx = new AC(); analyser = actx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8; trim = actx.createGain(); actx.createMediaElementSource(audio).connect(trim); trim.connect(analyser); gain = actx.createGain(); gain.gain.value = 0; analyser.connect(gain); const limit = actx.createDynamicsCompressor(); limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.1; gain.connect(limit); limit.connect(actx.destination); freq = new Uint8Array(analyser.frequencyBinCount); }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
  } catch { analyser = null; }
}
const nowEl = $('#now'), nowTitle = $('#now-title'), nowTime = $('#now-time'), nowBars = $$('.now__bars i');
let shownLevel = -1;
function hear(dt) {
  const spec = gallery?.spec; if (!spec) return;
  const on = analyser && !audio.paused; let low = 0;
  if (on) analyser.getByteFrequencyData(freq);
  for (let i = 0; i < 16; i++) {
    // sixteen bands, spaced wider toward the treble
    const a = Math.floor(1 + (i / 16) ** 1.7 * 80), b = Math.floor(2 + ((i + 1) / 16) ** 1.7 * 80); let v = 0;
    if (on) { for (let j = a; j < b; j++) v += freq[j]; v = v / ((b - a) * 255); }
    spec[i] += (v - spec[i]) * (v > spec[i] ? 0.6 : Math.min(1, dt * 7));
    if (i < 5) low += spec[i];
  }
  gallery.level = low / 5;
  // Written on the body, this restyles the whole page, so only when it has really moved.
  const lv = Math.round(gallery.level * 40) / 40;
  if (lv !== shownLevel) { shownLevel = lv; body.style.setProperty('--lv', lv); }
  if (!nowEl.hidden) nowBars.forEach((el, i) => el.style.setProperty('--b', spec[1 + i * 3].toFixed(2)));
}
let nowPlaying = null, guideOn = false, guideTimer = 0, clipDone = false, previewFailed = false, playAttempt = 0;
let held = false, tailing = false, swapping = false, loaded = null, queueAt = -1, messageTimer = 0;
const playButtons = new Set();
const message = $('#audio-message');
function bindPlay(btn, song) {
  if (!btn) return;
  btn._song = song; playButtons.add(btn);
  btn.disabled = !song?.preview; btn.hidden = !song?.preview && btn.classList.contains('btn--small');
  syncAudio();
}
function syncAudio() {
  // while one song hands over to the next the music counts as on, or the pill blinks out between them
  const on = swapping || (!audio.paused && !audio.ended && !clipDone && !previewFailed && !audio.error);
  const paused = nowPlaying && !on && !clipDone && !audio.ended && !previewFailed && !audio.error;
  if (gallery) gallery.isPlaying = on;
  nowEl.hidden = !nowPlaying || (!on && !paused);
  if (nowPlaying) {
    nowTitle.textContent = nowPlaying.title;
    nowEl.setAttribute('aria-label', (on ? 'Pause ' : 'Resume ') + nowPlaying.title);
    nowEl.classList.toggle('is-paused', !on);
  }
  for (const btn of playButtons) {
    const same = !!nowPlaying && btn._song?.preview === nowPlaying.preview;
    btn.classList.toggle('is-playing', same && on);
    btn.setAttribute('aria-pressed', String(same && on));
    const label = btn.disabled ? 'Preview unavailable' : same && on ? 'Pause' : same && paused ? 'Resume' : 'Play 30 seconds';
    btn.setAttribute('aria-label', label + (btn._song ? ' · ' + btn._song.title : ''));
    const text = btn.querySelector('[data-f="playlabel"]'); if (text) text.textContent = label;
  }
}
// Every change of loudness is a ramp: a cut in the middle of a song is heard as a click.
const LOUD = 1;
function fade(to, secs) {
  if (!gain) return;
  const g = gain.gain, t = actx.currentTime;
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
  if (secs > 0) g.linearRampToValueAtTime(to, t + secs); else g.setValueAtTime(to, t);
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const sounding = () => !audio.paused && !audio.ended && !clipDone;
// fade down, then pause
function hush(secs = 0.12) {
  const attempt = ++playAttempt; swapping = false;
  if (audio.paused) return;
  if (!gain) { audio.pause(); return; }
  fade(0, secs);
  setTimeout(() => { if (attempt === playAttempt) audio.pause(); }, secs * 1000 + 30);
}
// A preview never just stops, which the owner asked for. At its end it goes round again; only where the audio
// guide is on and the exhibit has no song of its own does it hand on to the next song in Top Songs.
// Apple's clip is thirty seconds cut from the middle of the song, so "again" can only mean the start of the clip.
let roundAt = 0;
function finishClip() {
  if (swapping || audio.paused && !audio.ended) return;
  if (performance.now() - roundAt < 1500) return;      // the last 'timeupdate' and 'ended' both arrive here
  roundAt = performance.now();
  if (guideOn && !guideSong()?.preview) { const next = nextInRotation(); if (next && next.preview !== nowPlaying?.preview) { play(next, false); return; } }
  tailing = false; nowTime.textContent = '0:00';
  audio.currentTime = 0;
  if (audio.paused) audio.play().catch(() => {});
  fade(LOUD, 0.6);
}
async function play(song, toggle = true) {
  if (!song?.preview) return;
  if (toggle) clearTimeout(guideTimer);
  const same = nowPlaying?.preview === song.preview;
  if (same && sounding()) { if (toggle) { held = true; hush(); } else if (!tailing && !swapping) fade(LOUD, 0.3); return; }
  const attempt = ++playAttempt;
  listen(); showMessage('');
  held = false;
  if (!same && sounding() && gain) {
    // the song before steps out first; the page already shows the new one
    swapping = true; nowPlaying = song; nowTime.textContent = '0:00'; syncAudio();
    fade(0, 0.22); await wait(240);
    if (attempt !== playAttempt) return;
  }
  swapping = false;
  // `loaded` is what the player holds, which is not what the page shows while one song hands over to the next
  const fresh = loaded !== song.preview || !!audio.error;
  if (fresh) { audio.src = loaded = song.preview; if (trim) trim.gain.value = trimFor(song); } // set while the fade is at silence
  else if (clipDone || audio.ended) audio.currentTime = 0;
  if (fresh || clipDone || audio.ended || previewFailed) nowTime.textContent = '0:00';
  nowPlaying = song;
  clipDone = false; previewFailed = false; tailing = false;
  // a new song rises once its sound really starts, in the 'playing' listener
  if (fresh || audio.paused) fade(0, 0); else fade(LOUD, 0.3);
  try { await audio.play(); }
  catch (error) {
    if (attempt !== playAttempt || error.name === 'AbortError') return;
    // The browser wants a tap first: leave the song waiting in the pill, where one tap starts it.
    if (error.name !== 'NotAllowedError') previewError();
  }
  syncAudio();
}
audio.addEventListener('playing', () => { if (!tailing && !swapping) fade(LOUD, 0.3); });
audio.addEventListener('timeupdate', () => {
  if (swapping) return;
  nowTime.textContent = '0:' + pad(Math.min(30, Math.floor(audio.currentTime)));
  if (audio.paused) return;
  // The clip dips to silence just before its end and goes round from there, so the player never reaches
  // the end of the file, pauses itself and flashes the pill.
  const end = Math.min(30, audio.duration || 30);
  if (audio.currentTime >= end - 0.35) finishClip();
  else if (audio.currentTime >= end - 1.8 && !tailing) { tailing = true; fade(0, 1.4); }
});
audio.addEventListener('ended', finishClip);
function showMessage(text) {
  clearTimeout(messageTimer);
  message.textContent = text; message.hidden = !text;
  if (text) messageTimer = setTimeout(() => (message.hidden = true), 7000);
}
function previewError() {
  previewFailed = true; swapping = false;
  showMessage('This preview won’t play just now. Try again, or hear it in Apple Music.');
  syncAudio();
}
audio.addEventListener('error', () => { if (audio.error && nowPlaying) previewError(); });
['play', 'pause'].forEach((event) => audio.addEventListener(event, syncAudio));
nowEl.addEventListener('click', () => play(nowPlaying));
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act="preview"]'); if (b && b._song) play(b._song); });

/* ---------- a phone held upright is asked to turn sideways ---------- */
// The rooms are composed for a wide screen. A phone held upright gets a note asking it to turn; turning it sideways
// closes the note by itself, and "Continue upright" puts it away for the rest of the visit.
const turnHint = $('#turn-hint'), upright = matchMedia('(orientation: portrait) and (max-width: 600px) and (pointer: coarse)');
let keptUpright = false;
try { keptUpright = sessionStorage.getItem('turn-hint') === 'kept'; } catch {}
function askToTurn() {
  const ask = upright.matches && !keptUpright && body.classList.contains('is-ready') && !detailPlate;
  if (ask && !turnHint.open) { if (indexSheet.open) indexSheet.close(); turnHint.showModal(); lenis?.stop(); }
  else if (!ask && turnHint.open) turnHint.close();
}
turnHint.addEventListener('close', () => {
  lenis?.start(); openSoundAsk();
  if (upright.matches) { keptUpright = true; try { sessionStorage.setItem('turn-hint', 'kept'); } catch {} }      // put away by hand, not by turning
});
$('#turn-hint-stay').addEventListener('click', () => turnHint.close());
upright.addEventListener('change', askToTurn);

/* ---------- audio guide: the song of whatever is in front of the visitor ---------- */
const guideBtn = $('#guide');
// The guide starts switched off, which the owner asked for. On the entrance a note under the switch points up at it
// ("Click for sound") until the visitor switches it on or plays a song; clicking the note switches the guide on too.
const soundHint = $('#sound-hint');
if (matchMedia('(pointer: coarse)').matches) $('#sound-hint-text').textContent = 'Tap for sound';
const quietHint = () => { soundHint.classList.add('is-gone'); endSoundAsk(); };
soundHint.addEventListener('click', () => { if (!guideOn) guideBtn.click(); quietHint(); });
audio.addEventListener('playing', quietHint);
/* When the doors open on the entrance, the page dims for a moment round the guide switch and its note, so the
   question is plain to see. The switch or the note turns the sound on; a click anywhere else, a scroll or a key puts
   the dimming away and leaves the exhibition silent (the note stays under the switch until the visitor leaves the
   entrance). It never comes back in the same visit. */
const soundGate = $('#sound-gate');
if (matchMedia('(pointer: coarse)').matches) $('#sound-gate-note').textContent = 'Or tap anywhere to wander in silence';
let soundAsk = 'not yet';      // 'not yet' → 'asking' → 'done'
function placeSoundAsk() {
  const g = guideBtn.getBoundingClientRect(), n = soundHint.getBoundingClientRect();
  soundGate.style.setProperty('--gx', ((g.left + g.right + n.left + n.right) / 4).toFixed(0) + 'px');
  soundGate.style.setProperty('--gy', ((g.top + n.bottom) / 2).toFixed(0) + 'px');
  soundGate.style.setProperty('--nr', (innerWidth - n.right).toFixed(0) + 'px');
  soundGate.style.setProperty('--nt', (n.bottom + 14).toFixed(0) + 'px');
}
function askForSound() {
  if (soundAsk !== 'not yet' || guideOn || soundHint.classList.contains('is-gone') || turnHint.open || detailPlate) return;
  const st = stateAt(scrollNow());
  if (st.k !== 0 || st.b > 0.2) { soundAsk = 'done'; return; }
  soundAsk = 'asking';
  soundGate.hidden = false; placeSoundAsk();
  void soundGate.offsetWidth;      // laid out once while still clear, so the dimming fades in (no waiting on a frame, which a page in the background never gets)
  body.classList.add('is-asking-sound');
}
function endSoundAsk() {
  if (soundAsk === 'not yet') { soundAsk = 'done'; return; }      // the visitor was already on the move: don't interrupt them
  if (soundAsk !== 'asking') return;
  soundAsk = 'done';
  body.classList.remove('is-asking-sound');
  setTimeout(() => { soundGate.hidden = true; }, 500);
}
// the click that puts the dimming away does nothing else
soundGate.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); endSoundAsk(); });
soundGate.addEventListener('click', (e) => e.stopPropagation());
addEventListener('pointerdown', (e) => { if (soundAsk === 'not yet' && entered && !turnHint.contains(e.target)) soundAsk = 'done'; });
addEventListener('wheel', endSoundAsk, { passive: true });
addEventListener('touchmove', endSoundAsk, { passive: true });
addEventListener('keydown', (e) => { if (!['Tab', 'Shift', 'Enter', ' '].includes(e.key)) endSoundAsk(); });
addEventListener('resize', () => { if (soundAsk === 'asking') placeSoundAsk(); });
function openSoundAsk() { if (entered) setTimeout(askForSound, 650); }      // a moment for the entrance to come alive first
guideBtn.addEventListener('click', () => {
  guideOn = !guideOn; quietHint(); guideBtn.setAttribute('aria-pressed', String(guideOn)); $('#guide-state').textContent = guideOn ? 'on' : 'off';
  clearTimeout(guideTimer);
  if (guideOn) { listen(); held = false; cue(true); } else hush(0.3);
});
// An artist and a Long Player each play their best-known song (`guideTrack` in data.js).
const helixSongs = HELIX.map((a, i) => guideTrack('h' + (i + 1)));
const albumSongs = ALBUMS.map((a, i) => guideTrack('l' + (i + 1)));
function guideSong() {
  const room = ROOMS[cur.k], i = cur.idx;
  if (room === 'songs') return SONGS[i]; if (room === 'months') return MONTHS[i]?.song;
  if (room === 'genres') return studies[i]?.songs.find((song) => song.preview);
  if (room === 'helix') return helixSongs[i]; if (room === 'albums') return albumSongs[i];
  return null;
}
// Where the exhibit has no song of its own the music carries on, and after it Top Songs plays in order.
function nextInRotation() {
  const at = SONGS.findIndex((song) => song.preview === nowPlaying?.preview);
  if (at >= 0) queueAt = at;
  for (let n = 0; n < SONGS.length; n++) { queueAt = (queueAt + 1) % SONGS.length; if (SONGS[queueAt].preview) return SONGS[queueAt]; }
  return null;
}
let entered = false;   // no music behind the loading screen
function cue(moved) {
  if (!entered || !guideOn || document.hidden) return;
  const own = guideSong();
  if (own?.preview) { if (moved) play(own, false); return; }
  if (sounding()) { fade(LOUD, 0.3); return; }
  if (!held) play(nextInRotation(), false);
}
function guide() {
  clearTimeout(guideTimer); if (!guideOn) return;
  // while the visitor walks on, the song they are leaving steps back
  const own = guideSong();
  if (sounding() && !tailing) fade(own?.preview && own.preview !== nowPlaying?.preview ? 0.22 : LOUD, 0.3);
  guideTimer = setTimeout(() => cue(true), 360);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && guideOn && !sounding()) cue(false); });
// A browser plays no sound until the visitor has clicked, tapped or pressed a key (scrolling does not count). The guide
// is switched on by a click, so it can start at once; this is the net under it, for a browser that still refuses the first song.
const WAKE = ['pointerdown', 'pointerup', 'keydown'];
function startGuide() {
  if (!entered || !guideOn || held || sounding()) return;
  listen();
  const own = guideSong();
  play(own?.preview ? own : nowPlaying || nextInRotation(), false);
}
function wake(e) {
  if (e.target.closest?.('#guide, #now, [data-act="preview"], .genre-listen')) return;   // these start or stop the music themselves
  startGuide();
}
WAKE.forEach((type) => addEventListener(type, wake, true));
audio.addEventListener('playing', () => WAKE.forEach((type) => removeEventListener(type, wake, true)), { once: true });

/* ---------- look closer ---------- */
const detail = $('#detail');
let detailPlate = null, lastFocus = null;
const row = (dt, dd, num) => h('div', {}, h('dt', {}, dt), h('dd', { class: num ? 'num' : null }, dd));
const listEn = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
function describe(pl) {
  const out = { title: pl.title, by: '', facts: [], actions: [] };
  const open = (url) => h('a', { class: 'link', href: url, target: '_blank', rel: 'noopener' }, 'Open in Apple Music');
  const playBtn = (song) => { const b = h('button', { class: 'btn btn--play', type: 'button', 'data-act': 'preview' }, h('span', { 'data-f': 'playlabel' }, 'Play 30 seconds')); bindPlay(b, song); return b; };
  if (pl.kind === 'helixArtist') {
    const artist = HELIX[pl.idx];
    out.by = artist.description;
    out.facts.push(row('Annual rank', String(artist.rank)), row('Listening time', fmt(artist.minutes) + ' minutes'));
    out.actions.push(open(amUrl(artist.title)));
  } else if (pl.kind === 'artist' || pl.kind === 'martist') {
    const name = pl.title, a = ARTISTS.find((x) => x.name === name);
    const months = MONTHS.filter((m) => m.artist?.[0] === name).map((m) => m.en);
    const songs = SONGS.filter((s) => s.artist.toLowerCase().includes(name.toLowerCase().replace(/^the /, '')));
    out.by = a ? `Resident no. ${a.rank} of ${ARTISTS.length}` : 'Artist of the month';
    if (a) out.facts.push(row('Time', `${fmt(a.minutes)} minutes · ${hours(a.minutes)}`, true));
    if (months.length) out.facts.push(row('Top artist of', listEn(months)));
    if (songs.length) out.facts.push(row('Among my top songs', listEn(songs.map((s) => `${s.title} (no. ${s.rank})`))));
    out.actions.push(open(amUrl(name)));
  } else if (pl.kind === 'song' || pl.kind === 'msong') {
    const s = pl.kind === 'song' ? SONGS[pl.idx] : MONTHS[pl.idx].song, ranked = SONGS.find((x) => x.title === s.title);
    const months = MONTHS.filter((m) => m.song.title === s.title).map((m) => m.en);
    out.title = s.title; out.by = s.artist || '';
    if (ranked) out.facts.push(row('Top songs', `No. ${ranked.rank} of ${SONGS.length} · ${ranked.plays} plays`, true));
    if (months.length) out.facts.push(row('Top song of', listEn(months)));
    if (s.album) out.facts.push(row('Found on', [s.album.replace(/ - (Single|EP)$/, ''), s.year].filter(Boolean).join(', ')));
    if (s.ms) out.facts.push(row('Length', dur(s.ms), true));
    if (s.preview) out.actions.push(playBtn(s));
    out.actions.push(open(s.url || amUrl(`${s.title} ${s.artist || ''}`)));
  } else {
    const a = pl.kind === 'album' ? ALBUMS[pl.idx] : null, m = pl.kind === 'malbum' ? MONTHS[pl.idx] : null;
    const title = a ? a.title : m.album[0], by = a ? a.artist : m.album[1];
    const ranked = a || ALBUMS.find((x) => x.img && m && x.title.startsWith(m.album[0].slice(0, 12)));
    const months = MONTHS.filter((x) => x.album && (x.album[0] === title || (ranked && x.album[0].slice(0, 12) === ranked.title.slice(0, 12)))).map((x) => x.en);
    out.title = title; out.by = by;
    if (ranked) out.facts.push(row('On the wall', `No. ${ranked.rank} of ${ALBUMS.length} · ${ranked.minutes} minutes`, true));
    if (months.length) out.facts.push(row('Top album of', listEn(months)));
    out.actions.push(open(amUrl(`${title} ${by}`)));
  }
  return out;
}
function showDetailImage(pl) {
  const preview = $('#detail-image');
  preview.src = pl.url;
  preview.alt = pl.title;
  preview.hidden = false;
}
function openDetail(pl) {
  if (detailPlate === pl) return;
  detailPlate = pl; gallery?.select(pl); gallery?.setHover(null);
  if (still) showDetailImage(pl);
  const d = describe(pl);
  $('#detail-title').textContent = d.title; $('#detail-by').textContent = d.by;
  $('#detail-facts').replaceChildren(...d.facts); $('#detail-actions').replaceChildren(...d.actions);
  lastFocus = document.activeElement === document.body ? $('#open-index') : document.activeElement;
  detailBackground(true);
  detail.inert = false; detail.hidden = false; document.documentElement.style.overflow = 'hidden'; body.classList.add('is-detail'); lenis?.stop();
  requestAnimationFrame(() => { detail.classList.add('is-open'); $('.detail__close').focus({ preventScroll: true }); });
  setCursor('');
}
function closeDetail() {
  if (!detailPlate) return;
  detailPlate = null; gallery?.select(null); detailBackground(false); detail.inert = true; detail.classList.remove('is-open'); document.documentElement.style.overflow = ''; body.classList.remove('is-detail'); lenis?.start();
  for (const b of [...playButtons]) if (!b.isConnected) playButtons.delete(b);
  setTimeout(() => { if (!detailPlate) detail.hidden = true; }, 420);
  lastFocus?.focus?.({ preventScroll: true });
}
// everything that lies behind the detail panel, and behind the loading screen
const backdrop = [$('#main'), $('.obi'), $('.location'), $('#steps'), $('.controls'), $('.colophon'), $('#still-gallery')];
function detailBackground(inert) {
  for (const el of backdrop) el.inert = inert;
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-act="detail"]')) return;
  const id = PREFIX[ROOMS[cur.k]] + cur.idx, pl = gallery?.byId[id] || OBJECT_BY_ID[id];
  if (pl) openDetail(pl);
});
detail.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDetail(); });

/* ---------- pointer ---------- */
const cursor = $('#cursor'), cursorText = $('span', cursor);
let cursorLabel = '';
function setCursor(label) { if (label === cursorLabel) return; cursorLabel = label; if (label) cursorText.textContent = label; cursor.classList.toggle('is-on', !!label); }
let down = null, dragging = false, over = false, moved = false, movedAt = 0, px = 0, py = 0, hinted = { 0: false, 6: false, 8: false };
const freeRoom = () => cur.k === 0 || cur.k === 6 || cur.k === 8;
canvas.addEventListener('pointerdown', (e) => {
  if (!gallery || e.button || detailPlate || !e.isPrimary) return;
  down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, touch: e.pointerType === 'touch', from: scrollNow() }; dragging = false;
});
addEventListener('pointermove', (e) => {
  if (!e.isPrimary || (down && e.pointerId !== down.id)) return;
  px = e.clientX; py = e.clientY; moved = true; movedAt = performance.now(); over = e.target === canvas;
  cursor.style.setProperty('--x', px + 'px'); cursor.style.setProperty('--y', py + 'px');
  gallery?.setPointer(px, py);
  if (!down || !gallery) return;
  const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY;
  if (down.touch && !dragging && Math.abs(e.clientY - down.y) > Math.abs(e.clientX - down.x) && Math.abs(e.clientY - down.y) > 7) { down = null; return; }
  if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { dragging = true; body.classList.add('is-grabbing'); gallery.setHover(null); setCursor(''); }
  if (!dragging) return;
  if (freeRoom()) { gallery.drag(dx, down.touch ? 0 : dy); hinted[cur.k] = true; }
  else if (COUNTS[ROOMS[cur.k]]) { cancelJump(); jumpTo(scrollNow() - dx * 1.8); }
});
const release = (e) => {
  if (!down || e.pointerId !== down.id) return;
  const wasDrag = dragging, from = down.from; down = null; dragging = false; body.classList.remove('is-grabbing');
  if (wasDrag && lenis && scrollNow() !== from) rearm(from);      // a row dragged part of the way finishes its step
  if (e.type === 'pointerup' && !wasDrag && e.target === canvas && !detailPlate) { const pl = gallery?.pick(e.clientX, e.clientY); if (pl) openDetail(pl); }
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => { over = false; gallery?.setHover(null); setCursor(''); body.classList.remove('is-point'); });

addEventListener('keydown', (e) => {
  if (indexSheet.open) return;
  if (detailPlate) {
    if (e.key === 'Escape') closeDetail();
    if (e.key === 'Tab') { const f = $$('button:not([tabindex="-1"]), a[href]', detail).filter((n) => !n.disabled && !n.hidden); if (!f.length) return; const a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); } }
    return;
  }
});
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#room-"]'); if (!a) return;
  const i = sections.findIndex((s) => '#' + s.id === a.getAttribute('href')); if (i < 0) return;
  e.preventDefault(); if (indexSheet.open) indexSheet.close(); toRoom(i);
});

/* ---------- the colour of the room follows the object in front of you ---------- */
const tone = [187, 167, 251], toneT = [...tone];
let toneInk = '', toneText = '', toneAt = 0;
function aimTone(st) {
  let c = null;
  const hov = gallery.hover, room = ROOMS[st.k], i = cur.idx, by = gallery.byId;
  if (detailPlate) c = detailPlate.tone; else if (hov) c = hov.tone;
  else if (room === 'songs') c = by['s' + i]?.tone;
  else if (room === 'albums') c = by['l' + i]?.tone;
  else if (room === 'helix') {
    // The room takes the colour of the album in front; the record stays the one from the entrance.
    gallery.rec.label.copy(gallery.defaultTone);
    const album = tune.helix.matchAlbum && !hov && !detailPlate ? by['h' + i]?.tone : null;
    if (!album) { if (!c) { toneT[0] = 213; toneT[1] = 157; toneT[2] = 137; return; } }
    else { const [r, g, b] = gallery.rgb(album); toneT[0] = r * 0.84 + 36; toneT[1] = g * 0.84 + 34; toneT[2] = b * 0.84 + 38; return; }
  }
  else if (room === 'months') c = by['ms' + i]?.tone;
  else if (room === 'genres') { [toneT[0], toneT[1], toneT[2]] = studies[i].ink; return; }
  else if (room === 'milestones') { const m = MILESTONES[i]; const t = m.n >= 100000 ? DISC_TONE.top : DISC_TONE[m.kind]; toneT[0] = t[0]; toneT[1] = t[1]; toneT[2] = t[2]; return; }
  else c = gallery.defaultTone;
  if (!c) return;
  const [r, g, b] = gallery.rgb(c); const lift = c === gallery.defaultTone ? 0 : 0.20;
  toneT[0] = r * (1 - lift) + 240 * lift; toneT[1] = g * (1 - lift) + 232 * lift; toneT[2] = b * (1 - lift) + 244 * lift;
  if (!hov && !detailPlate && room !== 'helix') gallery.rec.label.copy(c);
}
function paintTone(dt) {
  const k = reduced ? 1 : 1 - Math.exp(-dt * 4.5); let ch = false;
  for (let i = 0; i < 3; i++) { const d = toneT[i] - tone[i]; if (Math.abs(d) > 0.4) { tone[i] += d * k; ch = true; } }
  // The room colour is used all over the page, so changing it restyles everything.
  // Twenty steps a second is plenty for a slow colour drift and leaves the frames free.
  const now = performance.now(), text = `${tone[0] | 0} ${tone[1] | 0} ${tone[2] | 0}`;
  if (text === toneText || (toneInk && ch && now - toneAt < 50)) return;
  toneText = text; toneAt = now;
  body.style.setProperty('--tone', text);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(tone[0]) + 0.7152 * lin(tone[1]) + 0.0722 * lin(tone[2]);
  const ink = L > 0.19 ? '#0b0a09' : '#f0ece3';
  if (ink !== toneInk) { toneInk = ink; body.style.setProperty('--tone-ink', ink); }
}

/* ---------- per-frame sync between the scroll, the scene and the page ---------- */
const cur = { k: 0, idx: -1, key: '' };
const marquee = $('.marquee'), ruler = $('#ruler'), roomNo = $('#room-no');
const ground = $('.ground');
let lastRoom = -1, lastLight = -1, lastOpeningUI = 1;
let genrePosition = 0, lastHelix = -1, lastMarquee = '';
function displayIndex(k, u) {
  const n = COUNTS[ROOMS[k]];
  if (!n) return -1;
  if (k === genreRoom) return genreView.indexAt(u * Math.max(1, rooms[k].h - stageH), rooms[k], stageH);
  const slot = Math.round(u * (n - 1));
  return k === HELIX_ROOM ? albumAt(slot) : slot;
}
/* Month by Month as a turntable: the song's name lies on the record and the months sit round the platter.
   Both are ordinary page text. Each frame they are placed from where the scene says the deck is,
   so they stay on it while the view drifts with the pointer or the room arrives. */
const monthsRoom = ROOMS.indexOf('months'), deckText = $('.almanac__main'), deckLabels = $$('#ticks-months li');
const deckMap = new Float64Array(9), DECK_W = 720, DECK_H = 276;
let deckStyle = '', deckKey = '', deckLaid = false, deckStamp = -1, deckScale = [];
function layDeck(k, b, drift) {
  const style = gallery?.monthStyle || '';
  if (style !== deckStyle) { deckStyle = style; document.documentElement.dataset.months = style; }
  // only a wide screen has room for words on the record; a phone keeps them underneath
  const laid = style === 'turntable' && !gallery.tall;
  if (laid !== deckLaid) {
    deckLaid = laid; deckKey = '';
    if (!laid) { deckText.style.transform = ''; deckText.removeAttribute('data-laid'); deckLabels.forEach((li) => (li.style.transform = '')); }
  }
  const here = k === monthsRoom, next = k + 1 === monthsRoom && b > 0;
  if (!laid || (!here && !next)) return;
  // A size set with the Move tool is applied by the browser before the placement below, about the stage's corner.
  // Reading it here lets each piece be placed so that it grows about its own middle instead.
  if (deckStamp !== layoutState.stamp) { deckStamp = layoutState.stamp; deckKey = ''; deckScale = [deckText, ...deckLabels].map((el) => parseFloat(getComputedStyle(el).scale) || 1); }
  const m = gallery.deckMap(deckMap), T = gallery.deckPlan.text, top = here ? -b * drift : (1 - b) * drift;
  const key = Array.from(m, (n) => n.toPrecision(6)).join() + top.toFixed(1);
  if (key === deckKey) return;
  deckKey = key;
  // the block's own pixels → a patch of the record → the screen, as one matrix
  const kx = (T.x1 - T.x0) / DECK_W, ky = (T.y0 - T.y1) / DECK_H, w = m[6] * T.x0 + m[7] * T.y1 + m[8];
  const col = (r) => [m[r] * kx / w, m[r + 1] * ky / w, (m[r] * T.x0 + m[r + 1] * T.y1 + m[r + 2]) / w];
  const X = col(0), Y = col(3), W = col(6);
  for (let i = 0; i < 3; i++) Y[i] -= top * W[i];
  const s0 = deckScale[0], mx = (T.x0 + T.x1) / 2, my = (T.y0 + T.y1) / 2, md = m[6] * mx + m[7] * my + m[8];
  const hold = s0 === 1 ? '' : `translate(${(((m[0] * mx + m[1] * my + m[2]) / md) * (1 / s0 - 1)).toFixed(2)}px,${((((m[3] * mx + m[4] * my + m[5]) / md) - top) * (1 / s0 - 1)).toFixed(2)}px) `;
  deckText.style.transform = `${hold}matrix3d(${X[0]},${Y[0]},0,${W[0]},${X[1]},${Y[1]},0,${W[1]},0,0,1,0,${X[2]},${Y[2]},0,1)`;
  deckText.setAttribute('data-laid', '');
  deckLabels.forEach((li, i) => {
    const [x, y] = gallery.deckPlan.dialPoint(i, 1.27), d = m[6] * x + m[7] * y + m[8], s = deckScale[i + 1];
    li.style.transform = `translate(${((m[0] * x + m[1] * y + m[2]) / d / s).toFixed(1)}px,${(((m[3] * x + m[4] * y + m[5]) / d - top) / s).toFixed(1)}px)`;
  });
}

function sync(st, dt) {
  presentedY = scrollNow();
  const { k, u, b } = st;
  const blend = smooth(.04, .96, b);
  const shown = b > .5 ? Math.min(k + 1, rooms.length - 1) : k;
  const drift = reduced ? 0 : clamp(stageH * .06, 20, 54);
  const idxHere = displayIndex(k, u);
  const opening = k === 0 && b > 0;
  // Let the covers and shrinking wordmark occupy the middle of the handoff on their own.
  const entranceInk = 1 - smooth(.02, .43, b);
  const albumInk = smooth(.58, .96, b);
  const openingUI = opening ? Math.max(entranceInk, albumInk) : 1;
  if (openingUI !== lastOpeningUI) {
    body.style.setProperty('--opening-ui', openingUI.toFixed(4));
    lastOpeningUI = openingUI;
  }
  rooms.forEach((r, i) => {
    const here = i === k, next = i === k + 1;
    const weight = here ? 1 - blend : next ? blend : 0;
    const ink = opening && (here || next) ? (here ? entranceInk : albumInk) : weight;
    const pinned = here && b === 0 && presentedY <= r.top + r.h - stageH + .5;
    if (pinned !== r._pinned) {
      r._pinned = pinned;
      r.el.toggleAttribute('data-pinned', pinned);
    }
    // Every stage is fixed to the window and placed from here. (They used to scroll with the page and be pushed
    // back each frame; the browser rounds its own scroll position, so the two never quite agreed and the text shook.)
    // While one room hands over to the next, their labels drift a short distance apart.
    const past = here && i === rooms.length - 1 ? Math.max(0, presentedY - (r.top + r.h - stageH)) : 0;      // the last room leaves with the page, under the footer
    const offset = here ? -b * drift - past : next ? (1 - b) * drift : 0;
    if (i === genreRoom && r._held !== (here || next)) { r._held = here || next; r.el.toggleAttribute('data-held', r._held); }
    if (r._o !== ink || r._y !== offset) {
      r._o = ink; r._y = offset;
      const layer = r.stage || r.el;
      layer.style.setProperty('--o', ink.toFixed(4));
      if (r.stage || i === genreRoom) layer.style.setProperty('--y', offset.toFixed(2) + 'px');
      if (r.stage) r.stage.toggleAttribute('data-off', ink === 0);
    }
    if (r.el.inert !== (i !== shown)) r.el.inert = i !== shown;
    if (weight > 0 && COUNTS[ROOMS[i]]) {
      const index = here ? idxHere : displayIndex(i, 0);
      if (r._index !== index) {
        r._index = index;
        showFocus(ROOMS[i], index);
      }
    }
  });
  layDeck(k, b, drift);
  const light = k === 5 ? 1 - blend : k + 1 === 5 ? blend : 0;
  if (light !== lastLight) { ground.style.setProperty('--archive-light', light.toFixed(4)); lastLight = light; }
  if (shown !== lastRoom) {
    gallery?.setHover(null); setCursor('');
    lastRoom = shown; body.dataset.room = ROOMS[shown]; roomNo.textContent = pad(shown);
    if (shown !== 0) endSoundAsk();      // the sound prompt belongs to the Prologue: anywhere else it is put away (or never shown)
    navButtons.forEach((nb, i) => (i === shown ? nb.setAttribute('aria-current', 'true') : nb.removeAttribute('aria-current')));
    body.classList.toggle('is-grab', shown === 0 || shown === 6 || shown === 8);
  }
  // Genre Studies: the stack of sleeves follows the scroll, resting a moment on each one.
  {
    const last = studies.length - 1, raw = u * last, whole = Math.floor(raw);
    const target = k === genreRoom ? whole + smooth(0.22, 0.78, raw - whole) : k > genreRoom ? last : 0;
    genrePosition += (target - genrePosition) * (reduced || dt === 0 || k !== genreRoom ? 1 : 1 - Math.exp(-dt * 9));
    genreView.scrub(genrePosition);
  }
  const helixWeight = k === 0 ? blend : k === HELIX_ROOM ? 1 - blend : 0;
  if (helixWeight !== lastHelix) { lastHelix = helixWeight; ground.style.setProperty('--helix-light', helixWeight.toFixed(4)); }
  {
    const fold = k === 0 ? smooth(.035, .94, b) : 1;
    const mo = (k === 0 ? 1 : k === HELIX_ROOM ? 1 - blend : 0).toFixed(3), my = (k === 0 ? -u * 70 * (1 - fold) : 0).toFixed(1) + 'px';
    const ms = ((1 - fold) * (1 + u * .05) + fold * logoScale).toFixed(4), key = mo + my + ms + fold.toFixed(4) + (k <= HELIX_ROOM);
    if (key !== lastMarquee) {
      lastMarquee = key;
      marquee.style.setProperty('--mo', mo); marquee.style.setProperty('--fold', fold.toFixed(4));
      marquee.style.setProperty('--my', my); marquee.style.setProperty('--ms', ms);
      marquee.style.visibility = k <= HELIX_ROOM ? '' : 'hidden';
    }
  }

  const fk = shown, room = ROOMS[fk], n = COUNTS[room];
  const idx = fk === k ? idxHere : displayIndex(fk, 0);
  const key = fk + ':' + idx;
  cur.k = fk;
  if (key !== cur.key) {
    cur.key = key; cur.idx = idx;
    $('#location-name').textContent = ROOM_META[fk];
    indexLinks.forEach((link, i) => i === fk ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'));
    $('#steps').hidden = !n;
    if (n) {
      $('#step-prev').disabled = fk !== HELIX_ROOM && idx === 0; $('#step-next').disabled = fk !== HELIX_ROOM && idx === n - 1;
      $('#step-count').textContent = pad(idx + 1) + ' / ' + pad(n);
    }
    guide();
  }
  if (pendingRoom === fk) pendingRoom = null;
  if (pendingStep?.k === fk && pendingStep.i === idx) pendingStep = null;
  const slug = room === 'genres' && idx > 0 ? '/' + studies[idx].slug : '';
  const hash = '#' + sections[fk].id + slug;
  if (pendingRoom === null && location.hash !== hash) history.replaceState(null, '', hash);
  if (!gallery) {
    still?.render(k, idxHere, blend, shown, u, b);
    if (room === 'milestones') ruler.style.setProperty('--at', (MILESTONES[idx].day / 365).toFixed(4));
    return;
  }
  if (k >= 4 && k <= 6) {
    const f = clamp(gallery.focus.milestones, 0, MILESTONES.length - 1), i0 = Math.floor(f), i1 = Math.min(i0 + 1, MILESTONES.length - 1);
    const day = MILESTONES[i0].day + (MILESTONES[i1].day - MILESTONES[i0].day) * (f - i0);
    ruler.style.setProperty('--at', (day / 365).toFixed(4));
    const [cx] = gallery.project(gallery.certFocus.x, gallery.certFocus.y, gallery.certFocus.z); plaques.milestones.style.setProperty('--cx', cx.toFixed(1) + 'px');
  }
  // hover
  if (moved && !dragging && !detailPlate && !indexSheet.open) {
    moved = false;
    const pl = over ? gallery.pick(px, py) : null;
    gallery.setHover(pl); body.classList.toggle('is-point', !!pl);
    setCursor(pl ? 'Look closer' : over && freeRoom() && !hinted[cur.k] && b < 0.3 ? (cur.k === 0 ? 'Drag to turn' : 'Drag to spin') : '');
  }
  // a drag hint is a nudge, not a fixture: it leaves when the pointer rests or the room changes
  if (cursorLabel.startsWith('Drag') && (!freeRoom() || b > 0.3 || performance.now() - movedAt > 2200)) setCursor('');
  aimTone({ k: fk }); paintTone(dt);
}

/* ---------- page-level settings from the Direct panel ---------- */
function applyPageTune() {
  const P = tune.page, root = document.documentElement;
  body.classList.toggle('no-strip', !P.strip);
  root.style.setProperty('--grain', P.grain);
  root.style.setProperty('--bg', P.background);
  root.style.setProperty('--helix-wash', tune.helix.wash);
  root.style.fontSize = P.textScale === 1 ? '' : P.textScale * 100 + '%';
  if (lenis) { lenis.options.lerp = P.scrollEase; lenis.options.wheelMultiplier = P.scrollSpeed; }
  applyLayout();
}
applyPageTune();

/* ---------- loop ---------- */
let last = performance.now(), frameId = 0, inFooter = false;
function frame(now) {
  frameId = 0;
  if (document.hidden) return;
  if (layoutWidth !== innerWidth || layoutHeight !== innerHeight) onResize();
  const dt = Math.min(0.06, (now - last) / 1000); last = now;
  // Advance the glide first, so everything drawn this frame agrees on where the page is.
  lenis?.raf(now);
  if (rest.on) stepRest(dt);
  const y = scrollNow();
  if (dt > 0) pageSpeed = (y - lastY) / dt;
  comeToRest(now, y);
  lastY = y;
  const st = stateAt(y);
  hear(dt);
  if (!inFooter) gallery?.update(dt, st);
  sync(st, dt);
  if (!inFooter && gallery && !reduced) queueFrame();
  else if (!audio.paused || lenis?.isScrolling || rest.on || rest.armed) queueFrame();
}
function queueFrame() {
  if (!frameId && !document.hidden) frameId = requestAnimationFrame(frame);
}
addEventListener('scroll', () => {
  inFooter = scrollNow() >= colophonTop - 4;
  if (reduced && gallery) gallery.snap = true;
  queueFrame();
}, { passive: true });
addEventListener('pointermove', queueFrame, { passive: true });
addEventListener('click', queueFrame);
addEventListener('keydown', queueFrame);
document.addEventListener('visibilitychange', () => { last = performance.now(); queueFrame(); });
motionPreference.addEventListener('change', (e) => { reduced = e.matches; if (reduced) { letBe(); lenis?.destroy(); lenis = null; } else startSmoothScroll(); if (gallery) { gallery.reduced = reduced; gallery.snap = true; } queueFrame(); });

// one switch for the stacked layout, shared by the 3D scene and the stylesheet
const setCompact = () => document.documentElement.classList.toggle('is-compact', gallery ? gallery.tall : innerWidth / innerHeight < 1.15 || (innerWidth < 860 && innerWidth / innerHeight < 1.6));
function onResize() {
  if (!rooms.length) { measure(); return; }
  // Browser scroll anchoring can move a whole room when its viewport-sized
  // sections reflow. Start from the last position the visitor actually saw.
  const { k, u, b } = stateAt(presentedY);
  const oldRoom = rooms[k], oldTop = oldRoom.top, oldSize = oldRoom.h, oldHeight = stageH;
  const oldPin = oldSize - oldHeight;
  const tail = k === rooms.length - 1 ? Math.max(0, presentedY - oldTop - oldPin) : 0;
  const isGenre = k === genreRoom;
  const pinned = isGenre && oldRoom.el.classList.contains('is-pinned');
  const genreIndex = isGenre ? displayIndex(k, u) : -1;
  if (layoutWidth !== innerWidth || layoutHeight !== innerHeight) gallery?.resize();
  setCompact();
  measure();
  const room = rooms[k], pin = room.h - stageH;
  const changedGenreLayout = isGenre && pinned !== room.el.classList.contains('is-pinned');
  if (oldHeight !== stageH || oldTop !== room.top || oldSize !== room.h || changedGenreLayout) {
    let y = room.top + u * pin;
    if (tail > 0) y += Math.min(tail / oldHeight, 1) * stageH + Math.max(0, tail - oldHeight);
    else if (b > 0) y = room.top + pin + b * stageH;
    else if (changedGenreLayout) y = itemY(k, genreIndex);
    if (pendingStep || pendingRoom !== null) {
      cancelJump();
      y = pendingStep ? itemY(pendingStep.k, pendingStep.i) : rooms[pendingRoom].top;
    }
    lenis?.resize();
    jumpTo(y);
    presentedY = scrollNow();
    if (gallery) gallery.snap = true;
  }
  queueFrame();
}
setCompact();
addEventListener('resize', onResize);
new ResizeObserver(onResize).observe($('#main'));
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* ---------- open the doors ---------- */
genreView = mountGenreRoom(sections[genreRoom], (i) => toItem(genreRoom, i), bindPlay);
const loader = $('#loader'), loaderCount = $('#loader-count');
async function boot() {
  // Until the doors open, the Tab key stays on the loading screen instead of wandering through the rooms behind it.
  const behind = [$('.skip'), ...backdrop];
  for (const el of behind) el.inert = true;
  measure();
  if (location.hash) followLocation(false);
  try {
    const { Gallery } = await import('./scene.js');
    gallery = new Gallery(canvas);
  } catch {
    useStillGallery();
  }
  onResize();
  // Hang everything and prepare the graphics card behind the loading screen. Without this,
  // each room stutters the first time it appears, while its shaders and textures are made ready.
  if (gallery) {
    const ready = gallery.load((done, total) => { loaderCount.textContent = pad(done) + ' / ' + pad(total); })
      .then(() => gallery.warmUp().catch(() => {}), () => useStillGallery());
    // A slow connection should not hold the doors shut for ever.
    await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 9000))]);
  }
  for (const el of behind) el.inert = false;
  entered = true; startGuide();
  document.documentElement.classList.remove('is-gated');
  startSmoothScroll();
  loader.classList.add('is-done'); body.classList.add('is-ready');
  askToTurn(); openSoundAsk();
  gallery?.start(); queueFrame();
  if (import.meta.env.DEV) window.__gallery = gallery;
  // Direct mode: a local tool for directing the design. Dev server only, never in the build.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('direct') && gallery) {
    import('./direct/direct.js').then(({ mount }) => mount({
      gallery, canvas, queueFrame, rooms: ROOM_META,
      get room() { return cur.k; }, get item() { return cur.idx; },
      itemCount: () => COUNTS[ROOMS[cur.k]] || 0,
      goTo: (y) => landAt(y), applyPage: applyPageTune,
    }));
  }
  if (reduced && gallery) gallery.snap = true;
  queueFrame();
}
boot();
