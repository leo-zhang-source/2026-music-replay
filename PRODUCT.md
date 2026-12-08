# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anyone who finds it: people arriving from GitHub or a shared link, on a phone or a computer, who may know nothing about the owner. They come without a task. They look around, listen, and leave when they have seen enough.

## Product Purpose

Replay 2026 — A Year in Sound is Leo Zhang's personal 2026 Apple Music Replay, hung as an exhibition. It has two jobs, both confirmed by the owner:

- **Show the year in music.** A visitor leaves knowing what was listened to, and has heard some of it.
- **Show the owner's design craft.** The site itself is the work, and it should hold up to close inspection.

## Positioning

It is built from one real Replay, not from sample data: twelve artists, sixteen songs, eight albums, eleven months, ten milestones and eight genres with three songs each. The year is walked through as nine rooms of physical objects (sleeves, records, a record player, pressings), and the music plays as the visitor moves.

## Operating Context

- A public site on GitHub Pages. Pushing `main` publishes it; work happens on a branch.
- The loading screen opens by itself. The audio guide starts off; a note on the entrance points to its switch, and the first click on it lets the browser play sound.
- The visitor scrolls through the rooms in order or opens one from the room index. Selecting a cover opens its details.
- A second edition, the vinyl edition, lives in `vinyl/` and is built and published with the main one.
- The owner designs; Claude implements. The owner directs through Direct mode (see `CLAUDE.md`).

## Capabilities and Constraints

- Only audio previews stream from Apple. They are 30-second clips cut from the middle of each song, so the true start of a song is not available.
- Replay gives no minutes per month. Nothing in Month by Month may claim them.
- Visitors without WebGL get a lighter gallery with the same rankings and detail panels.
- There is no left / right arrow-key navigation; the owner had it removed.
- The exhibition is independent and not affiliated with Apple. Artwork belongs to its artists and labels.
- Undecided: whether the rooms are meant to be reused for a later year's Replay.

## Brand Commitments

- The name: Replay 2026 — A Year in Sound.
- The entrance says whose Replay this is.

## Evidence on Hand

- `src/data.js`: the Replay data (artists, songs, albums, months, milestones).
- `src/catalog.json`: track details, preview addresses and measured loudness.
- `docs/prologue.jpg`, `docs/top-albums.jpg`, `docs/month-by-month.jpg`, `docs/milestones.jpg`, `docs/vinyl-edition.jpg`, `public/share.jpg`: pictures of the finished rooms.
- Not on hand, and not to be invented: minutes per month, full-length audio, any figure Replay did not report.

## Product Principles

1. **Only what the Replay says.** Every number and ranking on the page comes from the data.
2. **A stranger needs no introduction.** Each room explains itself to someone who has never heard of the owner or the music.
3. **The music is heard, not only listed.** The exhibit in front of the visitor is the one that plays, and the rooms never fall silent by accident.
4. **Finished, not blocked out.** Every model and every piece of text is carried to the level where it survives a close look.
5. **The owner's decisions stand.** What the owner has set or asked for is deliberate and is not undone without being asked.
