// GLSL for the three materials the exhibition is built from:
// the plate (a sleeve or portrait), the disc (vinyl and certified records), and the lit room.

export const PLATE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Fine surface grain, which the owner asked for on every model: smooth noise that fades out before its cells get
// smaller than a pixel, so it never shimmers on a small or distant surface. Returns -0.5 … 0.5.
export const GRAIN = /* glsl */ `
float grainHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grain(vec2 g) {
  float fw = max(fwidth(g.x), fwidth(g.y));
  vec2 i = floor(g), f = fract(g); f = f * f * (3.0 - 2.0 * f);
  float n = mix(mix(grainHash(i), grainHash(i + vec2(1.0, 0.0)), f.x), mix(grainHash(i + vec2(0.0, 1.0)), grainHash(i + vec2(1.0, 1.0)), f.x), f.y);
  return (n - 0.5) * (1.0 - smoothstep(0.4, 1.1, fw));
}`;

export const PLATE_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uAspect, uRound, uOpacity, uDim, uBlur, uDis, uFrame, uHover, uLoaded, uSeed, uGlow;
uniform vec3 uTone;
varying vec2 vUv;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
` + GRAIN + /* glsl */ `
void main() {
  bool back = !gl_FrontFacing;
  vec2 uv = vUv;
  if (back) uv.x = 1.0 - uv.x;

  vec2 size = vec2(uAspect, 1.0);
  vec2 hb = size * 0.5;
  vec2 p = (vUv - 0.5) * size;
  float d = sdBox(p, hb, uRound * min(uAspect, 1.0));
  float aa = max(fwidth(d), 1e-4);
  float alpha = 1.0 - smoothstep(-aa, aa * 0.5, d);
  if (alpha < 0.004) discard;

  // the image sits inside a paper mat when the plate is hung in the lit room
  float m = 0.035 * uFrame;
  vec2 q = (uv - 0.5) * size;
  vec2 ib = hb - m;
  vec2 iuv = q / (2.0 * ib) + 0.5;
  float edge = max(abs(q.x) - ib.x, abs(q.y) - ib.y);

  vec3 ph = uTone * (0.30 + 0.22 * iuv.y);
  vec3 col = mix(ph, texture2D(map, iuv, uBlur).rgb, uLoaded);

  if (uFrame > 0.001) {
    vec3 mat = vec3(0.82, 0.80, 0.75) * (0.86 + 0.14 * smoothstep(0.0, 0.035, edge));
    col = mix(col, mat, smoothstep(-aa, aa, edge));
  }

  // printed card: a fine tooth, and fibres that run up the sleeve
  // (part of it is added, not multiplied, or a black cover would stay perfectly flat)
  float tooth = 0.6 * grain(q * 300.0) + 0.4 * grain(q * 120.0) + 0.35 * grain(q * vec2(240.0, 50.0));
  col = col * (1.0 + 0.30 * tooth) + 0.030 * tooth * uLoaded;

  // leaving or arriving: the picture softens and fades. (It used to break into dots.)
  if (uDis > 0.001) {
    float gone = smoothstep(0.0, 0.9, uDis);
    col = mix(col, mix(ph, texture2D(map, iuv, 4.5).rgb, uLoaded), gone * 0.8);
    alpha *= 1.0 - gone;
  }

  float dim = clamp(uDim + (back ? 0.4 : 0.0), 0.0, 0.94);
  col *= 1.0 - dim;
  col *= 1.0 + 0.12 * uHover + uGlow;
  // a hairline of light on the card's edge
  col += (1.0 - smoothstep(0.0, 0.016, abs(d + 0.010))) * 0.09 * (1.0 - dim) * (1.0 - uFrame);

  gl_FragColor = vec4(col, alpha * uOpacity);
  #include <colorspace_fragment>
}`;

export const DISC_VERT = PLATE_VERT;

export const DISC_FRAG = /* glsl */ `
uniform sampler2D uLabelMap, uArtMap;
uniform float uSpin, uOpacity, uMetal, uLit, uArtMix, uLabelR, uDim, uLight, uHole;
uniform vec3 uLabel, uInk, uTint;
varying vec2 vUv;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
` + GRAIN + /* glsl */ `
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  if (!gl_FrontFacing) p.x = -p.x;
  float r = length(p);
  float aa = max(fwidth(r), 1e-4);
  float alpha = (1.0 - smoothstep(1.0 - aa * 1.5, 1.0, r)) * smoothstep(uHole, uHole + aa * 1.5, r);
  if (alpha < 0.004) discard;
  float ang = atan(p.y, p.x);

  float lr = uLabelR;
  float wax = smoothstep(lr + 0.045, lr + 0.07, r) * (1.0 - smoothstep(0.955, 0.975, r));
  float grooves = sin(r * 640.0) * (1.0 - smoothstep(1.35, 3.05, 640.0 * aa));
  float fine = mix(1.0, grooves * 0.5 + 0.5, wax);
  float gap = 1.0 - smoothstep(0.003, 0.010, abs(fract(r * 4.3 + 0.31) - 0.5));
  fine = mix(fine, 0.9, gap * wax);

  // the two bright wedges every record shows under a single lamp
  float wob = 0.04 * sin(ang * 2.0 + uSpin);
  float h1 = pow(abs(cos(ang - uLight + wob)), 30.0);
  float h2 = pow(abs(cos(ang - uLight - 1.2 + wob)), 90.0) * 0.4;
  float gl = (h1 + h2) * (0.3 + 0.7 * fine);
  vec3 irid = 0.5 + 0.5 * cos(6.2831 * (r * 2.4 + ang * 0.16 + vec3(0.0, 0.33, 0.67)));

  float broad = pow(abs(cos(ang - uLight + 0.22)), 4.0);
  vec3 vinyl = vec3(0.012, 0.014, 0.024) + broad * vec3(0.040, 0.046, 0.065) + gl * vec3(0.45, 0.46, 0.54) + h1 * irid * 0.045;
  vinyl += wax * (0.006 * fine + 0.019 * gap) + vec3(0.075) * smoothstep(0.991, 1.0, r);
  vinyl += (1.0 - wax) * 0.012;

  float conic = 0.5 + 0.5 * cos((ang - uLight) * 2.0);
  vec3 metal = uTint * (0.16 + 0.78 * pow(conic, 1.6)) * (0.82 + 0.18 * fine)
             + vec3(1.0, 0.97, 0.9) * h1 * 0.55 + irid * (0.05 + 0.2 * h1);
  vec3 col = mix(vinyl, metal, uMetal * uLit);

  // label
  float inLabel = 1.0 - smoothstep(lr - aa * 1.5, lr, r);
  vec2 luv = rot(-uSpin) * (p / lr) * 0.5 + 0.5;
  float print = texture2D(uLabelMap, luv).a;
  vec3 lab = mix(uLabel, uInk, print);
  lab = mix(lab, texture2D(uArtMap, vec2(luv.x, (luv.y - 0.5) * 0.8 + 0.56)).rgb, uArtMix);
  lab *= 0.92 + 0.08 * h1;
  lab *= 1.0 + 0.22 * grain(luv * 240.0) + 0.12 * grain(luv * 90.0);   // the label is paper
  lab = mix(lab * 0.25, lab, mix(1.0, uLit, uMetal));
  col = mix(col, lab, inLabel);
  // rim
  col += smoothstep(0.985, 1.0, r) * 0.05;

  col *= 1.0 - clamp(uDim, 0.0, 0.95);
  gl_FragColor = vec4(col, alpha * uOpacity);
  #include <colorspace_fragment>
}`;

export const WALL_VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WALL_COMMON = /* glsl */ `
uniform float uOn, uShift, uStep, uRw, uPlate, uPlateY, uFocus;
uniform float uLight, uWarmth, uWallTone, uSpill, uLabels;
uniform sampler2D uBay;
uniform vec2 uCenter;
varying vec3 vW;
#define COUNT 8
uniform vec3 uTones[COUNT];
float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float lampOn(int i) {
  float distanceToFocus = abs(float(i) - uFocus);
  float focus = 1.0 - smoothstep(0.0, 1.3, distanceToFocus);
  return smoothstep(0.06 + 0.028 * float(i), 0.80, uOn) * mix(0.34, 1.0, focus);
}
vec3 lampColour() { return mix(vec3(1.0, 0.975, 0.95), vec3(1.0, 0.80, 0.56), uWarmth); }
// One bay of light, baked in Blender (tools/blender/bake_gallery_bay.py):
// r = lamp, g = bounce off the sleeve, b = occlusion. Stored square-rooted.
vec3 bay(vec2 uv, float inside) {
  vec3 t = texture2D(uBay, clamp(uv, 0.002, 0.998)).rgb;
  return vec3(t.r * t.r * inside, t.g * t.g * inside, mix(1.0, t.b, inside));
}
`;

export const WALL_FRAG = WALL_COMMON + /* glsl */ `
uniform sampler2D uWallLabels;
void main() {
  float phi = atan(vW.x - uCenter.x, -(vW.z - uCenter.y));
  float y = vW.y;
  float lamp = 0.0, shade = 1.0, card = 0.0;
  vec3 spill = vec3(0.0);
  vec2 labelUv = vec2(0.0);
  for (int i = 0; i < COUNT; i++) {
    float dx = (phi - (uShift - float(i) * uStep)) * uRw;
    vec2 q = vec2(dx, y - uPlateY) / uPlate;
    float inside = 1.0 - smoothstep(0.95, 1.5, abs(q.x));
    vec3 b = bay(vec2(q.x / 3.0 + 0.5, (q.y + 1.15) / 2.6), inside);
    float on = lampOn(i);
    lamp += b.r * on;
    spill += uTones[i] * b.g * on;
    shade = min(shade, b.b);
    vec2 halfLabel = vec2(0.34, 0.17);
    vec2 cp = vec2(dx - uPlate * 0.5 - 0.48, y - uPlateY + uPlate * 0.5 - halfLabel.y);
    float c = (1.0 - smoothstep(0.0, 0.012, sdBox(cp, halfLabel, 0.006))) * uLabels;
    if (c > 0.0) {
      vec2 uv = clamp(cp / (2.0 * halfLabel) + 0.5, 0.0, 1.0);
      labelUv = vec2(uv.x, (float(COUNT - 1 - i) + uv.y) / float(COUNT));
      card = c;
    }
  }
  vec3 plaster = mix(vec3(0.050, 0.052, 0.060), vec3(0.56, 0.55, 0.54), uWallTone);
  float tooth = fract(sin(dot(floor(vW.xy * 145.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  plaster *= 1.0 + tooth * 0.03;
  vec3 light = vec3(0.030, 0.033, 0.042) * shade + lampColour() * lamp * uLight * 2.5 + spill * uSpill * 0.4;
  vec3 col = plaster * light;
  float ink = texture2D(uWallLabels, labelUv).a;
  vec3 paper = vec3(0.85, 0.80, 0.71) * (0.3 + 0.7 * min(lamp * 2.0, 1.0));
  col = mix(col, mix(paper, vec3(0.017, 0.016, 0.015), ink), card);
  // the wall meets floor and ceiling in a soft dark line
  col *= smoothstep(-2.42, -2.2, y) * (1.0 - smoothstep(3.0, 3.4, y) * 0.8);
  gl_FragColor = vec4(col, smoothstep(0.0, 0.5, uOn));
  #include <colorspace_fragment>
}`;

export const FLOOR_FRAG = WALL_COMMON + /* glsl */ `
uniform sampler2D uBayFloor;
uniform float uGloss;
void main() {
  vec2 rel = vW.xz - uCenter;
  float rho = length(rel);
  float phi = atan(rel.x, -rel.y);
  float d = max(uRw - rho, 0.0);
  float lamp = 0.0, shade = 1.0;
  vec3 spill = vec3(0.0);
  for (int i = 0; i < COUNT; i++) {
    float dx = (phi - (uShift - float(i) * uStep)) * uRw;
    vec2 q = vec2(dx, d) / uPlate;
    float inside = (1.0 - smoothstep(0.95, 1.5, abs(q.x))) * (1.0 - smoothstep(2.2, 3.0, q.y));
    vec3 t = texture2D(uBayFloor, clamp(vec2(q.x / 3.0 + 0.5, 1.0 - q.y / 3.0), 0.002, 0.998)).rgb;
    float on = lampOn(i);
    lamp += t.r * t.r * inside * on;
    spill += uTones[i] * t.g * t.g * inside * on;
    shade = min(shade, mix(1.0, t.b, inside));
  }
  // polished concrete: darker than the wall, with a soft sheen toward the light
  vec3 stone = mix(vec3(0.045, 0.047, 0.055), vec3(0.42, 0.42, 0.43), uWallTone * 0.8);
  vec3 light = vec3(0.030, 0.033, 0.042) * shade + lampColour() * lamp * uLight * 2.6 + spill * uSpill * 2.4;
  vec3 col = stone * light * (1.0 + uGloss * 0.6 * exp(-d * 0.55));
  float a = smoothstep(0.0, 0.5, uOn) * (1.0 - smoothstep(uRw - 0.02, uRw + 0.02, rho));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

// A sleeve mirrored in the polished floor: blurred, fading with distance, added as light.
export const MIRROR_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(map, vec2(vUv.x, 1.0 - vUv.y), 2.6).rgb;
  float fade = pow(vUv.y, 1.6) * (1.0 - smoothstep(0.42, 0.5, abs(vUv.x - 0.5)));
  vec3 lit = col * fade * uOpacity;
  gl_FragColor = vec4(lit, max(lit.r, max(lit.g, lit.b)));   // light carries its own coverage, or browsers drop it
}`;

// Meters and the tonearm: one soft key light, no textures.
export const HARD_VERT = /* glsl */ `
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vC;
varying vec3 vP;
void main() {
  vP = position;
  #ifdef USE_INSTANCING
    mat4 mv = modelViewMatrix * instanceMatrix;
  #else
    mat4 mv = modelViewMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC = instanceColor;
  #else
    vC = uColor;
  #endif
  vN = normalize(mat3(mv) * normal);
  gl_Position = projectionMatrix * mv * vec4(position, 1.0);
}`;
export const HARD_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec3 vN;
varying vec3 vC;
varying vec3 vP;
` + GRAIN + /* glsl */ `
void main() {
  vec3 normal = normalize(vN);
  // card: a tooth on the faces, and fine layers along the edges
  float tooth = 1.0 + 0.26 * grain(vec2(vP.x + vP.z * 0.37, vP.z - vP.x * 0.37) * 260.0) + 0.22 * grain(vec2((vP.x + vP.z) * 40.0, vP.y * 900.0));
  float key = max(0.0, dot(normal, normalize(vec3(-0.43, 0.77, 0.62))));
  float rim = pow(max(0.0, dot(normal, normalize(vec3(0.64, 0.32, 0.69)))), 9.0);
  gl_FragColor = vec4(vC * tooth * (0.145 + 0.90 * key) + vec3(0.15, 0.17, 0.20) * rim, uOpacity);
  #include <colorspace_fragment>
}`;

// colour of the song in hand and send out a pulse with every beat of a preview.
export const DECK_FRAG = /* glsl */ `
uniform vec3 uTone;
uniform vec2 uCenter;
uniform float uTime, uLevel, uOpacity;
varying vec3 vW;
void main() {
  float r = length(vW.xz - uCenter);
  float pool = exp(-r * r * 0.085);
  float fw = max(fwidth(r), 1e-4);
  float groove = pow(0.5 + 0.5 * sin(r * 11.0 - uTime * 0.7), 8.0) * (1.0 - smoothstep(0.02, 0.09, fw));
  float beat = pow(0.5 + 0.5 * sin(r * 2.1 - uTime * 3.2), 12.0) * uLevel * 2.4;
  float reach = exp(-r * 0.2);
  vec3 col = uTone * (pool * 0.30 + groove * 0.075 * reach + beat * reach * 0.7);
  vec3 lit = col * uOpacity;
  gl_FragColor = vec4(lit, max(lit.r, max(lit.g, lit.b)));
}`;

// Certified: a round stage of dark glass. The records stand on its track and
// are mirrored in it; the rim and track glow in the colour of the milestone.
export const STAGE_FRAG = /* glsl */ `
uniform vec3 uTone;
uniform vec2 uCenter;
uniform float uR, uOpacity, uVeil, uGlow;
varying vec3 vW;
void main() {
  float r = length(vW.xz - uCenter);
  float fw = max(fwidth(r), 1e-4);
  float edge = uR + 1.75;
  float disc = 1.0 - smoothstep(edge - fw, edge + fw, r);
  float rim = exp(-pow((r - edge + 0.03) / 0.022, 2.0));
  float track = exp(-pow((r - uR) / 0.016, 2.0));
  float grooves = pow(0.5 + 0.5 * sin(r * 30.0), 10.0) * (1.0 - smoothstep(0.02, 0.07, fw)) * disc;
  float pool = exp(-r * r * 0.07) * disc;
  vec3 glow = uTone * (rim * 1.5 + track * 0.55 + grooves * 0.045 + pool * 0.12) * uGlow;
  // premultiplied: the glow is added, the glass darkens whatever lies under it
  vec3 lit = glow * uOpacity;
  gl_FragColor = vec4(lit, max(disc * uVeil * uOpacity, max(lit.r, max(lit.g, lit.b))));
}`;
