// GLSL for the three materials the exhibition is built from:
// the plate (a sleeve or portrait), the disc (vinyl and certified records), and the lit room.

export const PLATE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const PLATE_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uAspect, uRound, uOpacity, uDim, uBlur, uDis, uFrame, uHover, uLoaded, uSeed;
uniform vec3 uTone;
varying vec2 vUv;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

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

  // halftone: the picture breaks into dots of its own colour, then the dots close
  if (uDis > 0.001) {
    float N = 30.0;
    vec2 g = vUv * vec2(N * uAspect, N);
    vec2 cell = floor(g);
    float h = clamp(uDis * 1.5 - hash(cell + uSeed) * 0.5, 0.0, 1.0);
    vec2 cuv = (cell + 0.5) / vec2(N * uAspect, N);
    if (back) cuv.x = 1.0 - cuv.x;
    vec3 cc = mix(ph, texture2D(map, cuv, 3.0).rgb, uLoaded);
    float lum = dot(cc, vec3(0.299, 0.587, 0.114));
    float k = smoothstep(0.0, 0.45, h);
    float rad = mix(0.8, 0.14 + 0.34 * sqrt(lum), k) * (1.0 - smoothstep(0.4, 1.0, h));
    float dd = length(fract(g) - 0.5);
    float e = max(fwidth(dd), 1e-3);
    float dots = 1.0 - smoothstep(rad - e, rad + e, dd);
    col = mix(col, cc * 1.1, k);
    alpha *= mix(1.0, dots, smoothstep(0.0, 0.12, h));
  }

  float dim = clamp(uDim + (back ? 0.4 : 0.0), 0.0, 0.94);
  col *= 1.0 - dim;
  col *= 1.0 + 0.12 * uHover;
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
  return smoothstep(0.06 + 0.028 * float(i), 0.80, uOn) * mix(0.40, 1.0, focus);
}
`;

export const WALL_FRAG = WALL_COMMON + /* glsl */ `
uniform sampler2D uWallLabels;
void main() {
  float phi = atan(vW.x - uCenter.x, -(vW.z - uCenter.y));
  float y = vW.y;
  float light = 0.0, shadow = 0.0, card = 0.0;
  vec2 labelUv = vec2(0.0);
  for (int i = 0; i < COUNT; i++) {
    float dx = (phi - (uShift - float(i) * uStep)) * uRw;
    // A narrow warm key and its softer bounce leave a visible trough between frames.
    float breadth = mix(1.36, 0.34, smoothstep(-1.6, 2.94, y));
    float beam = exp(-dx * dx / (breadth * breadth)) * exp(-0.105 * (y - 1.20) * (y - 1.20));
    float crown = exp(-dx * dx / 0.27 - (y - 1.92) * (y - 1.92) / 0.55);
    light += (1.10 * beam + 0.36 * crown) * lampOn(i);
    vec2 sp = vec2(dx - 0.048, y - uPlateY + 0.12);
    shadow += (1.0 - smoothstep(-0.01, 0.23, sdBox(sp, vec2(uPlate * 0.5), 0.0))) * 0.60;
    vec2 halfLabel = vec2(0.34, 0.17);
    vec2 cp = vec2(dx - uPlate * 0.5 - 0.48, y - uPlateY + uPlate * 0.5 - halfLabel.y);
    float c = 1.0 - smoothstep(0.0, 0.012, sdBox(cp, halfLabel, 0.006));
    if (c > 0.0) {
      vec2 uv = clamp(cp / (2.0 * halfLabel) + 0.5, 0.0, 1.0);
      labelUv = vec2(uv.x, (float(COUNT - 1 - i) + uv.y) / float(COUNT));
      card = c;
    }
  }
  light = clamp(light, 0.0, 1.26);
  vec3 col = vec3(0.018, 0.022, 0.032) + light * vec3(0.72, 0.59, 0.45);
  float plaster = fract(sin(dot(floor(vW.xy * 145.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  col *= 1.0 + plaster * 0.017 - min(0.67, shadow) * min(light, 1.0);
  float ink = texture2D(uWallLabels, labelUv).a;
  vec3 paper = vec3(0.85, 0.80, 0.71) * (0.46 + 0.49 * min(light, 1.0));
  col = mix(col, mix(paper, vec3(0.017, 0.016, 0.015), ink), card);
  // the wall meets floor and ceiling in a soft dark line
  col *= smoothstep(-2.4, -2.05, y) * (1.0 - smoothstep(3.0, 3.4, y) * 0.75);
  gl_FragColor = vec4(col, smoothstep(0.0, 0.5, uOn));
  #include <colorspace_fragment>
}`;

export const FLOOR_FRAG = WALL_COMMON + /* glsl */ `
void main() {
  vec2 rel = vW.xz - uCenter;
  float rho = length(rel);
  float phi = atan(rel.x, -rel.y);
  vec3 glow = vec3(0.0);
  float d = max(uRw - rho, 0.0);
  for (int i = 0; i < COUNT; i++) {
    float dx = (phi - (uShift - float(i) * uStep)) * uRw;
    float lamp = lampOn(i);
    glow += exp(-dx * dx * 1.45) * lamp * vec3(0.34, 0.25, 0.17) * exp(-d * 0.78);
    glow += uTones[i] * exp(-dx * dx * 1.7) * lamp * exp(-d * 0.51) * smoothstep(0.0, 0.55, d) * 0.27;
  }
  vec3 col = vec3(0.008, 0.010, 0.015) + glow * 0.76;
  float a = smoothstep(0.0, 0.5, uOn) * (1.0 - smoothstep(uRw - 0.02, uRw + 0.02, rho));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

// Meters and the tonearm: one soft key light, no textures.
export const HARD_VERT = /* glsl */ `
uniform vec3 uColor;
varying vec3 vN;
varying vec3 vC;
void main() {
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
void main() {
  vec3 normal = normalize(vN);
  float key = max(0.0, dot(normal, normalize(vec3(-0.43, 0.77, 0.62))));
  float rim = pow(max(0.0, dot(normal, normalize(vec3(0.64, 0.32, 0.69)))), 9.0);
  gl_FragColor = vec4(vC * (0.145 + 0.90 * key) + vec3(0.15, 0.17, 0.20) * rim, uOpacity);
  #include <colorspace_fragment>
}`;

// The staves along the corridor fade with distance instead of ending.
export const STAFF_VERT = /* glsl */ `
varying float vD;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
export const STAFF_FRAG = /* glsl */ `
uniform float uOpacity;
varying float vD;
void main() {
  float a = uOpacity * smoothstep(1.0, 7.0, vD) * (1.0 - smoothstep(26.0, 60.0, vD));
  gl_FragColor = vec4(0.94, 0.92, 0.88, a);
}`;
