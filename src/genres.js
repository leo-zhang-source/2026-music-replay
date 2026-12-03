import './genres.css';
import { GENRES, SONGS } from './data.js';
import artwork from './artwork.json';
import { drawGenrePrint } from './genre-print.js';

const slugs = ['alternative', 'electronic', 'pop', 'hip-hop', 'jazz'];
const inks = ['#c6a7f8', '#8fe5d6', '#ff968a', '#eabd71', '#a8bbec'];
const catalogueGenre = { 'Hip-Hop': 'Hip-Hop/Rap' };
const nav = document.getElementById('genre-nav');
const list = document.getElementById('track-list');
const status = document.getElementById('track-status');
const canvas = document.getElementById('print');
const pressing = document.getElementById('pressing');
const audio = new Audio();
audio.preload = 'none';
let active = -1, currentSong = null, currentButton = null, playRequest = 0;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const choices = GENRES.map((genre, i) => {
  const link = el('a', 'choice');
  link.href = '#' + slugs[i];
  link.append(el('span', '', String(i + 1).padStart(2, '0')), el('b', '', genre), el('i'));
  link.lastChild.setAttribute('aria-hidden', 'true');
  nav.append(link);
  return link;
});

function syncButton() {
  if (!currentButton) return;
  const playing = !audio.paused && !audio.ended;
  currentButton.setAttribute('aria-pressed', String(playing));
  currentButton.setAttribute('aria-label', (playing ? 'Pause ' : 'Preview ') + currentSong.title);
}

function stopClip() {
  playRequest++;
  audio.pause();
  syncButton();
  currentButton = currentSong = null;
  status.textContent = '';
}

async function toggleClip(song, button) {
  if (song === currentSong && !audio.paused) {
    audio.pause();
    syncButton();
    return;
  }
  if (song !== currentSong) {
    stopClip();
    currentSong = song;
    currentButton = button;
    audio.src = song.preview;
  }
  const attempt = ++playRequest;
  if (audio.ended || audio.currentTime >= 30) audio.currentTime = 0;
  try {
    await audio.play();
    if (attempt === playRequest) syncButton();
  } catch (error) {
    if (attempt === playRequest && error.name !== 'AbortError') {
      status.textContent = 'Preview unavailable. Select the song title to open it in Apple Music.';
      syncButton();
    }
  }
}

for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, syncButton);
audio.addEventListener('timeupdate', () => {
  if (!audio.paused && audio.currentTime >= 30) {
    audio.pause();
    audio.currentTime = 0;
    syncButton();
  }
});
window.addEventListener('pagehide', stopClip);

function trackRow(song) {
  const row = el('li', 'track'), link = el('a', 'track__song'), sleeve = el('img');
  link.href = song.url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label', song.title + ' by ' + song.artist + ' in Apple Music');
  sleeve.src = '../' + artwork[song.img];
  sleeve.alt = '';
  sleeve.width = sleeve.height = 42;
  const label = el('span');
  label.append(el('strong', '', song.title), el('small', '', song.artist + ' · ' + song.plays + ' plays'));
  link.append(sleeve, label);
  row.append(link);
  if (song.preview) {
    const button = el('button', 'listen');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', 'Preview ' + song.title);
    button.title = 'Play a 30-second preview';
    button.addEventListener('click', () => toggleClip(song, button));
    row.append(button);
  }
  return row;
}

function display() {
  const i = Math.max(0, slugs.indexOf(location.hash.slice(1)));
  if (i === active) return;
  active = i;
  stopClip();
  const name = GENRES[i];
  document.documentElement.style.setProperty('--accent', inks[i]);
  choices.forEach((link, j) => {
    if (j === i) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  canvas.setAttribute('aria-label', 'Original sleeve print for ' + name);
  drawGenrePrint(canvas, i);
  document.getElementById('print-name').textContent = name;
  document.getElementById('print-no').textContent = String(i + 1).padStart(2, '0') + ' / 05';
  document.getElementById('caption').textContent = name;
  document.getElementById('genre-detail').textContent = name;
  const songs = SONGS.filter((song) => song.genre === (catalogueGenre[name] || name));
  list.replaceChildren(...songs.map(trackRow));
  document.title = name + ' · Genre Studies · Leo Zhang’s Replay 2026';
}

nav.addEventListener('keydown', (event) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = choices[(choices.indexOf(document.activeElement) + step + choices.length) % choices.length];
  next.focus();
  next.click();
});
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
pressing.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  const box = pressing.getBoundingClientRect();
  pressing.style.setProperty('--ry', (-15 + ((event.clientX - box.left) / box.width - 0.5) * 16) + 'deg');
  pressing.style.setProperty('--rx', (9 - ((event.clientY - box.top) / box.height - 0.5) * 10) + 'deg');
});
pressing.addEventListener('pointerleave', () => {
  pressing.style.removeProperty('--rx');
  pressing.style.removeProperty('--ry');
});
window.addEventListener('hashchange', display);
display();
