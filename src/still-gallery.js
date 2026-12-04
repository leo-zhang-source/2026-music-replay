import { createAlbumStill } from './album-still.js';
import { OBJECT_BY_ID, OBJECTS, PREFIX, ROOMS, ALBUM_ROOM, OPENING_ALBUM } from './collection.js';
import { MILESTONES, KIND, fmt, ARTISTS, ALBUMS } from './data.js';

export function createStillGallery(host, inspect) {
  host.hidden = false;
  const layers = [0, 1].map(() => {
    const el = document.createElement('div');
    el.className = 'still-gallery';
    host.append(el);
    return { el, scene: makeStillScene(el, inspect), key: '', weight: -1 };
  });
  return {
    turn(delta) { layers.forEach(({ el, scene }) => { if (!el.inert) scene.turn(delta); }); },
    render(k, index, blend, shown, u, b) {
      layers.forEach((layer, slot) => {
        const here = k % 2 === slot, room = here ? k : k + 1;
        const weight = here ? 1 - blend : blend;
        if (layer.weight !== weight) {
          layer.weight = weight;
          layer.el.style.opacity = weight;
          layer.el.hidden = weight === 0;
        }
        layer.el.inert = room !== shown;
        if (!weight) return;
        const i = here ? index : 0, key = room === ALBUM_ROOM ? 'album-helix' : room + ':' + i;
        if (layer.key !== key) {
          layer.key = key;
          layer.scene.show(ROOMS[room], i);
        }
        if (room === ALBUM_ROOM) layer.scene.album.update(here ? 1 : b, OPENING_ALBUM + (here ? u * (ALBUMS.length - 1) : 0));
      });
    },
  };
}

function makeStillScene(host, inspect) {
  const meter = document.createElement('div');
  meter.className = 'still-meter';
  meter.setAttribute('aria-hidden', 'true');
  const columns = ARTISTS.map((artist) => {
    const bar = document.createElement('i');
    bar.style.height = (artist.minutes / ARTISTS[0].minutes * 100) + '%';
    meter.append(bar);
    return bar;
  });
  const archiveWall = document.createElement('div');
  archiveWall.className = 'still-archive';
  archiveWall.setAttribute('aria-hidden', 'true');
  const wallSleeves = OBJECTS.filter((object) => object.cloud);
  for (let i = 0; i < 15; i++) {
    const img = new Image();
    img.alt = '';
    img.src = wallSleeves[Math.floor(i * wallSleeves.length / 15)].url;
    archiveWall.append(img);
  }
  const disc = document.createElement('div');
  disc.className = 'still-disc';
  const label = document.createElement('span');
  disc.append(label);
  const orbit = document.createElement('div');
  orbit.className = 'still-orbit';
  const collection = OBJECTS.filter((p) => p.cloud);
  let turn = 0, mode = '';
  function picture(object, className) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.setAttribute('aria-label', 'Look closer at ' + object.title);
    const img = document.createElement('img');
    img.src = object.url; img.alt = ''; img.draggable = false;
    b.append(img); b.addEventListener('click', () => inspect(object));
    return b;
  }
  const sleeves = Array.from({ length: 15 }, (_, i) => {
    const b = picture(collection[Math.floor(i * collection.length / 15)], 'still-sleeve');
    orbit.append(b);
    return b;
  });
  function turnOrbit(delta = 0) {
    turn += delta;
    sleeves.forEach((el, i) => {
      const a = turn + i * 2 * Math.PI / sleeves.length;
      const depth = (Math.sin(a) + 1) / 2;
      el.style.left = 50 + Math.cos(a) * 44 + '%';
      el.style.top = 50 + (-Math.cos(a) * 15 + Math.sin(a) * 36) + '%';
      el.style.transform = 'translate(-50%, -50%) perspective(440px) rotateY(' + (-Math.cos(a) * 49) + 'deg) scale(' + (0.58 + depth * 0.46) + ')';
      el.style.zIndex = Math.round(depth * 12);
      el.style.opacity = (0.38 + depth * 0.62).toFixed(2);
    });
  }
  turnOrbit();
  let contact;
  host.addEventListener('pointerdown', (e) => { contact = { x:e.clientX, y:e.clientY, moved:false }; });
  host.addEventListener('pointermove', (e) => {
    if (!contact || (mode !== 'overture' && mode !== 'finale')) return;
    const dx = e.clientX - contact.x;
    if (!contact.moved && (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - contact.y))) return;
    contact.moved = true; contact.x = e.clientX; turnOrbit(dx * 0.009);
  });
  host.addEventListener('click', (e) => { if (contact?.moved) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  host.addEventListener('pointercancel', () => { contact = null; });
  host.addEventListener('pointerup', () => { setTimeout(() => { contact = null; }, 0); });
  let album;
  return {
    get album() { return album; },
    turn: turnOrbit,
    show(room, i) {
      mode = room; host.dataset.scene = room;
      host.replaceChildren();
      if (room === 'artists') {
        columns.forEach((column, rankIndex) => column.classList.toggle('is-current', rankIndex === i));
        host.append(meter);
      }
      if (room === 'overture' || room === 'finale') {
        label.textContent = 'REPLAY'; orbit.append(disc); host.append(orbit);
      } else if (room === 'albums') {
        album ||= createAlbumStill();
        host.append(album.canvas);
      } else if (PREFIX[room]) {
        host.append(picture(OBJECT_BY_ID[PREFIX[room] + i], 'still-focus'));
      } else if (room === 'milestones') {
        host.append(archiveWall);
        const m = MILESTONES[i];
        label.textContent = fmt(m.n) + ' ' + KIND[m.kind].unit;
        host.append(disc);
      }
    }
  };
}
