# Replay 2026 · A Year in Sound

An independent listening exhibition for Leo Zhang’s Apple Music Replay, captured on 2 December 2026. The archive holds ten ranked artists, sixteen tracks, eight albums and eleven monthly snapshots.

![The entrance to Replay 2026](docs/preview.jpg)

[Mobile preview](docs/preview-mobile.jpg)

## Visit the exhibition

Turn the original *Resonance* sleeve by dragging, using the arrow keys or choosing **Flip sleeve**. Its reverse carries the sixteen-track listing. **Home** returns the pressing to its starting angle. Native scrolling and the exhibition index lead to each room.

- **The residents** features a concert photograph and a contact sheet of the ten artists.
- **Heavy rotation** lets visitors select a track, inspect its release and listen to up to 30 seconds. The audio guide is opt-in.
- **Long players** is a perspective sleeve rack. Swipe, use the arrow buttons or focus the centre sleeve and use the keyboard. Open the selected cover for its listening label.
- **Month by month** pairs each monthly selection with its 2026 calendar. Marked dates open the matching milestone. November contains a top song only.
- **On the record**, **In the mix** and **Since last year** show the ten recorded milestones, the playlist/station/genre rankings and the 2025–2026 comparison.

## Run locally

Use a Node.js version supported by Vite 6.

```sh
npm ci
npm run dev
```

For the deployable static site and a production preview, run:

```sh
npm run build
npm run preview
```

## Source and artwork

The Replay snapshot is in `src/data.js`. Release metadata and Apple preview addresses are in `src/catalog.json`. Images, fonts and the original pressing are included locally. Only streaming previews and links to Apple Music require Apple’s servers. The site does not request access to an Apple Music account.

`src/pressing.js` handles pointer, touch and keyboard input. `src/scene.js` and `src/shaders.js` render the jacket and grooved record. Browsers without WebGL can still turn both printed sides using CSS. Reduced-motion settings disable inertia and automatic movement.

Catalogue artwork belongs to the artists and labels. [Concert photograph and licence](public/art/photography.txt). The Instrument type families are bundled under their [Sans](public/fonts/OFL-Instrument-Sans.txt) and [Serif](public/fonts/OFL-Instrument-Serif.txt) licences.
