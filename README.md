# 2026 Music Replay

**An interactive record exhibition by Leo Zhang**

I played Nujabes’ *Aruarian Dance* 201 times in 2026. It opens the January selection on the same virtual turntable that carries the exhibition through November. Across nine rooms, my Apple Music Replay takes the shape of a record collection you can turn, browse and hear.

**[Enter the exhibition · 进入展览](https://leo-zhang-source.github.io/2026-music-replay/)**　·　[Explore the vinyl edition · 黑胶版](https://leo-zhang-source.github.io/2026-music-replay/vinyl/)

[![Exhibition entrance with album sleeves orbiting a vinyl record](docs/gallery.jpg)](https://leo-zhang-source.github.io/2026-music-replay/)

## Inside the exhibition

| Gallery | Visitor experience |
| --- | --- |
| [Artists](https://leo-zhang-source.github.io/2026-music-replay/#room-artists) | Follow a spiral of artist sleeves, ordered by listening time. |
| [Songs](https://leo-zhang-source.github.io/2026-music-replay/#room-songs) | Flip through the singles crate. Select a sleeve to see its play count and hear a preview where available. |
| [Albums](https://leo-zhang-source.github.io/2026-music-replay/#room-albums) | Browse eight albums under individual spotlights, from *Blank Project* to *Frutiger Aero Remixes*. |
| Month by Month | Turn the record to move from January to November. Each label reveals that month’s most-played song. |
| Listening Milestones & Top Playlists | See listening milestones cast as vinyl pressings and playlist hours measured in stacks of sleeves. |
| [Genre Studies](https://leo-zhang-source.github.io/2026-music-replay/#room-genres) | Explore eight original sleeve designs, each paired with three handpicked tracks. |

Switch on the **Audio guide** to hear the exhibit in focus, or use the **Room index** to jump straight to a collection. A lighter gallery keeps the rankings and exhibit details available on devices without WebGL.

[View the album wall](docs/album-wall.jpg) · [View a milestone pressing](docs/certified.jpg)

## Run locally

Built with Three.js, Lenis and Vite. From the repository root, run:

```sh
npm install
npm run dev
```

| Command | Result |
| --- | --- |
| `npm run dev:vinyl` | Open a development server for the vinyl edition. |
| `npm run build` | Build the main exhibition and vinyl edition into `dist/`. |
| `npm run preview` | Preview the production build locally. |

The main exhibition lives in [src/](src/), with [Replay data](src/data.js) and a [track catalogue](src/catalog.json). The [vinyl edition](vinyl/) has its own entry point.

## Credits

An independent exhibition by Leo Zhang, based on his personal Apple Music Replay. Artwork belongs to the respective artists and labels. Audio previews stream from Apple. The exhibition has no affiliation with Apple. [Font licences](public/type/)
