import './genres.css';
import { GENRES, SONGS, cover } from './data.js';
import { drawGenrePrint } from './genre-print.js';

const inks = [[198, 167, 248], [143, 229, 214], [255, 150, 138], [234, 189, 113], [168, 187, 236]];
export const studies = GENRES.map((name, i) => ({
  name,
  slug: name.toLowerCase(),
  ink: inks[i],
  songs: SONGS.filter((song) => song.genre === (name === 'Hip-Hop' ? 'Hip-Hop/Rap' : name)),
}));

export function mountGenreRoom(root, select, bindPreview) {
  const choices = root.querySelector('#genre-choices');
  const lists = root.querySelector('#genre-track-lists');
  const print = root.querySelector('#genre-print');
  const pressing = root.querySelector('.genre-pressing');
  const rank = (i) => String(i + 1).padStart(2, '0');

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function track(song) {
    const row = element('li', 'genre-track');
    const link = element('a', 'genre-song');
    link.href = song.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', song.title + ' by ' + song.artist + ' in Apple Music');
    const img = element('img');
    img.src = cover(song.img);
    img.alt = '';
    img.width = img.height = 40;
    img.loading = 'lazy';
    const info = element('span');
    info.append(element('strong', '', song.title), element('small', '', song.artist + ' · ' + song.plays + ' plays'));
    link.append(img, info);
    row.append(link);
    if (song.preview) {
      const button = element('button', 'genre-listen');
      button.type = 'button';
      button.dataset.act = 'preview';
      bindPreview(button, song);
      row.append(button);
    }
    return row;
  }
  const entries = studies.map(({ name, songs }, i) => {
    const button = element('button', 'genre-choice');
    button.type = 'button';
    const dot = element('i');
    dot.setAttribute('aria-hidden', 'true');
    button.append(element('span', '', rank(i)), element('b', '', name), dot);
    button.setAttribute('aria-label', rank(i) + ' ' + name);
    button.addEventListener('click', () => select(i));
    choices.append(button);
    const group = element('ul', 'genre-track-list');
    group.id = 'genre-tracks-' + studies[i].slug;
    group.setAttribute('aria-label', name + ' tracks');
    button.setAttribute('aria-controls', group.id);
    group.inert = true;
    group.append(...songs.map(track));
    lists.append(group);
    return { button, group };
  });

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  pressing.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reduced.matches) return;
    const box = pressing.getBoundingClientRect();
    pressing.style.setProperty('--ry', (-15 + ((event.clientX - box.left) / box.width - 0.5) * 16) + 'deg');
    pressing.style.setProperty('--rx', (9 - ((event.clientY - box.top) / box.height - 0.5) * 10) + 'deg');
  });
  pressing.addEventListener('pointerleave', () => {
    pressing.style.removeProperty('--rx');
    pressing.style.removeProperty('--ry');
  });

  let active = -1;
  return function show(i) {
    if (i === active) return;
    const study = studies[i];
    if (choices.contains(document.activeElement) || lists.contains(document.activeElement)) {
      entries[i].button.focus({ preventScroll: true });
    }
    active = i;
    entries.forEach(({ button, group }, j) => {
      button.setAttribute('aria-pressed', String(i === j));
      group.inert = i !== j;
    });
    root.style.setProperty('--genre-ink', study.ink.join(' '));
    print.setAttribute('aria-label', 'Original sleeve print for ' + study.name);
    drawGenrePrint(print, i);
    root.querySelector('#genre-print-name').textContent = study.name;
    root.querySelector('#genre-print-no').textContent = rank(i) + ' / ' + rank(studies.length - 1);
    root.querySelector('#genre-selection').textContent = study.name;
  };
}
