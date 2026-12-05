import { ARTISTS, SONGS, ALBUMS, MONTHS, MILESTONES, GENRES, cover, portrait, square } from './data.js';

export const HELIX = [
  ["Radiohead", 3791, "art/portrait-radiohead.webp", "Guitars dissolve into electronic textures beneath Thom Yorke’s voice."],
  ["Nujabes", 1750, "art/portrait-nujabes.webp", "Warm jazz samples drift over unhurried hip-hop drums."],
  ["Pink Floyd", 1490, "art/portrait-pinkfloyd.webp", "Patient guitar lines unfold across atmospheric arrangements."],
  ["C418", 1454, "art/portrait-c418.webp", "Spare piano melodies leave room for silence in Minecraft."],
  ["FKJ", 1450, "art/portrait-fkj.webp", "Keys, bass and guitar interlock in supple jazz grooves."],
  ["Queen", 1339, "art/portrait-queen.webp", "Layered harmonies give their rock songs a theatrical scale."],
  ["The Weeknd", 1305, "art/portrait-weeknd.webp", "A high, clear voice cuts through nocturnal synths and pulsing R&B rhythms."],
  ["The Rah Band", 1139, "art/portrait-rahband.webp", "Space-age synthesizers meet the bounce of funk and disco."],
  ["Mild High Club", 1101, "art/portrait-mildhighclub.webp", "Hazy vocals and winding chords lend their pop a dreamlike sway."],
  ["The Beatles", 1064, "art/portrait-beatles.webp", "Close vocal harmonies anchor songs full of studio experiments."],
  ["久石让", 1030, "art/artist-hisaishi.webp", "Recurring piano themes bloom into orchestral landscapes in his film scores."],
  ["Michael Jackson", 1008, "art/artist-mj.webp", "Crisp vocal accents and syncopated bass lines turn rhythm into melody."]
].map(([title, minutes, file, description], i) => ({
  title, minutes, description, rank: i + 1, url: import.meta.env.BASE_URL + file,
}));

export const ROOMS = ['overture', 'helix', 'songs', 'albums', 'months', 'milestones', 'ledger', 'genres', 'finale'];
export const ALBUM_ROOM = ROOMS.indexOf('albums');
export const HELIX_ROOM = ROOMS.indexOf('helix');
// Keep the spiral in the same ranked order as the deleted album page.
export const OPENING_ALBUM = 0;
export const albumAt = slot => (slot + OPENING_ALBUM + HELIX.length) % HELIX.length;
export const albumSlot = index => (index - OPENING_ALBUM + HELIX.length) % HELIX.length;
export const COUNTS = { helix: HELIX.length, songs: SONGS.length, albums: ALBUMS.length, months: MONTHS.length, milestones: MILESTONES.length, genres: GENRES.length };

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
HELIX.forEach(({ title, url }, idx) => objects.push({
  id: 'h' + idx, kind: 'helixArtist', idx, title, url, aspect: 1, cloud: false,
}));
export const OBJECTS = objects;
export const OBJECT_BY_ID = Object.fromEntries(objects.map((object) => [object.id, object]));
export const PREFIX = { helix: 'h', songs: 's', albums: 'l', months: 'ms' };
