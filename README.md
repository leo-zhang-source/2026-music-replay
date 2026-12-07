# Replay 2026 — A Year in Sound

**[进入在线展览 · Visit the exhibition](https://leo-zhang-source.github.io/replay-2026-gallery/)**

[01 艺人螺旋厅 · Artist Helix](https://leo-zhang-source.github.io/replay-2026-gallery/#room-artists) · [03 专辑墙 · The Long Players](https://leo-zhang-source.github.io/replay-2026-gallery/#room-albums) · [07 曲风展厅 · Genre Studies](https://leo-zhang-source.github.io/replay-2026-gallery/#room-genres) · [黑胶封套版 · Vinyl edition](https://leo-zhang-source.github.io/replay-2026-gallery/vinyl/)

这个仓库同时维护主展览和黑胶版。主展览的源码在 `src/`，黑胶版在 `vinyl/`。推送到 `main` 后，GitHub 会自动构建并发布两个版本。

A year of listening, hung as an exhibition. An interactive 3D site built from one Apple Music Replay: twelve artists, sixteen songs, eight albums, eleven months and ten milestones.

![Replay 2026 exhibition entrance](docs/gallery.jpg)

[专辑墙实景 · LeaF](docs/album-wall.jpg) · [里程碑实景 · 10,000 分钟](docs/certified.jpg)

## Rooms

| Room | What it shows |
| --- | --- |
| Entrance | Every cover orbiting a record; drag to turn |
| Artist Helix | The twelve most-played artists, their sleeves coiled around the entrance record in ranked order |
| Heavy Rotation | Top songs as a crate of sleeves, with 30-second previews |
| The Long Players | Eight albums hung under spotlights, in order of listening time |
| Month by Month | A record player seen close: each month's top song is the record's label, and the arm plays one track a month |
| Certified | Ten milestones as ten different pressings on a glass stage |
| Where the Minutes Went | Listening time by playlist, as ten stacks of sleeves |
| Genre Studies | Five original sleeve prints with songs from my most-played genres |
| Exit | The whole collection pressed into one record |

Drag the entrance orbit, then scroll through the nine rooms. The room index opens any gallery directly. Select a cover or its title to inspect it. Use Previous and Next or the room markings to choose an exhibit. The loading screen ends on a Start button, and the audio guide starts with it: it plays the song of whatever exhibit is in front of you, and its switch is at the top right. A paused preview resumes from the same position.

The entrance identifies this as Leo Zhang’s personal 2026 Apple Music Replay. Genre Studies is room 07, between the listening-time ledger and the exit. Scroll into the room or choose it in the index. Scroll through five sleeves in order, or use the ranked choices and Previous/Next controls. Each of the five ranked genres has an original sleeve print and previews from the ranked songs tagged with that genre in the Apple catalogue. The album wall uses focused spotlights, and Certified stands its pressings on a mirrored stage in a dark room. The closing sleeves rotate on a common plane with a separate record surface and tonearm.

## Run it

```bash
npm install
npm run dev
```

Use `npm run dev:vinyl` to open the vinyl edition locally. Build both editions into `dist/` with one command.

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

Catalogue artwork and the original Mona Sans, Bodoni Moda and Geist Mono typefaces are served with the site. Only audio previews stream from Apple. Visitors without WebGL can browse a lighter gallery with the same rankings and detail panels. Artwork belongs to its artists and labels. Font licences are in public/type. This independent exhibition is not affiliated with Apple.
