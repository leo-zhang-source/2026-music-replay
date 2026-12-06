import { ARTISTS, SONGS, ALBUMS, MONTHS, MILESTONES, GENRES, cover, portrait, square } from './data.js';

// Each artist: name, minutes listened, portrait, and a line of background (who they are, where they are from, what they are known for).
export const HELIX = [
  ["Radiohead", 3791, "art/portrait-radiohead.webp", "English rock band formed in Abingdon, Oxfordshire, in 1985. Known for OK Computer, Kid A and In Rainbows."],
  ["Nujabes", 1750, "art/portrait-nujabes.webp", "Jun Seba (1974–2010), a Tokyo producer and DJ who shaped jazz-led instrumental hip-hop and scored Samurai Champloo."],
  ["Pink Floyd", 1490, "art/portrait-pinkfloyd.webp", "English rock band formed in London in 1965. Known for The Dark Side of the Moon, Wish You Were Here and The Wall."],
  ["C418", 1454, "art/portrait-c418.webp", "Daniel Rosenfeld, a German composer and producer, best known for writing the original Minecraft soundtrack."],
  ["FKJ", 1450, "art/portrait-fkj.webp", "French Kiwi Juice is Vincent Fenton, a French multi-instrumentalist and producer from Tours, known for “Tadow” with Masego."],
  ["Queen", 1339, "art/portrait-queen.webp", "British rock band formed in London in 1970 and fronted by Freddie Mercury. Known for “Bohemian Rhapsody”."],
  ["The Weeknd", 1305, "art/portrait-weeknd.webp", "Abel Tesfaye, a Canadian singer and songwriter from Toronto. Known for After Hours and “Blinding Lights”."],
  ["The Rah Band", 1139, "art/portrait-rahband.webp", "A British studio project begun in 1977 by arranger Richard Anthony Hewson. Known for “The Crunch” and “Clouds Across the Moon”."],
  ["Mild High Club", 1101, "art/portrait-mildhighclub.webp", "American psychedelic pop group led by Alexander Brettin and based in Los Angeles. Known for Timeline and Skiptracing."],
  ["The Beatles", 1064, "art/portrait-beatles.webp", "English band formed in Liverpool in 1960: John Lennon, Paul McCartney, George Harrison and Ringo Starr."],
  ["久石让", 1030, "art/artist-hisaishi.webp", "Joe Hisaishi, a Japanese composer born in Nagano in 1950, who scored Studio Ghibli films such as My Neighbor Totoro and Spirited Away."],
  ["Michael Jackson", 1008, "art/artist-mj.webp", "American singer, songwriter and dancer from Gary, Indiana (1958–2009). Thriller is the best-selling album ever released."]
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
