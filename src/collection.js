import { ARTISTS, SONGS, ALBUMS, MONTHS, MILESTONES, GENRES, cover, portrait, square } from './data.js';

export const ROOMS = ['overture', 'albums', 'songs', 'artists', 'months', 'milestones', 'ledger', 'genres', 'finale'];
export const ALBUM_ROOM = ROOMS.indexOf('albums');
export const ARTIST_ROOM = ROOMS.indexOf('artists');
export const OPENING_ALBUM = ALBUMS.findIndex(album => album.title === 'KID A MNESIA');
export const albumAt = slot => (slot + OPENING_ALBUM + ALBUMS.length) % ALBUMS.length;
export const albumSlot = index => (index - OPENING_ALBUM + ALBUMS.length) % ALBUMS.length;
export const COUNTS = { artists: ARTISTS.length, songs: SONGS.length, albums: ALBUMS.length, months: MONTHS.length, milestones: MILESTONES.length, genres: GENRES.length };

const objects = [];
const seen = new Set();
function add(id, kind, idx, title, path, url, aspect = 1) {
  objects.push({ id, kind, idx, title, url, aspect, cloud: !seen.has(path) });
  seen.add(path);
}
ARTISTS.forEach((a, i) => add('a' + i, 'artist', i, a.name, a.img, portrait(a.img), 0.8));
SONGS.forEach((s, i) => add('s' + i, 'song', i, s.title, s.img, cover(s.img)));
ALBUMS.forEach((a, i) => add('l' + i, 'album', i, a.title, a.img, cover(a.img)));
MONTHS.forEach((m, i) => {
  add('ms' + i, 'msong', i, m.song.title, m.song.img, cover(m.song.img));
  if (m.artist) add('ma' + i, 'martist', i, m.artist[0], m.artist[1], square(m.artist[1]));
  if (m.album) add('ml' + i, 'malbum', i, m.album[0], m.album[2], cover(m.album[2]));
});
export const OBJECTS = objects;
export const OBJECT_BY_ID = Object.fromEntries(objects.map((object) => [object.id, object]));
export const PREFIX = { artists: 'a', songs: 's', albums: 'l', months: 'ms' };
