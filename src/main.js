import {
  ARTISTS,
  SONGS,
  ALBUMS,
  MONTHS,
  MILESTONES,
  KIND,
  PLAYLISTS,
  STATIONS,
  GENRES,
  LAST_YEAR,
  YEAR,
  fmt,
  dur,
  hours,
  amUrl,
  art,
} from './data.js';
import { $, pad, h, icon, wrap, steps, choices } from './ui.js';
import { installPressing } from './pressing.js';
import { createPlayer } from './audio.js';

const root = import.meta.env.BASE_URL;
const rooms = [
  ['overture', 'Entrance'],
  ['artists', 'The residents'],
  ['songs', 'Heavy rotation'],
  ['albums', 'Long players'],
  ['months', 'Month by month'],
  ['milestones', 'On the record'],
  ['ledger', 'In the mix'],
  ['since', 'Since last year'],
  ['finale', 'Runout'],
];
let room = 'overture',
  artistIndex = 0,
  trackIndex = 0,
  albumIndex = 0,
  monthIndex = 0;
let milestoneIndex = MILESTONES.length - 1;
function guideSong() {
  if (room === 'songs') return SONGS[trackIndex];
  if (room === 'months') return MONTHS[monthIndex].song;
  return room === 'overture' || room === 'finale' ? SONGS[0] : null;
}
const player = createPlayer(guideSong, installPressing());
const thumb = (path, alt = '') =>
  h('img', { src: art(path), alt, loading: 'lazy', decoding: 'async', draggable: 'false' });
const external = (url, label = 'Open in Apple Music') =>
  h('a', { class: 'small-link', href: url, target: '_blank', rel: 'noopener' }, label);

function highlight(link, artwork, label, value) {
  return h(
    'a',
    { class: 'highlight', href: '#room-' + link },
    artwork,
    h('span', {}, h('span', { class: 'meta' }, label), h('strong', {}, value))
  );
}
$('#highlights').replaceChildren(
  highlight('artists', thumb(ARTISTS[0].img), 'Top artist', ARTISTS[0].name),
  highlight('songs', thumb(SONGS[0].img), 'Top track', SONGS[0].title),
  highlight(
    'milestones',
    h('span', { class: 'milestone-mini', 'aria-hidden': 'true' }, icon('record')),
    'Milestone',
    fmt(MILESTONES.at(-1).n) + ' minutes'
  )
);

const index = $('#room-index'),
  entry = $('#entry-dialog');
const indexLinks = rooms.map(([id, name], i) =>
  h('a', { href: '#room-' + id }, h('span', { class: 'meta' }, pad(i)), name)
);
$('#index-list').append(...indexLinks);
$('#index-toggle').addEventListener('click', () => index.showModal());
for (const modal of [index, entry]) {
  modal.querySelector('[data-close]').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      modal.close();
  });
  modal.addEventListener('close', () => {
    const status = $('#player-status');
    if (modal.contains(status)) {
      status.hidden = true;
      document.body.append(status);
    }
  });
}
index.querySelector('nav').addEventListener('click', (e) => {
  const link = e.target.closest('a');
  if (!link) return;
  index.close();
  const heading = document.querySelector(link.hash)?.querySelector('h1,h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
});

function showDetail(kind, object) {
  let label,
    title,
    byline,
    image = object.img,
    url,
    preview;
  const facts = [];
  function fact(key, value) {
    if (value) facts.push(h('div', {}, h('dt', {}, key), h('dd', {}, value)));
  }
  const formatMonths = (list) => list.map((m) => m.en).join(', ');

  if (kind === 'artist') {
    const artist = ARTISTS.find((a) => a.name === object.name);
    label = artist ? 'Artist / ' + pad(artist.rank) + ' of ' + ARTISTS.length : 'Monthly artist';
    title = object.name;
    byline = 'Artist in residence';
    if (artist) fact('Time listened', fmt(artist.minutes) + ' minutes · ' + hours(artist.minutes));
    fact('Top artist in', formatMonths(MONTHS.filter((m) => m.artist?.[0] === title)));
    const name = title.toLowerCase().replace(/^the /, '');
    fact(
      'Top tracks',
      SONGS.filter((s) => s.artist.toLowerCase().includes(name))
        .map((s) => s.title)
        .join(', ')
    );
    url = amUrl(title);
  } else if (kind === 'song') {
    const ranked = SONGS.find((s) => s.key === object.key);
    label = ranked ? 'Track / ' + pad(ranked.rank) + ' of ' + SONGS.length : 'Monthly track';
    title = object.title;
    byline = object.artist;
    preview = object;
    if (ranked) fact('Times played', fmt(ranked.plays));
    fact('Top track in', formatMonths(MONTHS.filter((m) => m.song.key === object.key)));
    fact('Release', [object.album, object.year].filter(Boolean).join(' · '));
    fact('Length', dur(object.ms));
    url = object.url || amUrl(title + ' ' + byline);
  } else {
    const album = ALBUMS.find((a) => a.img === object.img);
    title = object.title;
    byline = object.artist;
    label = album ? 'Album / ' + pad(album.rank) + ' of ' + pad(ALBUMS.length) : 'Monthly album';
    if (album) fact('Time listened', fmt(album.minutes) + ' minutes');
    fact('Top album in', formatMonths(MONTHS.filter((m) => m.album?.[2] === object.img)));
    url = amUrl(title + ' ' + byline);
  }
  const content = h(
    'div',
    { class: 'entry-content' },
    h('div', { class: 'entry-art' }, thumb(image, title)),
    h(
      'div',
      { class: 'entry-text' },
      h('p', { class: 'meta' }, label),
      h('h2', { id: 'entry-title' }, title),
      h('p', {}, byline),
      h('dl', {}, facts),
      h('div', { class: 'track-controls' }, preview && player.preview(preview), external(url))
    )
  );
  $('#entry-body').replaceChildren(content);
  if (!entry.open) entry.showModal();
  entry.scrollTop = 0;
  player.paint();
}

// Featured artists and their ten-image contact sheet.
const artistPhoto = $('#artist-photo');
const artistStepHost = h('div', { class: 'step-pair' });
const artistRank = h('p', { class: 'artist-rank' }),
  artistName = h('h3'),
  artistStat = h('p', { class: 'artist-stat' }),
  artistCount = h('span', { class: 'meta' });
$('#artist-placard').append(
  artistRank,
  h('div', {}, artistName, artistStat),
  h('div', { class: 'artist-foot' }, artistCount, artistStepHost)
);
steps(artistStepHost, 'artist', (dir) => selectArtist(wrap(artistIndex + dir, ARTISTS.length)));
const markArtist = choices(
  $('#artist-strip'),
  ARTISTS,
  (a) => a.rank + '. ' + a.name,
  (a) => [thumb(a.img), h('span', {}, a.name)],
  selectArtist
);
for (const b of $('#artist-strip').children) b.className = 'artist-tab';
$('#artist-portrait').addEventListener('click', () => showDetail('artist', ARTISTS[artistIndex]));
$('#photo-credit').append(
  h(
    'a',
    { href: root + 'art/photography.txt', target: '_blank', rel: 'noopener' },
    'Photograph by Raph_PH · Glastonbury, 2017'
  )
);
function selectArtist(i) {
  artistIndex = i;
  const a = ARTISTS[i],
    live = i === 0;
  artistPhoto.src = live ? root + 'art/radiohead-live.webp' : art(a.img);
  artistPhoto.alt = live
    ? 'Thom Yorke performing with Radiohead at Glastonbury in 2017'
    : a.name + ' — official artist artwork';
  const photo = $('#artist-portrait');
  photo.setAttribute('aria-label', 'View artist details for ' + a.name);
  photo.classList.toggle('is-official', !live);
  $('#photo-credit').hidden = !live;
  artistRank.textContent = pad(a.rank);
  artistRank.setAttribute('aria-label', 'Rank ' + a.rank);
  artistName.textContent = a.name;
  artistStat.textContent = fmt(a.minutes) + ' minutes';
  artistCount.textContent = 'Artist ' + pad(a.rank) + ' / ' + ARTISTS.length;
  markArtist(i);
}

// Choosing a track changes both the display sleeve and the listening position.
const pageSize = 4;
const pageCount = Math.ceil(SONGS.length / pageSize);
const trackRows = $('#track-rows'),
  desk = $('#track-feature');
let drawnPage = -1;
const trackPager = steps(
  $('#track-pager'),
  'page of tracks',
  (dir) => selectTrack((Math.floor(trackIndex / pageSize) + dir) * pageSize, true),
  true
);
function selectTrack(i, interactive = false) {
  trackIndex = i;
  const song = SONGS[i],
    page = Math.floor(i / pageSize);
  const sleeve = h(
    'button',
    {
      class: 'track-cover',
      type: 'button',
      'aria-label': 'View details for ' + song.title,
      'aria-haspopup': 'dialog',
      onClick: () => showDetail('song', song),
    },
    thumb(song.img)
  );
  desk.replaceChildren(
    sleeve,
    h(
      'div',
      {},
      h('h3', {}, song.title),
      h('p', { class: 'track-by' }, song.artist),
      h(
        'div',
        { class: 'track-controls' },
        player.preview(song),
        external(song.url || amUrl(song.title), 'Apple Music')
      )
    )
  );
  if (page !== drawnPage) {
    drawnPage = page;
    const selection = SONGS.slice(page * pageSize, (page + 1) * pageSize);
    trackRows.replaceChildren(
      ...selection.map((s) =>
        h(
          'button',
          {
            type: 'button',
            class: 'track-row',
            'aria-label': 'Select ' + s.title + ' by ' + s.artist + ', ' + s.plays + ' plays',
            onClick: () => selectTrack(s.rank - 1, true),
          },
          h('span', { class: 'rank' }, pad(s.rank)),
          thumb(s.img),
          h(
            'span',
            {},
            h('b', { class: 'track-name' }, s.title),
            h('span', { class: 'row-artist' }, s.artist)
          ),
          h('span', { class: 'plays' }, String(s.plays))
        )
      )
    );
  }
  Array.from(trackRows.children).forEach((b, j) =>
    b.setAttribute('aria-pressed', String(j === i % pageSize))
  );
  $('#track-page-info').textContent =
    'Tracks ' +
    pad(page * pageSize + 1) +
    '–' +
    pad(Math.min(SONGS.length, (page + 1) * pageSize)) +
    ' / ' +
    SONGS.length;
  trackPager(page, pageCount);
  if (interactive) player.selection(song);
  player.paint();
}

// Perspective album rack. Neighbouring sleeves select; the centre one opens its label.
const rack = $('#album-rack');
const albumButtons = ALBUMS.map((a, i) =>
  h(
    'button',
    {
      class: 'sleeve',
      type: 'button',
      onClick: () => {
        if (suppressClick) return;
        if (i === albumIndex) showDetail('album', a);
        else selectAlbum(i);
      },
    },
    thumb(a.img, a.title)
  )
);
rack.append(...albumButtons);
steps($('#album-steps'), 'album', (dir) => selectAlbum(wrap(albumIndex + dir, ALBUMS.length)));
function selectAlbum(i) {
  albumIndex = i;
  const album = ALBUMS[i];
  albumButtons.forEach((b, j) => {
    let d = wrap(j - i, ALBUMS.length);
    if (d > ALBUMS.length / 2) d -= ALBUMS.length;
    const distance = Math.abs(d),
      visible = distance < 3;
    b.style.setProperty(
      '--offset',
      Math.sign(d) * (distance === 1 ? 70 : distance === 2 ? 129 : 152) + '%'
    );
    b.style.setProperty('--scale', String([1, 0.84, 0.69][distance] ?? 0.62));
    b.style.setProperty('--angle', String(-Math.sign(d) * (distance === 1 ? 23 : 32)) + 'deg');
    b.style.setProperty('--slant', String(Math.sign(d) * (distance === 1 ? 3 : 5)) + 'deg');
    b.style.zIndex = String(6 - distance);
    b.setAttribute('aria-hidden', String(!visible));
    b.setAttribute('aria-label', (d === 0 ? 'View album details for ' : 'Select album ') + ALBUMS[j].title);
    b.tabIndex = d === 0 ? 0 : -1;
  });
  $('#album-label').replaceChildren(
    h(
      'p',
      { class: 'meta' },
      'Album ' + pad(album.rank) + ' / ' + pad(ALBUMS.length) + ' · ' + album.minutes + ' min'
    ),
    h('h3', {}, album.title),
    h('p', {}, album.artist)
  );
}
rack.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  selectAlbum(wrap(albumIndex + (e.key === 'ArrowLeft' ? -1 : 1), ALBUMS.length));
  albumButtons[albumIndex].focus({ preventScroll: true });
});
let down = null,
  suppressClick = false;
rack.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  down = { x: e.clientX, y: e.clientY, id: e.pointerId };
  suppressClick = false;
});
rack.addEventListener('pointermove', (e) => {
  if (!down || down.id !== e.pointerId) return;
  if (Math.abs(e.clientX - down.x) > 12 && Math.abs(e.clientX - down.x) > Math.abs(e.clientY - down.y)) {
    rack.setPointerCapture(e.pointerId);
    suppressClick = true;
  }
});
rack.addEventListener('pointerup', (e) => {
  if (!down || down.id !== e.pointerId) return;
  const dx = e.clientX - down.x;
  if (suppressClick && Math.abs(dx) > 34) selectAlbum(wrap(albumIndex + (dx < 0 ? 1 : -1), ALBUMS.length));
  down = null;
  setTimeout(() => {
    suppressClick = false;
  }, 0);
});
rack.addEventListener('pointercancel', () => {
  down = null;
  suppressClick = false;
});
rack.addEventListener('pointerleave', () => {
  if (!suppressClick) down = null;
});

// Map the dates on the tear-off calendar to the actual Replay milestones.
const dates = new Map();
MILESTONES.forEach((milestone, i) => {
  const day = new Date(Date.UTC(YEAR, 0, milestone.day));
  const key = day.getUTCMonth() + '-' + day.getUTCDate();
  if (!dates.has(key)) dates.set(key, []);
  dates.get(key).push(i);
});
function calendarPage(month, i) {
  const grid = h('div', { class: 'calendar-days' });
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  grid.append(...labels.map((label) => h('span', { class: 'weekday', 'aria-hidden': 'true' }, label)));
  const offset = (new Date(Date.UTC(YEAR, i, 1)).getUTCDay() + 6) % 7;
  const dayCount = new Date(Date.UTC(YEAR, i + 1, 0)).getUTCDate();
  for (let day = 1; day <= dayCount; day++) {
    const marks = dates.get(i + '-' + day);
    const style = day === 1 ? 'grid-column-start:' + (offset + 1) : null;
    if (!marks) {
      grid.append(h('span', { class: 'date', style, 'aria-hidden': 'true' }, String(day)));
      continue;
    }
    // Replay can award two thresholds on one day. Open the larger, latest pressing.
    const last = marks.at(-1),
      hit = MILESTONES[last];
    const description = month.en + ' ' + day + ' · ' + fmt(hit.n) + ' ' + KIND[hit.kind].en;
    grid.append(
      h(
        'a',
        {
          class: 'date marked',
          style,
          href: '#room-milestones',
          title: description,
          'aria-label': description,
          onClick: () => selectMilestone(last),
        },
        String(day)
      )
    );
  }
  return h(
    'div',
    { class: 'calendar-sheet' },
    h('div', { class: 'calendar-mast' }, h('h3', {}, month.en), h('span', { class: 'meta' }, String(YEAR))),
    grid
  );
}

// Each month includes only the facts present in that snapshot.
const markMonth = choices(
  $('#month-tabs'),
  MONTHS,
  (m) => m.en,
  (m) => [m.short],
  (i) => selectMonth(i, true)
);
function selectMonth(i, interactive = false) {
  monthIndex = i;
  const m = MONTHS[i];
  const picks = h('div', { class: 'month-picks' });
  function pick(kind, label, object) {
    return h(
      'button',
      {
        type: 'button',
        class: 'month-pick',
        'aria-label': 'View ' + label.toLowerCase() + ': ' + (object.title || object.name),
        'aria-haspopup': 'dialog',
        onClick: () => showDetail(kind, object),
      },
      thumb(object.img),
      h(
        'span',
        {},
        h('span', { class: 'meta' }, label),
        h('b', {}, object.title || object.name),
        object.artist && h('small', {}, object.artist)
      ),
      h('span', { 'aria-hidden': 'true' }, '+')
    );
  }
  picks.append(pick('song', 'Top song', m.song));
  if (m.artist) picks.append(pick('artist', 'Top artist', { name: m.artist[0], img: m.artist[1] }));
  if (m.album)
    picks.append(pick('album', 'Top album', { title: m.album[0], artist: m.album[1], img: m.album[2] }));
  if (!m.album && !m.artist)
    picks.append(h('p', { class: 'month-note' }, 'November’s snapshot contains the top song only.'));
  picks.append(
    h(
      'div',
      { class: 'month-controls' },
      player.preview(m.song),
      external(m.song.url || amUrl(m.song.title), 'Apple Music')
    )
  );
  $('#month-spread').replaceChildren(calendarPage(m, i), picks);
  markMonth(i);
  if (interactive) player.selection(m.song);
  player.paint();
}

steps($('#milestone-steps'), 'milestone', (dir) =>
  selectMilestone(wrap(milestoneIndex + dir, MILESTONES.length))
);
function selectMilestone(i) {
  milestoneIndex = i;
  const m = MILESTONES[i],
    unit = KIND[m.kind];
  $('#milestone-date').textContent = m.date + ', 2026';
  $('#milestone-value').replaceChildren(h('h3', {}, fmt(m.n)), h('p', { class: 'unit' }, unit.en));
  $('#milestone-count').textContent = 'Milestone ' + pad(i + 1) + ' / ' + MILESTONES.length;
  const stamp = m.n % 1000 === 0 ? m.n / 1000 + 'K' : fmt(m.n);
  $('#award-label').replaceChildren(h('b', {}, stamp), h('small', {}, unit.unit));
  $('#award-label').style.setProperty('--award', { m: '#dfa185', s: '#c5b9d1', a: '#b9c9ae' }[m.kind]);
}

const categories = ['Playlists', 'Stations', 'Genres'];
const markLedger = choices(
  $('#ledger-tabs'),
  categories,
  (c) => c,
  (c) => [c],
  selectLedger
);
function selectLedger(i) {
  const list = [PLAYLISTS, STATIONS, GENRES][i],
    genres = i === 2;
  $('#ledger-rows').replaceChildren(
    h(
      'ol',
      { class: 'ledger-list', 'aria-label': categories[i] },
      list.map((item, j) =>
        h(
          'li',
          {
            class: 'ledger-row',
            style: genres ? null : '--amount:' + ((item.minutes / list[0].minutes) * 100).toFixed(2) + '%',
          },
          h('span', { class: 'meta' }, pad(j + 1)),
          h('b', {}, genres ? item : item.name),
          !genres && h('small', {}, fmt(item.minutes) + ' min')
        )
      )
    )
  );
  markLedger(i);
}
const compare = $('#comparison-table');
const cell = (tag, value, cls, scope) => h(tag, { class: cls, scope }, value);
const table = h('table', {
  class: 'year-table',
  'aria-label': 'Top artist, song and album in 2025 and 2026',
});
table.append(
  h(
    'thead',
    {},
    h(
      'tr',
      {},
      cell('th', 'Category', 'meta', 'col'),
      cell('th', '2025', 'meta', 'col'),
      cell('th', '2026', 'meta this-year', 'col')
    )
  )
);
table.append(
  h(
    'tbody',
    {},
    Object.entries(LAST_YEAR).map(([kind, result]) =>
      h(
        'tr',
        {},
        cell('th', kind, 'meta', 'row'),
        ...[result.then, result.now].map(([name, amount]) =>
          h(
            'td',
            {},
            h('strong', {}, name),
            h('small', {}, fmt(amount) + ' ' + result.unit),
            h('span', {
              class: 'comparison-bar',
              'aria-hidden': 'true',
              style: '--fraction:' + (amount / Math.max(result.then[1], result.now[1])) * 100 + '%',
            })
          )
        )
      )
    )
  )
);
compare.replaceChildren(table);

selectArtist(0);
selectTrack(0);
selectAlbum(0);
selectMonth(0);
selectMilestone(milestoneIndex);
selectLedger(0);

const sections = rooms.map(([id]) => $('#room-' + id));
let scrollFrame = 0;
function locate() {
  scrollFrame = 0;
  const sightline = Math.min(innerHeight * 0.38, 310);
  let n = 0;
  for (let i = 1; i < sections.length; i++) {
    if (sections[i].getBoundingClientRect().top <= sightline) n = i;
    else break;
  }
  const next = rooms[n][0];
  if (next !== room) {
    room = next;
    player.follow();
  }
  indexLinks.forEach((link, j) => {
    if (j === n) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function queueLocation() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(locate);
}
window.addEventListener('scroll', queueLocation, { passive: true });
window.addEventListener('resize', queueLocation);
locate();
