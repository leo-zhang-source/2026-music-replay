// Everything in this file was read from Apple Music Replay 2026 on 2 Dec 2026.
// Track details (album, year, length, preview clip) come from the public iTunes catalog.
import catalog from './catalog.json';

import artwork from './artwork.json';
import portraits from './portraits.json';

// The same catalogue photographs are bundled with the exhibition in their original crops.
const asset = (file) => import.meta.env.BASE_URL + file;
export const cover = (path) => asset(artwork[path]);
export const square = cover;
export const portrait = (path) => asset(portraits[path] || artwork[path]);
// A 160-pixel copy for thumbnails (tools/thumbs.py): a phone decodes a picture at full size however small it is drawn.
export const thumb = (path) => asset(String(artwork[path]).replace(/^art\//, 'art/thumb/'));

export const OWNER = 'Leo Zhang';
export const YEAR = 2026;

const A = {
  radiohead: 'AMCArtistImages211/v4/8a/49/84/8a498443-718e-40c0-404e-d1380c2352b7/ami-identity-531db02daa273271c643ba631a46b9d5-2026-09-07T07-12-12.872Z_cropped.png',
  nujabes: 'Features211/v4/c3/d1/ea/c3d1ea51-3407-37e7-5304-62fa28be2b2a/mza_14475219263700299311.png',
  pinkfloyd: 'AMCArtistImages221/v4/22/64/0b/22640b0d-66a3-d113-a84b-5042352523cc/ami_U003aidentity_U003a9e1f4af6627703fa14004dcebb0cd4a5-2026-11-02T16-58-58.741Z_cropped.png',
  c418: 'Music112/v4/5e/e7/b5/5ee7b582-7c08-cf46-3d21-f0612bef4410/pr_source.png',
  fkj: 'AMCArtistImages211/v4/ae/0f/50/ae0f50b8-c2e5-bca0-d842-67356dd77639/ami-identity-5d2aea8d21d3512e4e008ef6025c21a5-2026-06-01T15-40-59.514Z_cropped.png',
  queen: 'Features115/v4/92/51/6a/92516a08-4257-36f8-a195-671a667bf86c/mza_8897456724926114550.png',
  weeknd: 'AMCArtistImages211/v4/5a/56/a4/5a56a4df-e9bf-8388-3bd3-72fdb1570d18/ami-identity-777ad796f94973f081f3e54e4b81fcb1-2026-04-16T21-49-06.937Z_cropped.png',
  rahband: 'Music/e2/cc/12/mzi.czxafjmh.tif',
  mildhighclub: 'Features115/v4/57/22/0a/57220a74-560c-37c8-021f-2fe79b47cf73/pr_source.png',
  beatles: 'AMCArtistImages211/v4/51/e2/25/51e225b0-71f7-d535-0a4d-1ce2bb92ba2f/ami-identity-6a3f1240e34153dc68804d74680cc21f-2026-06-23T21-38-41.995Z_cropped.png',
  caretaker: 'AMCArtistImages116/v4/91/3f/65/913f65b0-61b3-8fa2-16de-e24191860f55/b423fe59-e276-4b76-85a2-59fdb260b8d3_ami-identity-c17d80da5481968e8a0dc88f11e3fac0-2023-06-14T21-22-49.463Z_cropped.png',
  mj: 'AMCArtistImages221/v4/0f/c1/4a/0fc14ab9-c39f-2998-c322-eaa5150f4213/2227190d-5956-482e-9b74-8938608da2cf_ami-identity-4b367186a2afafa6edb19b6265cb8a50-2024-08-29T13-50-11.539Z_cropped.png',
  hisaishi: 'Features126/v4/76/31/f5/7631f514-933d-7be6-fb85-da7454743ffe/mzl.rsrnjzrr.jpg',
  berns: 'AMCArtistImages221/v4/92/18/a5/9218a596-214c-83cf-f787-9a2976a21a20/file_cropped.png',
};

const C = {
  aruarian: 'Music116/v4/be/59/2b/be592b54-496f-bd59-9e46-49fa2f45a717/VICL-61411.jpg',
  trumpet: 'Music122/v4/7a/c2/a1/7ac2a1c2-422e-dbf3-6ca2-dd7ba8c23750/artwork.jpg',
  justthetwo: 'Music114/v4/74/bc/84/74bc8404-2438-8dea-8e55-1be0d7d68149/mzi.slifsmno.jpg',
  messages: 'Music/e2/cc/12/mzi.czxafjmh.tif',
  delasoul: 'Music211/v4/cb/ed/40/cbed4045-71f8-53be-3dac-ff0d5964152f/47193.jpg',
  pride: 'Music112/v4/86/c9/bb/86c9bb30-fe3d-442e-33c1-c106c4d23705/17UMGIM88776.rgb.jpg',
  luvsic: 'Music124/v4/cf/cb/2b/cfcb2b72-c7a5-b4af-e227-46d341a3e3f2/Luv_sic_Hexjaket.jpg',
  stayin: 'Music113/v4/45/db/1d/45db1dac-fe00-3681-b216-266deea6e4cc/17UM1IM26789.rgb.jpg',
  ylang: 'Music211/v4/bb/b7/ab/bbb7aba4-e046-a42c-49e3-d5ebb39c7e32/112178.jpg',
  heart: 'Music211/v4/9f/ae/16/9fae16ec-4f9c-842e-69af-8b7465c2513e/19UMGIM09319.rgb.jpg',
  numb: 'Music221/v4/3e/17/ec/3e17ec6d-f980-c64f-19e0-a6fd8bbf0c10/886445635850.jpg',
  homage: 'Music114/v4/69/b0/c3/69b0c397-dc3c-381f-386e-f7f4a3d9f754/Skiptracing.jpg',
  league: 'Music115/v4/5a/67/b1/5a67b1fd-1bcb-8038-de79-67047f156569/075679954701.jpg',
  telephone: 'Music125/v4/5a/ee/47/5aee470b-8df3-2b3d-f24e-5f79f24350a9/603497886968.jpg',
  hotel: 'Music115/v4/88/16/2c/88162c3d-46db-8321-61f3-3a47404cfe76/075596050920.jpg',
  sonnenkind: 'Music211/v4/72/b9/1c/72b91ce7-2dcc-17f9-26a2-0f69b26306c3/cover.jpg',
  iwalk: 'Music126/v4/c0/ba/6d/c0ba6db4-ac20-f0c1-9908-aa627d6868c2/196282955920.png',
  waiting: 'Music221/v4/eb/ad/fe/ebadfe0e-5d72-5e25-65c2-8c66ef4e67ed/3610155899113.jpg',
  shootout: 'Music112/v4/b3/04/fc/b304fc10-ad37-b88e-9290-a4230d5f30ad/1963620851355_cover.jpg',
  xscape: 'Music116/v4/83/15/cc/8315ccdd-5a8d-8344-fa15-72e4cb64145e/886444533171.jpg',
  nude: 'Music126/v4/dd/50/c7/dd50c790-99ac-d3d0-5ab8-e3891fb8fd52/634904032463.png',
  align: 'Music211/v4/11/23/f9/1123f941-6720-b922-4100-67d133d9cb3b/708208882946_cover.jpg',
  blank: 'Music211/v4/9b/ce/24/9bce2417-1993-a07d-3a98-1bbf27f84570/5063654196708_cover.jpg',
  arcaea: 'Music114/v4/98/78/24/98782435-36a0-acac-55d4-23cf6b11aeda/859740155392_cover.jpg',
  bizet: 'Music71/v4/6f/b6/2d/6fb62d88-99ea-ebea-90cd-a27cacdcd825/8718857028574.png',
  leaf: 'Music221/v4/0a/54/af/0a54affc-1975-b6df-79c7-904e29052957/0198448420044_cover.jpg',
  kidamnesia: 'Music112/v4/45/fb/81/45fb8153-21f0-8a66-ba39-4bbd66a12be0/191404116654.png',
  chunithm: 'Music112/v4/68/6d/08/686d0869-12fa-9a17-d7e2-9ae71f0199d5/859758778354_cover.jpg',
  frutiger: 'Music211/v4/a1/a2/70/a1a2707b-95de-295e-2ec9-082946d962d7/cover.jpg',
  worldsend: 'Music116/v4/cc/a6/b1/cca6b1aa-d061-109f-128a-8a65e17296dc/3617222111222_cover.png',
  sweetboy: 'Music221/v4/d0/06/1f/d0061f04-bcae-f9a1-8126-830c04fa32db/196871971188.jpg',
  everywhere: 'Music116/v4/82/a8/aa/82a8aa9e-9d14-b879-2b6b-36726f19c1dd/4066004663746_3000.jpg',
  darling: 'Music115/v4/5b/8b/4c/5b8b4cbe-1212-bc65-bbac-cc58761a88ce/859757385133_cover.jpg',
  bopcity: 'Music115/v4/b4/16/42/b4164221-b097-a89a-acf8-984ecc5a157c/075679904232.jpg',
  bends: 'Music126/v4/1b/a9/5c/1ba95cac-b245-d386-63fb-6b857aa9dce8/634904078065.png',
  digitaltwin: 'Music221/v4/6a/52/40/6a524023-3a3f-5d51-7886-d5a05bdbaed1/235492.jpg',
  xevel: 'Music112/v4/46/f0/2e/46f02ef9-4c6a-e38e-7f45-1ebf58f2079b/859758475529_cover.jpg',
  rave: 'Music211/v4/bf/86/66/bf8666ce-7119-3d49-96cb-d0c714432114/5034644981765.jpg',
  careless: 'Music115/v4/89/46/95/8946959a-e959-f22d-ced2-745feb799454/mzm.upagbaeg.jpg',
  alot: 'Music221/v4/c6/28/44/c6284485-1493-014e-7659-6fa2c0ffec38/886447489512.jpg',
  weeps: 'Music115/v4/fa/5b/89/fa5b898d-bad6-e053-4195-260e5c74f2bb/00602567725466.rgb.jpg',
  gig: 'Music221/v4/3e/76/b0/3e76b0e3-762b-2286-a019-8afb19cee541/886445635829.jpg',
  lucia: 'Music211/v4/0c/6b/15/0c6b15f5-38ad-fede-3a74-f88943572d15/4550758879695_cover.png',
  yamero: 'Music116/v4/89/87/02/8987028b-0532-19d4-8c91-3b8023458a84/859759438523_cover.jpg',
  inferno: 'Music125/v4/61/ef/a0/61efa0ed-bcc9-d063-3af8-4d0a4f630539/859756832058_cover.jpg',
  lujon: 'Music115/v4/a0/ae/54/a0ae545c-0064-db41-fb4e-f2cc9fb5bd39/886446409146.jpg',
  ashitaka: 'Music116/v4/79/3c/70/793c70c7-4bda-21c6-323a-11b76b025c18/23UMGIM37602.rgb.jpg',
  waltz: 'Music/2a/5a/22/mzi.ztjwabfb.jpg',
  caldwell: 'Music116/v4/90/b9/78/90b9782a-0693-bc3f-8b03-cb9a13f47e56/196626257369.jpg',
  feelgood: 'Music125/v4/1c/0f/81/1c0f818a-e458-dd84-6f1b-ccbdf5fe14d6/825646291045.jpg',
};

export const ARTISTS = [
  ['Radiohead', 3725, A.radiohead],
  ['Nujabes', 1750, A.nujabes],
  ['Pink Floyd', 1464, A.pinkfloyd],
  ['C418', 1446, A.c418],
  ['FKJ', 1443, A.fkj],
  ['Queen', 1339, A.queen],
  ['The Weeknd', 1305, A.weeknd],
  ['The Rah Band', 1139, A.rahband],
  ['Mild High Club', 1097, A.mildhighclub],
  ['The Beatles', 1030, A.beatles],
].map(([name, minutes, img], i) => ({ rank: i + 1, name, minutes, img }));

const song = (key, title, artist, plays, img) => {
  const c = catalog[key] || {};
  return { key, title, artist, plays, img, album: c.album, year: c.year, ms: c.ms, preview: c.preview, url: c.url, genre: c.genre, lufs: c.lufs };
};

export const SONGS = [
  song('s1', 'Aruarian Dance', 'Nujabes', 201, C.aruarian),
  song('s2', 'Fukashigi no TRUMPET', 'No Coffe No Laifu', 127, C.trumpet),
  song('s3', 'Just the Two of Us (feat. Bill Withers)', 'Grover Washington, Jr.', 126, C.justthetwo),
  song('s4', 'Messages from the Stars', 'The RAH Band', 125, C.messages),
  song('s5', 'De La Soul', 'Gareth Donkin', 121, C.delasoul),
  song('s6', 'PRIDE.', 'Kendrick Lamar', 117, C.pride),
  song('s7', 'Luv(sic)', 'Nujabes', 109, C.luvsic),
  song('s8', "Stayin' Alive", 'Bee Gees', 107, C.stayin),
  song('s9', 'Ylang Ylang', 'FKJ & ((( O )))', 106, C.ylang),
  song('s10', 'Heart to Heart', 'Mac DeMarco', 104, C.heart),
  song('s11', 'Comfortably Numb', 'Pink Floyd', 102, C.numb),
  song('s12', 'Homage', 'Mild High Club', 99, C.homage),
  song('s13', '100 Roses', 'FKJ', 97, C.ylang),
  song('s14', 'Out of My League', 'Fitz and The Tantrums', 97, C.league),
  song('s15', 'The Red Telephone', 'Love', 95, C.telephone),
  song('s16', 'Hotel California', 'Eagles', 94, C.hotel),
].map((s, i) => ({ ...s, rank: i + 1 }));

export const ALBUMS = [
  ['Blank Project', 'AetherealDream', 34, C.blank],
  ['Arcaea Sound Collection: Memories of Conflict', 'Various Artists', 31, C.arcaea],
  ['Bizet: Carmen Suites & L’Arlésienne Suites', 'Philharmonia Cassovia & Alfred Walter', 23, C.bizet],
  ['LeaF Music 2011~2024 (Short Version)', 'LeaF', 19, C.leaf],
  ['XSCAPE (Deluxe)', 'Michael Jackson', 18, C.xscape],
  ['KID A MNESIA', 'Radiohead', 17, C.kidamnesia],
  ['Chunithm New Original Sound Track', 'Various Artists', 14, C.chunithm],
  ['Frutiger Aero Remixes', 'Secret Potion, Lofi Beats To Chill Study Sleep & Nostalgiacore', 11, C.frutiger],
].map(([title, artist, minutes, img], i) => ({ rank: i + 1, title, artist, minutes, img }));

const S = Object.fromEntries(SONGS.map((s) => [s.key, s]));
const msong = (key, title, artist, img) => {
  const c = catalog[key] || {};
  return { key, title, artist: artist || c.artist, img, album: c.album, year: c.year, ms: c.ms, preview: c.preview, url: c.url, lufs: c.lufs };
};

export const MONTHS = [
  { en: 'January', short: 'JAN', zh: '一月', song: S.s1, artist: ['Nujabes', A.nujabes], album: ['World’s End Loneliness (Full Ver.)', 'D-D-Dice', C.worldsend] },
  { en: 'February', short: 'FEB', zh: '二月', song: msong('m2', 'Sonnenkind (MÖWE Remix)', 'MÖWE & Charlie Boulala', C.sonnenkind), artist: ['The Weeknd', A.weeknd], album: ['Sweet Boy', 'Malcolm Todd', C.sweetboy] },
  { en: 'March', short: 'MAR', zh: '三月', song: msong('m3', 'i walk this earth all by myself', 'EKKSTACY', C.iwalk), artist: ['The Caretaker', A.caretaker], album: ['Everywhere at the End of Time (Stage 1)', 'The Caretaker', C.everywhere] },
  { en: 'April', short: 'APR', zh: '四月', song: msong('m4', 'I’m Waiting (Radio Edit)', 'Stage Rockers', C.waiting), artist: ['The Caretaker', A.caretaker], album: ['Darling Syndrome', 'Kairiki Bear', C.darling] },
  { en: 'May', short: 'MAY', zh: '五月', song: msong('m5', 'Shootout', 'Izzamuzzic & Julien Marchal', C.shootout), artist: ['C418', A.c418], album: ['Bop City', 'Terror Jr', C.bopcity] },
  { en: 'June', short: 'JUN', zh: '六月', song: msong('m6', 'Chicago', 'Michael Jackson', C.xscape), artist: ['Michael Jackson', A.mj], album: ['Blank Project', 'AetherealDream', C.blank] },
  { en: 'July', short: 'JUL', zh: '七月', song: S.s5, artist: ['Joe Hisaishi', A.hisaishi], album: ['Frutiger Aero Remixes', 'Secret Potion & others', C.frutiger] },
  { en: 'August', short: 'AUG', zh: '八月', song: msong('m8', 'Nude', 'Radiohead', C.nude), artist: ['Radiohead', A.radiohead], album: ['The Bends', 'Radiohead', C.bends] },
  { en: 'September', short: 'SEP', zh: '九月', song: S.s1, artist: ['Radiohead', A.radiohead], album: ['「Digital Twin」', 'BLKSMIITH', C.digitaltwin] },
  { en: 'October', short: 'OCT', zh: '十月', song: msong('m10', 'Align', 'Zachary Berns', C.align), artist: ['Zachary Berns', A.berns], album: ['Bizet: Carmen & L’Arlésienne Suites', 'Philharmonia Cassovia & Alfred Walter', C.bizet] },
  { en: 'November', short: 'NOV', zh: '十一月', song: S.s1, artist: null, album: null },
];

// Chronological. kind: m = minutes listened, s = songs played, a = artists played.
export const MILESTONES = [
  { n: 2500, kind: 'm', date: 'January 15', zh: '1 月 15 日', day: 15 },
  { n: 5000, kind: 'm', date: 'January 15', zh: '1 月 15 日', day: 15 },
  { n: 7500, kind: 'm', date: 'January 22', zh: '1 月 22 日', day: 22 },
  { n: 10000, kind: 'm', date: 'January 22', zh: '1 月 22 日', day: 22 },
  { n: 1000, kind: 's', date: 'February 5', zh: '2 月 5 日', day: 36 },
  { n: 25000, kind: 'm', date: 'February 26', zh: '2 月 26 日', day: 57 },
  { n: 50000, kind: 'm', date: 'May 7', zh: '5 月 7 日', day: 127 },
  { n: 1000, kind: 'a', date: 'May 31', zh: '5 月 31 日', day: 151 },
  { n: 2500, kind: 's', date: 'September 17', zh: '9 月 17 日', day: 260 },
  { n: 100000, kind: 'm', date: 'October 8', zh: '10 月 8 日', day: 281 },
];
export const KIND = {
  m: { en: 'minutes listened', zh: '分钟聆听', unit: 'MINUTES' },
  s: { en: 'songs played', zh: '首歌曲', unit: 'SONGS' },
  a: { en: 'artists played', zh: '位艺术家', unit: 'ARTISTS' },
};

export const PLAYLISTS = [
  ['MV', 25630], ['Chilling in the sun', 21285], ['DC', 10255], ['JCO', 6259], ['iraDor', 5997],
  ['GDD', 5798], ['𝓣𝓱𝓮 𝓔𝓵𝓮𝓿𝓮𝓷𝓽𝓱 𝓗𝓸𝓾𝓻', 5131], ['Rock', 5111], ['A.P', 3900], ['J.P.R.V', 3192],
].map(([name, minutes], i) => ({ rank: i + 1, name, minutes }));

export const STATIONS = [
  ['Align Station', 318], ['Discovery Station', 208], ['Just the Two of Us Station', 196], ['Focus', 190],
  ['Feeling Blue', 137], ['Goodnight, Wherever You Are Station', 98], ['Weightless Station', 86],
  ['Lujon Station', 60], ['Rave Machine (VIP) Station', 60], ['Oh, You Crazy Moon Station', 56],
].map(([name, minutes], i) => ({ rank: i + 1, name, minutes }));

// Genre Studies: eight sleeves, three songs each, chosen by the owner (December 2026). A song that is also in Heavy
// Rotation keeps that entry; the rest are catalogue entries g1…g15 (run tools/loudness.py after adding one).
const gsong = (key, img) => {
  const c = catalog[key];
  return { key, title: c.title, artist: c.artist, img, album: c.album, year: c.year, ms: c.ms, preview: c.preview, url: c.url, genre: c.genre, lufs: c.lufs };
};
export const GENRES = [
  ['Alternative', [S.s10, S.s12, S.s14]],
  ['Electronic', [gsong('g1', C.xevel), gsong('g2', C.arcaea), gsong('g3', C.rave)]],
  ['Pop', [S.s8, gsong('g15', C.feelgood), gsong('g4', C.careless)]],
  ['Hip-Hop', [S.s6, S.s7, gsong('g5', C.alot)]],
  ['Jazz', [S.s3, S.s4, gsong('g14', C.caldwell)]],
  ['Rock', [gsong('g6', C.weeps), gsong('g7', C.gig), S.s16]],
  ['Denpa', [gsong('g8', C.lucia), gsong('g9', C.yamero), gsong('g10', C.inferno)]],
  ['Orchestral', [gsong('g11', C.lujon), gsong('g12', C.ashitaka), gsong('g13', C.waltz)]],
].map(([name, songs]) => ({ name, songs }));

export const LAST_YEAR = {
  artist: { then: ['FKJ', 1686], now: ['Radiohead', 3725], unit: 'minutes' },
  song: { then: ['Brother', 84], now: ['Aruarian Dance', 201], unit: 'plays' },
  album: { then: ['3d Mic to Brain Tingles to Knock out Insomnia', 161], now: ['Blank Project', 34], unit: 'minutes' },
};

// What the audio guide plays for an artist (h1…h12, in Helix order) or a Long Player (l1…l8, in wall order):
// the best-known song, which the owner asked for. Replay itself does not name these songs.
export const guideTrack = (key) => {
  const c = catalog[key];
  return c?.preview ? { key, title: c.title, artist: c.artist, album: c.album, year: c.year, ms: c.ms, preview: c.preview, url: c.url, lufs: c.lufs } : null;
};

export const fmt = (n) => n.toLocaleString('en-US');
export const dur = (ms) => {
  if (!ms) return '';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const hours = (minutes) => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return `${h} h ${String(m).padStart(2, '0')} min`;
};
export const amUrl = (q) => `https://music.apple.com/us/search?term=${encodeURIComponent(q)}`;
