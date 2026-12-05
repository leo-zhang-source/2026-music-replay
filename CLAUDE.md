# Replay 2026 gallery — working notes for Claude

## Direct mode: how the owner directs the design

The owner designs; Claude does the implementation. They direct through **Direct mode**, a dev-only panel:

```bash
npm run direct     # vite dev server, opens /?direct
```

- **N** — pin mode: click anything, type a note. Saved to `direction/notes.json` with a screenshot in `direction/shots/NNN.jpg` (3D layer only, red crosshair = where they clicked), the room, item, scroll position, camera pose and the cover under the click (`target`).
- **C** — free camera (orbit / pan / zoom). "Use free-camera view for this room" writes the shot into `src/tune.json` → `rooms[<room index>].camera`. Rooms 1 (helix) and 4 (corridor) drive their own camera and can't be framed this way.
- Sliders (Entrance, Album wall, Camera feel) write `src/tune.json` live; `scene.js` reads it and it ships in the build.
- **H** hides the panel, **Esc** leaves a mode.

Code: `src/direct/` (panel), `tools/direct-server.js` (Vite middleware under `/__direct`, `apply: 'serve'`), hook at the end of `boot()` in `src/main.js`. None of it is in `npm run build` output — keep it that way.

### When the owner says "do my notes" / "check my notes"

1. Read `direction/notes.json`; work on notes with `"status": "open"`, oldest first.
2. Look at each note's `shot` image. To see the live view (including page text), open `http://127.0.0.1:<port>/?direct&note=<id>` in the browser pane; it jumps to that note's scroll position and camera.
3. Make the change. If a request is ambiguous, ask rather than guess. Treat `src/tune.json` values they set as deliberate.
4. Set the note's `status` to `"done"` (or `"question"`) and add a short `"reply"` saying what changed. Don't delete notes; the owner deletes them in the panel.
5. Check the result in the browser pane before reporting back.

To add a new slider: put the value in `src/tune.json`, read it via `this.tune` in `scene.js`, and add a binding in `src/direct/direct.js`.
