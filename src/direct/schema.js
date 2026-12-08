// What the Direct panel shows. Each row: [path in tune, label, min, max, step]
// for a slider, [path, label] for a switch (boolean default) or a colour
// (default written as #rrggbb), [path, label, { options }] for a pick-one list.
// `room` opens that folder when you walk in.
export const SCHEMA = [
  { title: 'Look (whole site)', rows: [
    ['look.post', 'lens effects'],
    ['look.bloom', 'glow', 0, 2, 0.01],
    ['look.bloomRadius', 'glow spread', 0, 1.2, 0.01],
    ['look.bloomThreshold', 'glow starts at', 0.3, 1.5, 0.01],
    ['look.vignette', 'dark corners', 0, 1, 0.01],
    ['look.aberration', 'colour fringe', 0, 0.006, 0.0001],
    ['look.exposure', 'exposure', 0.5, 1.8, 0.01],
    ['look.reflections', 'studio reflections', 0, 3, 0.01],
  ] },
  { title: 'Page', rows: [
    ['page.strip', 'left strip'],
    ['page.background', 'background'],
    ['page.grain', 'film grain', 0, 0.5, 0.005],
    ['page.textScale', 'text size', 0.8, 1.3, 0.01],
    ['page.scrollEase', 'scroll glide (low = softer)', 0.04, 0.3, 0.005],
    ['page.scrollSpeed', 'scroll distance', 0.5, 1.8, 0.01],
    ['page.rest', 'settle on an exhibit when scrolling stops'],
    ['page.restSpeed', 'settle speed', 0.5, 2, 0.01],
  ] },
  { title: 'Record', rows: [
    ['record.gloss', 'shine', 0, 1.5, 0.01],
    ['record.grooves', 'groove streaks', 0, 1, 0.01],
    ['record.rainbow', 'rainbow sheen', 0, 1, 0.01],
  ] },
  { title: 'Entrance', room: 0, rows: [
    ['entrance.orbitSpeed', 'orbit speed', 0, 0.3, 0.002],
    ['entrance.ringSize', 'overall size', 0.5, 1.3, 0.01],
    ['entrance.upright', 'covers upright'],
    ['entrance.facing', 'cards face you', 0, 0.9, 0.01],
    ['entrance.bob', 'float', 0, 2, 0.01],
    ['entrance.cardScale', 'card size', 0.4, 1.04, 0.01],
    ['entrance.recordScale', 'record size', 0.4, 1.5, 0.01],
  ] },
  { title: 'Artist Helix', room: 1, rows: [
    ['helix.matchAlbum', 'room matches artist'],
    ['helix.wash', 'colour strength', 0, 2, 0.01],
    ['helix.size', 'spiral size', 0.7, 1.25, 0.005],
    ['helix.pitch', 'space between turns', 0.8, 1.4, 0.005],
    ['helix.lean', 'spiral lean', -3, 4, 0.05],
  ] },
  { title: 'Heavy Rotation', room: 2, rows: [
    ['songs.fan', 'crate spread', 0.5, 1.6, 0.01],
    ['songs.deckLight', 'spotlight', 0, 2, 0.01],
  ] },
  { title: 'The Long Players', room: 3, rows: [
    ['albumWall.step', 'spacing', 0.3, 0.7, 0.005],
    ['albumWall.plate', 'sleeve size', 1.2, 3.2, 0.01],
    ['albumWall.y', 'height', -0.6, 1.2, 0.01],
    ['albumWall.light', 'lamp brightness', 0, 2.5, 0.01],
    ['albumWall.warmth', 'lamp warmth', 0, 1, 0.01],
    ['albumWall.wall', 'wall brightness', 0, 1, 0.01],
    ['albumWall.spill', 'album colour spill', 0, 3, 0.01],
    ['albumWall.floorGloss', 'floor reflection', 0, 1.5, 0.01],
    ['albumWall.labels', 'rank cards on wall'],
  ] },
  { title: 'Month by Month', room: 4, rows: [
    ['months.light', 'lighting', 0.2, 1.5, 0.01],
    ['months.backlight', 'light behind the player', 0, 2, 0.01],
    ['months.tint', 'colour in the grooves', 0, 1, 0.01],
    ['months.glow', 'label brightness', 0, 2, 0.01],
    ['months.spin', 'idle turning (turns a minute)', 0, 12, 0.1],
    ['months.playSpin', 'turning while a song plays (turns a minute)', 0, 60, 0.1],
    ['months.deckSize', 'player size', 0.5, 1.4, 0.01],
    ['months.deckTilt', 'player tilt', 30, 75, 0.5],
  ] },
  { title: 'Certified', room: 5, rows: [
    ['milestones.ringSize', 'ring size', 0.6, 1.4, 0.01],
    ['milestones.discSize', 'record size', 0.6, 1.4, 0.01],
    ['milestones.reflection', 'floor darkness', 0.3, 1, 0.01],
    ['milestones.stageGlow', 'stage glow', 0, 2.5, 0.01],
  ] },
  { title: 'Where the Minutes Went', room: 6, rows: [
    ['ledger.size', 'stack size', 0.5, 1.6, 0.01],
    ['ledger.turn', 'turn speed', 0, 0.3, 0.005],
    ['ledger.glow', 'floor glow', 0, 2, 0.01],
    ['ledger.labels', 'name tags'],
  ] },
  { title: 'Camera feel', rows: [
    ['camera.fovOffset', 'lens (fov +/-)', -15, 25, 0.5],
    ['camera.parallax', 'mouse parallax', 0, 3, 0.05],
    ['camera.follow', 'camera follow', 1, 15, 0.25],
  ] },
];
