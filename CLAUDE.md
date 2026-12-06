# Replay 2026 gallery — working notes for Claude

## Direct mode: how the owner directs the design

The owner designs; Claude does the implementation. They direct through **Direct mode**, a dev-only panel:

```bash
npm run direct     # vite dev server, opens /?direct
```

- **N** — pin mode: click anything, type a note. Saved to `direction/notes.json` with a screenshot in `direction/shots/NNN.jpg` (3D layer only, red crosshair = where they clicked), the room, item, scroll position, camera pose and the cover under the click (`target`).
- **C** — free camera (orbit / pan / zoom). "Use free-camera view for this room" writes the shot into `src/tune.json` → `rooms[<room index>].camera`. Room 1 (helix) drives its own camera and can't be framed this way.
- **M** — Move tool: click any block of text or interface, drag it, `[` `]` resize, arrows nudge, Delete hides, `0` or the “Reset position” button on the block puts it back. **⌘Z** (or “Undo last move, edit or reset” in the panel) steps back through Move and Text changes and through “Reset this group” on a slider folder. A wrapper with no box of its own (`.almanac` and the month ticks on wide screens, whose children are placed one by one) is never moved itself: the tool picks the child under the pointer, because a `translate` on the wrapper would re-place every child inside it. Saved to `tune.layout` (selector → offset in vw/vh, scale, hidden) and applied by `src/layout.js`, which ships.
- **T** — Text tool: click any words to rewrite them (`*word*` is italics, a new line is a line break) and set size, typeface, weight and slant; drag to move. Saved to `tune.text` and applied by `src/layout.js`. Words filled in from the Replay data (`[data-f]`) keep their content; only their look can change. When the owner has settled a rewrite, fold it into `index.html` and remove the entry.
- Sliders, switches and colours are generated from `src/direct/schema.js`. Defaults live in `src/tune.js` (`DEFAULTS`); `src/tune.json` holds what the owner changed and is merged over them. Both ship in the build.
- **R** — ring editor for the entrance: click a ring, drag sideways to turn it, up/down to open or flatten it, scroll to resize. Each ring also has its own sliders (size, open, turn, speed, share of covers, cover size), plus add / copy / remove and starting shapes. Rings live in `tune.entrance.rings`; `src/orbit.js` keeps covers from touching whatever the settings, so don't bypass `buildRings`.
- **H** hides the panel, **Esc** leaves a mode.

Code: `src/direct/` (panel, schema, move tool), `tools/direct-server.js` (Vite middleware under `/__direct`, `apply: 'serve'`), hook at the end of `boot()` in `src/main.js`. None of it is in `npm run build` output — keep it that way (`grep -rlE "direct-panel|__direct|tweakpane" dist` must find nothing).

## How the scene is put together

- `src/look.js` — lens pass (bloom, vignette, colour fringe) and the studio lights that records reflect. The canvas is transparent over the page; the last pass keeps alpha correct, so don't add passes that write alpha.
- `src/record.js` — the 3D record (vinyl and the metal award pressings). `src/orbit.js` — the entrance rings; its maths guarantees cards never intersect, so keep card size tied to `ring.size`.
- The Long Players room is lit by maps baked in Blender: `tools/blender/bake_gallery_bay.py` → `public/light/*.png` (red = lamp, green = bounce off the sleeve, blue = occlusion). Re-bake with `/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/bake_gallery_bay.py -- public/light` (about 2.5 minutes).
- Anything that adds light (glow floors, reflections, bloom) must also write alpha at least as large as its brightest channel. Browsers discard colour brighter than its own alpha, which shows up as a dark hole in the glow.
- Month by Month is a record player seen close, from the owner's own sketch (`buildTurntable` in `src/scene.js`; the model is `makePlayer` in `src/player.js`, in record radii, and its `makeArm` is also the arm over the closing pressing). The month's cover is the record's label (`labelLayout`), the arm plays one track a month, and the record always turns: slowly by itself (`months.spin`, the owner asked for this), at `months.playSpin` while a preview plays (33⅓ unless they change it), and once more per month scrolled. On wide screens the whole player is in the picture (plinth edges, buttons, pitch knob, lit floor round it): the owner could not read a closer crop as a record player, so do not zoom in until the plinth runs off the screen. It is dark on a dark page, so it is set off with light, never by changing its colours. The deck is never faded: it rides the scroll in from below and out over the top in one opaque piece (`deckIn` in `frameMonths`), because a half-transparent model shows its insides. On wide screens the page's own text is set on the deck: `layDeck()` in `src/main.js` reads `gallery.deckMap()` every frame, lays `.almanac__main` on the vinyl with a `matrix3d` and places the month ticks beside the dial engraved in the plinth; on phones (`gallery.tall`) the words stay under the deck. Keep that text as real page elements, not textures. The owner wants models finished, not blocked out: eased edges, turned and knurled surfaces, printed markings, contact shadows. Replay gives no minutes per month, so nothing in this room may claim them.
- Certified is a ring of records on a glass stage with mirrored twins (`buildStage`); Where the Minutes Went is ten instanced stacks of sleeves (`buildStacks`), spaced so they cannot touch.
- Every room's `.stage` (and the pinned genre spread) is `position: fixed` and placed from `sync()` in `src/main.js` with `--y`. Never hold page text in place by counter-moving an element that scrolls: the browser rounds its own scroll position, the two disagree by a fraction of a pixel, and the text shakes.
- There is no left / right arrow-key navigation; the owner had it removed.
- Artist Helix: sleeves almost touch on the coil, so anything that slides one along it (as the old arrival did) cuts it through its neighbour. They arrive in place (`pose` in `src/album-path.js`).
- Scrolling: Lenis smooths wheel and trackpad input and is advanced inside `frame()` in `src/main.js`, before the scene reads the page position. Use `scrollNow()`, `jumpTo()` and `glideTo()` there, never `window.scrollTo` / `scrollY` directly, or the page and the 3D layer fall out of step.
- Start-up: `gallery.warmUp()` compiles every shader and uploads every texture behind the loading screen. Anything added to the scene later must exist before `warmUp()` runs, or its room will stall the first time it appears.
- Sound (`src/main.js`): one `Audio` element through a gain node. Every change of loudness goes through `fade()`; never `audio.pause()` or swap `audio.src` on a song that is sounding (use `hush()` / `play()`), or it clicks. The Audio guide plays the song of the exhibit in front of the visitor (`guideSong()`). Artists and Long Players play their best-known song, which the owner asked for: `h1`…`h12` and `l1`…`l8` in `src/catalog.json`, in Helix and wall order, so re-key them if either list is reordered. Where an exhibit has none, the music carries on, then Heavy Rotation plays in order (`nextInRotation()`); it must never fall silent or leave a paused pill behind just because the room has no song. A preview never stops by itself, which the owner asked for: at its end it goes round again (`finishClip()`), and only where the guide is on and the exhibit has no song does it hand on to the next. Apple's previews are 30-second clips cut from the middle of each song (all 43 measured), so the true beginning of a song is not in any file; do not promise it without a different audio source.
- Don't write CSS custom properties on `body` every frame (`--tone`, `--lv`): each write restyles the whole page. They are throttled in `paintTone()` and `hear()`.
- In dev, `window.__gallery` is the scene (`__gallery.tune` is live).

### When the owner says "do my notes" / "check my notes"

1. Read `direction/notes.json`; work on notes with `"status": "open"`, oldest first.
2. Look at each note's `shot` image. To see the live view (including page text), open `http://127.0.0.1:<port>/?direct&note=<id>` in the browser pane; it jumps to that note's scroll position and camera.
3. Make the change. If a request is ambiguous, ask rather than guess. Treat `src/tune.json` values they set as deliberate.
4. When a note is finished, **delete it** from `direction/notes.json` and delete its screenshot in `direction/shots/`; the owner asked for completed notes to clear automatically. Say what changed in the chat reply instead. Only when you need their answer, keep the note with `"status": "question"` and a short `"reply"` (the panel shows it under the note). The dev server also drops any note marked `"done"` when the panel loads.
5. Check the result in the browser pane before reporting back.
6. After finishing the newest note, commit and push the branch to GitHub (the owner asked for this as the standing routine). Don't merge into `main` unless they say so: `main` is what publishes the live site.

To add a new control: add its default to `DEFAULTS` in `src/tune.js`, read it via `this.tune` in `scene.js` (or `applyPageTune()` in `main.js` for page-level things), and add a row to `src/direct/schema.js`.
