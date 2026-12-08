import './genres.css';
import { GENRES, cover } from './data.js';

const inks = [[234, 146, 118], [151, 169, 247], [238, 153, 168], [224, 177, 97], [155, 197, 166], [230, 90, 70], [200, 150, 240], [210, 104, 124]];
export const studies = GENRES.map(({ name, songs }, index) => ({
  name,
  slug: name.toLowerCase(),
  ink: inks[index],
  songs,
}));

function trackRow(song, bindPreview) {
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.className = 'genre-song';
  link.href = song.url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label', song.title + ' by ' + song.artist + ' in Apple Music');
  const img = new Image(36, 36);
  img.src = cover(song.img);
  img.alt = '';
  img.loading = 'lazy';
  const info = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = song.title;
  const by = document.createElement('small');
  by.textContent = song.artist;
  info.append(title, by);
  link.append(img, info);
  row.append(link);
  if (song.preview) {
    const button = document.createElement('button');
    button.className = 'genre-listen';
    button.type = 'button';
    button.dataset.act = 'preview';
    bindPreview(button, song);
    row.append(button);
  }
  return row;
}

export function mountGenreRoom(root, select, bindPreview) {
  root.style.setProperty('--genre-turns', String(studies.length - 1));
  const pages = root.querySelector('#genre-pages');
  const stops = root.querySelector('#genre-stops');
  const cue = root.querySelector('#genre-cue-text');
  const template = document.getElementById('genre-leaf');
  const desktop = matchMedia('(min-width: 820px) and (min-height: 540px)');
  const entries = studies.map((study, i) => {
    const leaf = template.content.firstElementChild.cloneNode(true);
    const rank = String(i + 1).padStart(2, '0');
    leaf.id = 'sleeve-' + study.slug;
    leaf.setAttribute('aria-label', rank + ' ' + study.name);
    leaf.style.setProperty('--genre-ink', study.ink.join(' '));
    leaf.querySelectorAll('[data-rank]').forEach((el) => { el.textContent = rank; });
    leaf.querySelectorAll('[data-count]').forEach((el) => { el.textContent = String(studies.length).padStart(2, '0'); });
    leaf.querySelectorAll('[data-name]').forEach((el) => { el.textContent = study.name; });
    const image = leaf.querySelector('.genre-print');
    image.src = import.meta.env.BASE_URL + 'genre-art/' + study.slug + '.webp';
    image.alt = study.name + ' · original sleeve print';
    const tracks = leaf.querySelector('.genre-track-list');
    tracks.setAttribute('aria-label', study.name + ' tracks');
    tracks.append(...study.songs.map((song) => trackRow(song, bindPreview)));
    pages.append(leaf);

    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-controls', leaf.id);
    button.setAttribute('aria-label', 'Show ' + study.name);
    button.textContent = study.name;
    button.addEventListener('click', () => select(i));
    stops.append(button);
    leaf.style.zIndex = studies.length - i;      // earlier sleeves sit in front of the ones waiting behind
    return { leaf, button };
  });

  let pinned = false, active = -1, offsets = [];
  function availability() {
    entries.forEach(({ leaf, button }, i) => {
      leaf.inert = pinned && i !== active;
      leaf.classList.toggle('is-active', i === active);
      if (i === active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }
  function measure(height) {
    const before = pinned;
    root.classList.toggle('is-pinned', desktop.matches);
    pinned = desktop.matches && pages.offsetHeight > 0 &&
      entries.every(({ leaf }) => leaf.querySelector('.genre-sheet').scrollHeight <= pages.clientHeight + 2);
    root.classList.toggle('is-pinned', pinned);
    offsets = entries.map(({ leaf }) => leaf.offsetTop);
    if (before !== pinned) { availability(); entries.forEach(({ leaf }) => { leaf._p = null; }); }
  }
  function offset(index, room, height) {
    return pinned ? (room.h - height) * index / (entries.length - 1) : offsets[index];
  }
  function indexAt(y, room, height) {
    if (pinned) {
      return Math.max(0, Math.min(entries.length - 1, Math.round(y * (entries.length - 1) / Math.max(1, room.h - height))));
    }
    const readingLine = y + height * .42;
    return Math.max(0, offsets.findLastIndex((top) => top <= readingLine));
  }
  function show(i) {
    if (active === i) return;
    const previous = active;
    active = i;
    const direction = previous >= 0 && i < previous ? -1 : 1;
    root.style.setProperty('--turn-direction', direction);
    root.style.setProperty('--active-ink', studies[i].ink.join(' '));
    if (pinned && previous >= 0 && entries[previous].leaf.contains(document.activeElement)) {
      entries[i].button.focus({ preventScroll: true });
    }
    availability();
    cue.textContent = i === entries.length - 1 ? 'Scroll to the exit' : 'Scroll to browse';
  }
  // Scroll position in sleeves (0 = first, 1.5 = halfway from the second to the third).
  // Every sleeve follows it continuously: the one in hand lifts away, the next comes forward.
  function scrub(position) {
    entries.forEach(({ leaf }, i) => {
      const p = pinned ? i - position : 0, key = Math.round(p * 1000);
      if (leaf._p === key) return;
      leaf._p = key;
      const a = Math.abs(p), set = (name, value) => leaf.style.setProperty(name, value.toFixed(3));
      set('--p', p); set('--a', a); set('--back', Math.max(p, 0)); set('--gone', Math.max(-p, 0)); set('--near', Math.max(0, 1 - a));
      leaf.style.visibility = !pinned ? '' : p > -1.02 && p < 3.4 ? 'visible' : 'hidden';
    });
  }
  return { measure, offset, indexAt, show, scrub };
}
