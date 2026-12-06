// Every value the Direct panel can change, with its built-in default.
// src/tune.json only needs to hold what the owner changed; anything missing
// there falls back to the value here, so adding a control never breaks a save.
import saved from './tune.json';
import { DEFAULT_RINGS } from './orbit.js';

export const DEFAULTS = {
  look: {
    post: true,          // bloom / lens pass on or off
    bloom: 0.62,
    bloomRadius: 0.72,
    bloomThreshold: 0.92,
    vignette: 0.42,
    aberration: 0.0011,
    exposure: 1,
    reflections: 1,      // strength of the studio lights mirrored in records and frames
  },
  page: {
    strip: true,         // the coloured rail on the left
    grain: 0.17,
    background: '#0c0c12',
    toneGlow: 1,         // how strongly the room colour washes the background
    textScale: 1,
    scrollEase: 0.12,    // how quickly the page catches up with the wheel: lower = longer, softer glide
    scrollSpeed: 1,      // distance per notch of the wheel
  },
  record: {
    gloss: 0.62,
    grooves: 0.9,
    rainbow: 0.35,
    labelColor: '',      // empty = follow the room colour
  },
  entrance: {
    orbitSpeed: 0.048,
    cardScale: 1,
    recordScale: 1,
    ringSize: 0.84,      // overall size of the whole ring system
    rings: structuredClone(DEFAULT_RINGS),   // one entry per ring; see src/orbit.js
    facing: 0,           // 0 = cards follow the ring, 1 = cards face the camera
    upright: true,       // covers stand upright even on the leaning rings
    bob: 0.5,
  },
  helix: {
    matchAlbum: true,    // background and label take the colour of the album in front
    wash: 1,
    size: 0.96,          // overall size of the coil
    pitch: 1,            // spacing between the turns
    lean: 1,             // how far the coil leans
  },
  songs: {
    fan: 1,
    deckLight: 1,
  },
  albumWall: {
    step: 0.37,
    plate: 2.35,
    y: 0.2,
    light: 1,
    warmth: 0.35,
    wall: 0.42,
    spill: 1,
    floorGloss: 0.55,
    labels: false,       // the small rank / minutes cards on the wall
  },
  milestones: {
    ringSize: 1,
    discSize: 1,
    reflection: 0.72,    // 0 = mirror-bright reflections, 1 = none
    stageGlow: 1,
  },
  ledger: {
    size: 1,
    turn: 0.05,          // how fast the stacks turn by themselves
    glow: 1,
    labels: true,
  },
  months: {
    style: 'flight',     // 'flight' = fly through the covers, 'stave' = notes on a stave, 'turntable' = a record deck seen close
    lines: 0.42,
    coverSize: 1,
    glow: 1,
    deckSize: 1,         // turntable: how large the record is
    deckTilt: 57,        // turntable: how far the deck leans away, in degrees (0 = facing you, 90 = edge on)
  },
  camera: {
    fovOffset: 0,
    parallax: 1,
    follow: 5,
  },
  rooms: {},
  layout: {},          // blocks moved, resized or hidden with the Move tool
};

function merge(base, extra) {
  for (const [key, value] of Object.entries(extra || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object') merge(base[key], value);
    else base[key] = value;
  }
  return base;
}

export const tune = merge(structuredClone(DEFAULTS), saved);
