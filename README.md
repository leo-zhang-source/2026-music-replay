# Replay 2026 — A Year in Sound

**[进入在线展览 · Visit the exhibition](https://leo-zhang-source.github.io/replay-2026-gallery/)**

[独立曲风展厅 · Genre Studies](https://leo-zhang-source.github.io/replay-2026-gallery/genres/) · [黑胶封套版 · Vinyl edition](https://leo-zhang-source.github.io/replay-2026-gallery/vinyl/)

A year of listening, hung as an exhibition. An interactive 3D site built from one Apple Music Replay: ten artists, sixteen songs, eight albums, eleven months and ten milestones.

## Rooms

| Room | What it shows |
| --- | --- |
| Entrance | Every cover orbiting a record; drag to turn |
| The Residents | Top artists on a turning ring, with a level meter sized by minutes |
| Heavy Rotation | Top songs as a crate of sleeves, with 30-second previews |
| The Long Players | Top albums on a lit, curved gallery wall |
| Month by Month | A corridor of months lined with staves |
| Certified | Ten milestones as ten different pressings |
| Where the Minutes Went | Playlists, stations and genres |
| Since Last Year | 2025 against 2026 |
| Exit | The whole collection pressed into one record |

Click any cover to look closer. Use the left and right arrow keys to step through a room. Turn on the audio guide to hear each song as you reach it.

## Run it

```bash
npm install
npm run dev
```

Build a static copy into `dist/`:

```bash
npm run build
```

## Where things live

- `src/data.js` — the Replay data (artists, songs, albums, months, milestones)
- `src/catalog.json` — track details and preview links from the iTunes catalogue
- `src/scene.js` — the 3D scene and how each room is hung
- `src/main.js` — scrolling, labels, audio
- `src/shaders.js`, `src/style.css` — materials and styling

## Notes

Covers and previews load from Apple's servers at run time, so the site needs a connection. Artwork belongs to its artists and labels. This is an unofficial, private project and is not affiliated with Apple.
