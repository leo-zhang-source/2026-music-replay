import './style.css';
import { Gallery, ROOMS, COUNTS } from './scene.js';
import { ARTISTS, SONGS, ALBUMS, MONTHS, MILESTONES, KIND, PLAYLISTS, STATIONS, GENRES, fmt, dur, hours, amUrl, cover, square } from './data.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pad = (n, w = 2) => String(n).padStart(w, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

const ROOM_META = ['Entrance', 'The Residents', 'Heavy Rotation', 'The Long Players', 'Month by Month', 'Certified', 'Where the Minutes Went', 'Since Last Year', 'Exit'];
const DISC_TONE = { m: [236, 178, 86], s: [240, 128, 104], a: [130, 222, 180], top: [206, 218, 255] };

const sections = $$('.room');
const canvas = $('#gl');
const body = document.body;

/* ---------- the 3D gallery ---------- */
let gallery;
try { gallery = new Gallery(canvas); } catch (err) { console.error(err); body.classList.add('no-gl'); }

/* ---------- scroll geometry ---------- */
let rooms = [], stageH = innerHeight;
function measure() {
  stageH = $('.stage').offsetHeight || innerHeight;
  rooms = sections.map((el) => ({ el, top: el.offsetTop, h: el.offsetHeight, stage: $('.stage', el) }));
}
function stateAt(y) {
  let k = 0;
  for (let i = 0; i < rooms.length; i++) if (y >= rooms[i].top - 0.5) k = i;
  const r = rooms[k], pin = Math.max(1, r.h - stageH);
  return { k, u: clamp((y - r.top) / pin), b: k < rooms.length - 1 ? clamp((y - r.top - pin) / stageH) : 0 };
}
const itemY = (k, i) => rooms[k].top + (i / (COUNTS[ROOMS[k]] - 1)) * (rooms[k].h - stageH);
const go = (y) => scrollTo({ top: Math.round(y), behavior: reduced ? 'auto' : 'smooth' });

/* ---------- build the wayfinding and the lists from the data ---------- */
const navButtons = ROOM_META.map((en, i) => {
  const b = h('button', { type: 'button', 'aria-label': `Room ${i}: ${en}`, onclick: () => go(rooms[i].top + (i ? 2 : 0)) },
    h('i'), h('span', { class: 'obi__tip' }, `${pad(i)}  ${en}`));
  $('#rooms-nav').append(h('li', {}, b));
  return b;
});

function buildTicks(id, k, items, label, extra) {
  const host = $(id);
  return items.map((it, i) => {
    const b = h('button', { type: 'button', 'aria-label': label(it, i), onclick: () => go(itemY(k, i)), style: extra ? extra(it, i) : null }, extra?.text ? extra.text(it) : h('i'));
    host.append(h('li', {}, b));
    return b;
  });
}
const ticks = {
  artists: buildTicks('#ticks-artists', 1, ARTISTS, (a) => `${a.rank}. ${a.name}`),
  songs: buildTicks('#ticks-songs', 2, SONGS, (s) => `${s.rank}. ${s.title}, ${s.plays} plays`, (s) => `--v:${((s.plays - 70) / (201 - 70)).toFixed(3)}`),
  albums: buildTicks('#ticks-albums', 3, ALBUMS, (a) => `${a.rank}. ${a.title}`),
  months: MONTHS.map((m, i) => {
    const b = h('button', { type: 'button', 'aria-label': m.en, onclick: () => go(itemY(4, i)) }, m.short);
    $('#ticks-months').append(h('li', { style: 'flex:1;display:flex' }, b));
    return b;
  }),
  milestones: buildTicks('#ticks-milestones', 5, MILESTONES, (m) => `${fmt(m.n)} ${KIND[m.kind].en}, ${m.date}`, (m, i) => `--at:${(m.day / 365 + (i % 2 ? 0.006 : -0.006) * (m.day < 30 ? 1 : 0)).toFixed(4)}`),
};

const dialItems = ARTISTS.map((a, i) => {
  const li = h('li', {}, h('button', { type: 'button', onclick: () => go(itemY(1, i)) }, a.name));
  $('#dial').append(li);
  return li;
});

PLAYLISTS.forEach((p, i) => $('#list-playlists').append(h('li', { style: `--v:${(p.minutes / PLAYLISTS[0].minutes).toFixed(3)};--i:${i}` }, h('span', {}, pad(p.rank)), h('b', {}, p.name), h('small', {}, `${fmt(p.minutes)} min`))));
STATIONS.slice(0, 5).forEach((s) => $('#list-stations').append(h('li', {}, h('span', {}, pad(s.rank)), h('b', {}, s.name), h('small', {}, `${fmt(s.minutes)} min`))));
GENRES.forEach((g, i) => $('#list-genres').append(h('li', { style: `--i:${i}` }, h('sup', {}, pad(i + 1)), g)));
new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('is-in')), { threshold: 0.25 }).observe($('.ledger__grid'));

/* ---------- object labels ---------- */
function setFields(root, map) {
  for (const [k, v] of Object.entries(map)) {
    const n = root.querySelector(`[data-f="${k}"]`); if (!n) continue;
    const text = v ?? '';
    if (n.textContent === text) continue;
    n.textContent = text;
    if (!reduced) { n.classList.remove('swap'); void n.offsetWidth; n.classList.add('swap'); }
  }
}
const hm = (min) => `${Math.floor(min / 60)} h ${pad(Math.round(min % 60))} min`;
function pace(m, i) {
  // only the last one earns a footnote
  return i === MILESTONES.length - 1 ? `≈ ${hm(m.n / m.day)} a day` : '';
}

const plaques = { artists: $('#plaque-artists'), songs: $('#plaque-songs'), albums: $('#plaque-albums'), months: $('#plaque-months'), milestones: $('#plaque-milestones') };
function showFocus(room, i) {
  ticks[room]?.forEach((b, j) => (j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  const P = plaques[room]; if (!P) return;
  if (room === 'artists') {
    const a = ARTISTS[i];
    setFields(P, { rank: pad(a.rank), title: a.name, stat: `${fmt(a.minutes)} minutes` });
  } else if (room === 'songs') {
    const s = SONGS[i];
    setFields(P, { rank: pad(s.rank), title: s.title, sub: s.artist, stat: `${s.plays} plays` });
    bindPlay(P.querySelector('[data-act="preview"]'), s);
  } else if (room === 'albums') {
    const a = ALBUMS[i];
    setFields(P, { rank: pad(a.rank), title: a.title, sub: a.artist, stat: `${a.minutes} minutes` });
  } else if (room === 'months') {
    const m = MONTHS[i], q = (k) => P.querySelector(`[data-f="${k}"]`);
    setFields(P, { month: m.en, song: m.song.title, songby: m.song.artist || '', artist: m.artist ? m.artist[0] : '', album: m.album ? m.album[0] : '' });
    q('artistrow').hidden = !m.artist; q('albumrow').hidden = !m.album;
    if (m.artist) q('artistimg').src = square(m.artist[1], 120);
    if (m.album) q('albumimg').src = cover(m.album[2], 120);
    bindPlay(P.querySelector('[data-act="preview"]'), m.song);
  } else if (room === 'milestones') {
    const m = MILESTONES[i];
    setFields(P, { n: fmt(m.n), kind: KIND[m.kind].en, date: `Reached ${m.date}`, pace: pace(m, i) });
  }
}

/* ---------- thirty seconds of the real thing ---------- */
const audio = new Audio(); audio.preload = 'none'; audio.crossOrigin = 'anonymous';
// the previews are served with open CORS, so the page can listen to what it plays
let actx = null, analyser = null, freq = null;
function listen() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!actx) { actx = new AC(); analyser = actx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8; actx.createMediaElementSource(audio).connect(analyser); analyser.connect(actx.destination); freq = new Uint8Array(analyser.frequencyBinCount); }
    if (actx.state === 'suspended') actx.resume();
  } catch { analyser = null; }
}
const nowEl = $('#now'), nowTitle = $('#now-title'), nowTime = $('#now-time'), nowBars = $$('.now__bars i');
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
  body.style.setProperty('--lv', gallery.level.toFixed(3));
  if (!nowEl.hidden) { nowBars.forEach((el, i) => el.style.setProperty('--b', spec[1 + i * 3].toFixed(2))); nowTime.textContent = `0:${pad(Math.floor(audio.currentTime))}`; }
}
let nowPlaying = null, guideOn = false, guideTimer = 0, fadeTimer = 0;
const playButtons = new Set();
function bindPlay(btn, song) {
  if (!btn) return;
  btn._song = song; playButtons.add(btn);
  btn.disabled = !song?.preview; btn.hidden = !song?.preview && btn.classList.contains('btn--small');
  syncAudio();
}
function syncAudio() {
  const on = !audio.paused && !audio.ended;
  if (gallery) gallery.isPlaying = on;
  nowEl.hidden = !on; if (on && nowPlaying) nowTitle.textContent = nowPlaying.title;
  for (const b of playButtons) {
    const mine = on && b._song === nowPlaying;
    b.classList.toggle('is-playing', mine); b.setAttribute('aria-pressed', String(mine));
    const lab = b.querySelector('[data-f="playlabel"]'); if (lab) lab.textContent = b.disabled ? 'No preview on file' : mine ? 'Pause' : 'Play 30 seconds';
  }
}
function fadeTo(v, then) {
  clearInterval(fadeTimer);
  fadeTimer = setInterval(() => {
    const d = v - audio.volume;
    if (Math.abs(d) < 0.06) { audio.volume = v; clearInterval(fadeTimer); then?.(); } else audio.volume = clamp(audio.volume + Math.sign(d) * 0.06);
  }, 30);
}
function play(song, toggle = true) {
  if (!song?.preview) return;
  if (nowPlaying === song && !audio.paused) { if (toggle) fadeTo(0, () => audio.pause()); return; }
  listen(); nowPlaying = song; audio.src = song.preview; audio.volume = 0;
  audio.play().then(() => fadeTo(0.85)).catch(() => syncAudio());
}
const stop = () => { if (!audio.paused) fadeTo(0, () => audio.pause()); };
['play', 'pause', 'ended', 'error'].forEach((ev) => audio.addEventListener(ev, syncAudio));
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act="preview"]'); if (b && b._song) play(b._song); });

const guideBtn = $('#guide');
guideBtn.addEventListener('click', () => {
  guideOn = !guideOn; guideBtn.setAttribute('aria-pressed', String(guideOn)); $('#guide-state').textContent = guideOn ? 'on' : 'off';
  if (guideOn) { listen(); guide(true); } else stop();
});
function guideSong() {
  const room = ROOMS[cur.k], i = cur.idx;
  if (room === 'songs') return SONGS[i]; if (room === 'months') return MONTHS[i]?.song;
  if (room === 'overture' || room === 'finale') return SONGS[0];
  return null;
}
function guide(now = false) {
  clearTimeout(guideTimer); if (!guideOn) return;
  guideTimer = setTimeout(() => { const s = guideSong(); if (s?.preview) play(s, false); else if (!s) stop(); }, now ? 0 : 520);
}

/* ---------- look closer ---------- */
const detail = $('#detail');
let detailPlate = null, lastFocus = null;
const row = (dt, dd, num) => h('div', {}, h('dt', {}, dt), h('dd', { class: num ? 'num' : null }, dd));
const listEn = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
function describe(pl) {
  const out = { title: pl.title, by: '', facts: [], actions: [] };
  const open = (url) => h('a', { class: 'link', href: url, target: '_blank', rel: 'noopener' }, 'Open in Apple Music');
  const playBtn = (song) => { const b = h('button', { class: 'btn btn--play', type: 'button', 'data-act': 'preview' }, h('span', { 'data-f': 'playlabel' }, 'Play 30 seconds')); bindPlay(b, song); return b; };
  if (pl.kind === 'artist' || pl.kind === 'martist') {
    const name = pl.title, a = ARTISTS.find((x) => x.name === name);
    const months = MONTHS.filter((m) => m.artist?.[0] === name).map((m) => m.en);
    const songs = SONGS.filter((s) => s.artist.toLowerCase().includes(name.toLowerCase().replace(/^the /, '')));
    out.by = a ? `Resident no. ${a.rank} of ${ARTISTS.length}` : 'Artist of the month';
    if (a) out.facts.push(row('Time', `${fmt(a.minutes)} minutes · ${hours(a.minutes)}`, true));
    if (months.length) out.facts.push(row('Top artist of', listEn(months)));
    if (songs.length) out.facts.push(row('In heavy rotation', listEn(songs.map((s) => `${s.title} (no. ${s.rank})`))));
    out.actions.push(open(amUrl(name)));
  } else if (pl.kind === 'song' || pl.kind === 'msong') {
    const s = pl.kind === 'song' ? SONGS[pl.idx] : MONTHS[pl.idx].song, ranked = SONGS.find((x) => x.title === s.title);
    const months = MONTHS.filter((m) => m.song.title === s.title).map((m) => m.en);
    out.title = s.title; out.by = s.artist || '';
    if (ranked) out.facts.push(row('Rotation', `No. ${ranked.rank} of ${SONGS.length} · ${ranked.plays} plays`, true));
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
function openDetail(pl) {
  if (detailPlate === pl) return;
  detailPlate = pl; gallery.select(pl); gallery.setHover(null);
  const d = describe(pl);
  $('#detail-title').textContent = d.title; $('#detail-by').textContent = d.by;
  $('#detail-facts').replaceChildren(...d.facts); $('#detail-actions').replaceChildren(...d.actions);
  lastFocus = document.activeElement;
  detail.hidden = false; document.documentElement.style.overflow = 'hidden'; body.classList.add('is-detail');
  requestAnimationFrame(() => { detail.classList.add('is-open'); $('.detail__close').focus({ preventScroll: true }); });
  setCursor('');
}
function closeDetail() {
  if (!detailPlate) return;
  detailPlate = null; gallery.select(null); detail.classList.remove('is-open'); document.documentElement.style.overflow = ''; body.classList.remove('is-detail');
  for (const b of [...playButtons]) if (!b.isConnected) playButtons.delete(b);
  setTimeout(() => { if (!detailPlate) detail.hidden = true; }, 420);
  lastFocus?.focus?.({ preventScroll: true });
}
detail.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDetail(); });

/* ---------- pointer ---------- */
const cursor = $('#cursor'), cursorText = $('span', cursor);
let cursorLabel = '';
function setCursor(label) { if (label === cursorLabel) return; cursorLabel = label; if (label) cursorText.textContent = label; cursor.classList.toggle('is-on', !!label); }
let down = null, dragging = false, over = false, moved = false, movedAt = 0, px = 0, py = 0, hinted = { 0: false, 8: false };
const freeRoom = () => cur.k === 0 || cur.k === 8;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button || detailPlate) return;
  down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, touch: e.pointerType === 'touch' }; dragging = false;
});
addEventListener('pointermove', (e) => {
  px = e.clientX; py = e.clientY; moved = true; movedAt = performance.now(); over = e.target === canvas;
  cursor.style.setProperty('--x', px + 'px'); cursor.style.setProperty('--y', py + 'px');
  gallery?.setPointer(px, py);
  if (!down) return;
  const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY;
  if (!dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { dragging = true; body.classList.add('is-grabbing'); gallery.setHover(null); setCursor(''); }
  if (!dragging) return;
  if (freeRoom()) { gallery.drag(dx, down.touch ? 0 : dy); hinted[cur.k] = true; }
  else if (COUNTS[ROOMS[cur.k]]) scrollBy(0, -dx * 1.8);
});
const release = (e) => {
  if (!down) return;
  const wasDrag = dragging; down = null; dragging = false; body.classList.remove('is-grabbing');
  if (e.type === 'pointerup' && !wasDrag && e.target === canvas && !detailPlate) { const pl = gallery.pick(e.clientX, e.clientY); if (pl) openDetail(pl); }
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => { over = false; gallery?.setHover(null); setCursor(''); body.classList.remove('is-point'); });

addEventListener('keydown', (e) => {
  if (detailPlate) {
    if (e.key === 'Escape') closeDetail();
    if (e.key === 'Tab') { const f = $$('button:not([tabindex="-1"]), a[href]', detail).filter((n) => !n.disabled && !n.hidden); if (!f.length) return; const a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); } }
    return;
  }
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const n = COUNTS[ROOMS[cur.k]]; if (!n || e.metaKey || e.ctrlKey || e.altKey) return;
  go(itemY(cur.k, clamp(cur.idx + (e.key === 'ArrowRight' ? 1 : -1), 0, n - 1))); e.preventDefault();
});
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#room-"]'); if (!a) return;
  const i = sections.findIndex((s) => '#' + s.id === a.getAttribute('href')); if (i < 0) return;
  e.preventDefault(); go(i ? rooms[i].top + 2 : 0);
});

/* ---------- the colour of the room follows the object in front of you ---------- */
const tone = [232, 80, 46], toneT = [232, 80, 46];
let toneInk = '';
function aimTone(st) {
  let c = null;
  const hov = gallery.hover, room = ROOMS[st.k], i = cur.idx, by = gallery.byId;
  if (detailPlate) c = detailPlate.tone; else if (hov) c = hov.tone;
  else if (room === 'artists') c = by['a' + i]?.tone; else if (room === 'songs') c = by['s' + i]?.tone; else if (room === 'albums') c = by['l' + i]?.tone;
  else if (room === 'months') c = by['ms' + i]?.tone; else if (room === 'since') c = by.a0.tone;
  else if (room === 'milestones') { const m = MILESTONES[i]; const t = m.n >= 100000 ? DISC_TONE.top : DISC_TONE[m.kind]; toneT[0] = t[0]; toneT[1] = t[1]; toneT[2] = t[2]; return; }
  else c = by.s0.tone;
  if (!c) return;
  const [r, g, b] = gallery.rgb(c); toneT[0] = r; toneT[1] = g; toneT[2] = b;
  if (!hov && !detailPlate && room !== 'artists') gallery.rec.label.copy(c);
  if (room === 'artists' && !hov && !detailPlate) gallery.meterTone = c;
}
function paintTone(dt) {
  const k = reduced ? 1 : 1 - Math.exp(-dt * 4.5); let ch = false;
  for (let i = 0; i < 3; i++) { const d = toneT[i] - tone[i]; if (Math.abs(d) > 0.4) { tone[i] += d * k; ch = true; } }
  if (!ch && toneInk) return;
  body.style.setProperty('--tone', `${tone[0] | 0} ${tone[1] | 0} ${tone[2] | 0}`);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(tone[0]) + 0.7152 * lin(tone[1]) + 0.0722 * lin(tone[2]);
  const ink = L > 0.19 ? '#0b0a09' : '#f0ece3';
  if (ink !== toneInk) { toneInk = ink; body.style.setProperty('--tone-ink', ink); }
}

/* ---------- per-frame sync between the scroll, the scene and the page ---------- */
const cur = { k: 0, idx: -1, key: '' };
const marquee = $('.marquee'), ruler = $('#ruler'), dial = $('#dial'), tagThen = $('#tag-then'), tagNow = $('#tag-now'), roomNo = $('#room-no');
let lastRoom = -1;
function sync(st, dt) {
  const { k, u, b } = st;
  rooms.forEach((r, i) => {
    let o = 0, y = 0;
    if (i === k) { o = 1 - smooth(0.04, 0.5, b); y = b * stageH * 0.55; }
    else if (i === k + 1) { o = smooth(0.52, 1, b); y = -(1 - b) * stageH * 0.55; }
    if (r._o === o && r._y === y) return; r._o = o; r._y = y;
    const t = r.stage || r.el;
    t.style.setProperty('--o', o.toFixed(3));
    if (r.stage) { r.stage.style.setProperty('--y', y.toFixed(1) + 'px'); r.stage.toggleAttribute('data-off', o < 0.01); }
  });
  const shown = b > 0.5 ? Math.min(k + 1, rooms.length - 1) : k;
  if (shown !== lastRoom) {
    lastRoom = shown; body.dataset.room = ROOMS[shown]; roomNo.textContent = pad(shown);
    navButtons.forEach((nb, i) => (i === shown ? nb.setAttribute('aria-current', 'true') : nb.removeAttribute('aria-current')));
    body.classList.toggle('is-grab', shown === 0 || shown === 8);
  }
  marquee.style.setProperty('--mo', (k === 0 ? 1 - smooth(0, 0.6, b) : 0).toFixed(3));
  marquee.style.setProperty('--my', (-u * 70 - b * 120).toFixed(1) + 'px');
  marquee.style.setProperty('--ms', (1 + u * 0.05).toFixed(4));
  marquee.style.visibility = k === 0 ? '' : 'hidden';

  if (!gallery) return;
  // which object is in front of the visitor
  const fk = b > 0.5 && k < rooms.length - 1 ? k + 1 : k, room = ROOMS[fk], n = COUNTS[room];
  const idx = n ? (fk === k ? gallery.focusIndex() : 0) : -1, key = fk + ':' + idx;
  cur.k = fk;
  if (key !== cur.key) { cur.key = key; cur.idx = idx; if (n) showFocus(room, idx); guide(); }

  if (k <= 2) {
    const f = gallery.focus.artists, on = Math.round(f);
    dial.style.setProperty('--turn', (-f * 13).toFixed(2) + 'deg');
    dialItems.forEach((li, i) => { const d = i - f; li.style.setProperty('--d', d.toFixed(3)); li.style.opacity = (1 - smooth(1.5, 4.3, Math.abs(d))).toFixed(3); li.classList.toggle('is-on', i === on); li.style.pointerEvents = Math.abs(d) > 4 ? 'none' : ''; });
  }
  if (k >= 4 && k <= 6) {
    const f = clamp(gallery.focus.milestones, 0, MILESTONES.length - 1), i0 = Math.floor(f), i1 = Math.min(i0 + 1, MILESTONES.length - 1);
    const day = MILESTONES[i0].day + (MILESTONES[i1].day - MILESTONES[i0].day) * (f - i0);
    ruler.style.setProperty('--at', (day / 365).toFixed(4));
    const [cx] = gallery.project(gallery.discX(), 0, 1.3); plaques.milestones.style.setProperty('--cx', cx.toFixed(1) + 'px');
  }
  if (k >= 6) {
    const stageTop = rooms[7].stage.getBoundingClientRect().top;
    [[tagThen, 'a4'], [tagNow, 'a0']].forEach(([el, id]) => { const [x, y] = gallery.below(gallery.byId[id]); el.style.setProperty('--x', x.toFixed(1) + 'px'); el.style.setProperty('--yy', (y - stageTop).toFixed(1) + 'px'); });
  }

  // hover
  if (moved && !dragging && !detailPlate) {
    moved = false;
    const pl = over ? gallery.pick(px, py) : null;
    gallery.setHover(pl); body.classList.toggle('is-point', !!pl);
    setCursor(pl ? 'Look closer' : over && freeRoom() && !hinted[cur.k] && b < 0.3 ? (cur.k === 0 ? 'Drag to turn' : 'Drag to spin') : '');
  }
  // a drag hint is a nudge, not a fixture: it leaves when the pointer rests or the room changes
  if (cursorLabel.startsWith('Drag') && (!freeRoom() || b > 0.3 || performance.now() - movedAt > 2200)) setCursor('');
  aimTone({ k: fk }); paintTone(dt);
}

/* ---------- loop ---------- */
let ys = scrollY, last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const y = scrollY; ys += (y - ys) * (reduced ? 1 : 1 - Math.exp(-dt * 9)); if (Math.abs(y - ys) < 0.05) ys = y;
  const st = stateAt(ys);
  hear(dt);
  gallery?.update(dt, st);
  sync(st, dt);
  requestAnimationFrame(frame);
}

// one switch for the stacked layout, shared by the 3D scene and the stylesheet
const setCompact = () => document.documentElement.classList.toggle('is-compact', gallery ? gallery.tall : innerWidth / innerHeight < 1.15 || innerWidth < 860);
function onResize() { gallery?.resize(); setCompact(); measure(); }
setCompact();
addEventListener('resize', onResize);
new ResizeObserver(() => measure()).observe($('#main'));
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* ---------- open the doors ---------- */
const loader = $('#loader'), loaderCount = $('#loader-count');
async function boot() {
  measure();
  if (!gallery) { $('.loader__text').textContent = 'This browser could not start WebGL, so the rooms are shown as text.'; setTimeout(() => { loader.classList.add('is-done'); body.classList.add('is-ready'); }, 1800); requestAnimationFrame(frame); return; }
  requestAnimationFrame(frame);
  const t0 = performance.now();
  await gallery.load((done, total) => { loader.style.setProperty('--p', ((done / total) * 100).toFixed(1)); loaderCount.textContent = `${pad(done)} / ${pad(total)}`; });
  await new Promise((r) => setTimeout(r, Math.max(0, 700 - (performance.now() - t0))));
  measure();
  loader.classList.add('is-done'); body.classList.add('is-ready'); gallery.start();
}
boot();

// development aid: advance the scene a fixed number of frames, independent of the display's frame rate
if (import.meta.env?.DEV) {
  window.__exhibit = { gallery, go, itemY, rooms: () => rooms, cur, audio, playing: () => nowPlaying?.title,
    step(n = 90, y = null) { if (y != null) scrollTo(0, y); ys = scrollY; for (let i = 0; i < n; i++) { const st = stateAt(ys); gallery.update(1 / 30, st); sync(st, 1 / 30); } return stateAt(ys); } };
}
