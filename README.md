# Replay 2026 — A Year in Sound

**Leo Zhang’s 2026 Apple Music Replay, hung as an exhibition**

I played Nujabes’ *Aruarian Dance* 201 times in 2026. It opens January on the record player that carries the exhibition through to November. Across nine rooms, one real Replay becomes a record collection you can turn, browse and hear: twelve artists, sixteen songs, eight albums, eleven months, ten milestones and eight genres.

**[Enter the exhibition · 进入展览](https://leozhang8654.github.io/2026-music-replay/)**　·　[Explore the vinyl edition · 黑胶版](https://leozhang8654.github.io/2026-music-replay/vinyl/)

[![Exhibition entrance with album sleeves orbiting a vinyl record](docs/prologue.jpg)](https://leozhang8654.github.io/2026-music-replay/)

## The rooms

| | Room | What you’ll find |
| --- | --- | --- |
| | [Prologue](https://leozhang8654.github.io/2026-music-replay/#room-overture) | Rings of album sleeves orbiting a record. *A year measured not in days, but in sound.* |
| 01 | [Artists](https://leozhang8654.github.io/2026-music-replay/#room-artists) | A spiral of artist portraits, in order of listening time. |
| 02 | [Top Songs](https://leozhang8654.github.io/2026-music-replay/#room-songs) | A crate of singles. Draw a sleeve out to see its play count and hear it. |
| 03 | [Top Albums](https://leozhang8654.github.io/2026-music-replay/#room-albums) | Eight albums on a wall, each under its own lamp. |
| 04 | [Month by Month](https://leozhang8654.github.io/2026-music-replay/#room-months) | A record player seen close. Each month’s cover is the label, and the arm plays that month’s song. |
| 05 | [Listening Milestones](https://leozhang8654.github.io/2026-music-replay/#room-milestones) | Ten metal pressings on a glass stage, one for each milestone. |
| 06 | [Top Playlists](https://leozhang8654.github.io/2026-music-replay/#room-ledger) | Ten playlists measured as stacks of sleeves. |
| 07 | [Genre Studies](https://leozhang8654.github.io/2026-music-replay/#room-genres) | Eight original sleeve designs, each with three chosen songs; scrolling turns the stack. |
| 08 | [Epilogue](https://leozhang8654.github.io/2026-music-replay/#room-finale) | *The year ends. The record keeps turning.* |

[![The record player in Month by Month, with January's song on the label](docs/month-by-month.jpg)](https://leozhang8654.github.io/2026-music-replay/#room-months)

[Top Albums](docs/top-albums.jpg) · [Listening Milestones](docs/milestones.jpg) · [The vinyl edition](docs/vinyl-edition.jpg)

## Visiting

- **Sound.** The **Audio guide** in the top corner starts off; switch it on and the exhibit in front of you plays its song. Previews are Apple’s 30-second clips, each played at the same loudness and looping until you move on.
- **Getting around.** Scroll to walk through the rooms in order, or open the **Room index** to go straight to one. Select a cover to see its details.
- **On a phone.** Turn it sideways for the full layout (upright still works). Add the page to your Home Screen to open it full screen.
- **Without WebGL**, a lighter gallery shows the same rankings and details. With reduced motion turned on, the page scrolls without smoothing or settling.

## Run it locally

Built with [Three.js](https://threejs.org/), [Lenis](https://lenis.darkroom.engineering/) and [Vite](https://vite.dev/). Needs Node 18 or later.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server for the exhibition (http://127.0.0.1:5173). |
| `npm run direct` | The same, with the Direct panel open (`/?direct`): notes, free camera, move and text tools, ring editor and every tuning slider. Development only, never in the build. |
| `npm run dev:vinyl` | Development server for the vinyl edition. |
| `npm run build` | Builds the exhibition and the vinyl edition into `dist/` (the vinyl edition into `dist/vinyl/`). |
| `npm run preview` | Serves the production build locally. |
| `npm run publish` | Builds and pushes `dist/` to the `gh-pages` branch, which GitHub Pages serves. Run it from a clean `main`. |

### Upkeep scripts

| Script | When to run it |
| --- | --- |
| `python3 tools/thumbs.py` | After adding or replacing a cover or portrait: makes the 160 px thumbnails and 640 px phone copies (needs Pillow). |
| `python3 tools/loudness.py` | After adding a song or changing a preview address: measures each clip’s loudness (needs `ffmpeg`; `--all` measures every clip again). |
| `/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/bake_gallery_bay.py -- public/light` | Re-bakes the Top Albums lighting maps (about 2.5 minutes). |

## How it’s put together

```
index.html            the exhibition: rooms, headings and page text
src/
  main.js             start-up, scrolling, room changes, sound and the audio guide
  scene.js            the 3D scene and each room's camera and models
  record.js           records and the metal award pressings
  player.js           the record player in Month by Month
  orbit.js            the entrance rings (cards never touch)
  look.js             lens pass and studio lighting
  genres.js           Genre Studies
  data.js             the Replay: artists, songs, albums, months, milestones
  catalog.json        track details, preview addresses, measured loudness
  tokens.css          type scale, spacing, surfaces and timings
  tune.js / tune.json tuning defaults / the owner's settings
  direct/             the Direct panel (development only)
public/
  art/                covers and portraits (full size, 640/ for phones, thumb/)
  light/              baked lighting for Top Albums
  type/               fonts and their licences
vinyl/                the vinyl edition, a separate entry point
genres/               short link that opens Genre Studies
tools/                Direct-mode server, publish script, upkeep scripts
```

Working notes for the scene, the copy and the design rules are in [CLAUDE.md](CLAUDE.md); the product brief is in [PRODUCT.md](PRODUCT.md).

## Publishing

Work happens on a branch. To update the live site, merge into `main`, then run `npm run publish` from `main`.

## Credits

An independent exhibition by Leo Zhang, built from Leo’s own Apple Music Replay. Every number on the page comes from that Replay. Artwork belongs to its artists and labels; audio previews stream from Apple. Not affiliated with Apple.

Type: Bodoni Moda, Mona Sans and Geist Mono, under the SIL Open Font License ([licences](public/type/)).
