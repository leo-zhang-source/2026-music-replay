// The groove highlight follows the viewing angle. The label rotates with the pressing.
export const discVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const discFragment = `
uniform float uAngle;
uniform float uSpin;
uniform sampler2D uLabel;
varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  if (!gl_FrontFacing) p.x = -p.x;
  float r = length(p);
  float a = atan(p.y, p.x);
  float aa = max(fwidth(r), 0.0001);
  float key = a - (0.86 + 0.47 * sin(uAngle));
  float groove = cos(r * 1040.0 + sin(a * 2.0 + uSpin) * 0.38);
  groove *= 1.0 - smoothstep(0.0015, 0.0055, aa);
  float gap = smoothstep(0.977, 0.999, cos(r * 52.0 + 1.6));
  float grain = 0.79 + 0.20 * groove;
  float broad = pow(abs(cos(key)), 3.5);
  float glint = pow(abs(cos(key + 0.025)), 23.0);
  float rimLight = pow(abs(cos(a + 0.51 + sin(uAngle) * 0.60)), 47.0);
  vec3 color = vec3(0.066, 0.068, 0.084);
  color += (vec3(0.26, 0.27, 0.30) * broad + vec3(0.48, 0.49, 0.49) * glint
    + vec3(0.27, 0.23, 0.20) * rimLight) * grain;
  color += vec3(0.035, 0.065, 0.077) * pow(abs(sin(key - 0.2)), 12.0);
  color += gap * (0.02 + 0.07 * glint);
  color += smoothstep(0.978, 0.995, r) * (0.08 + 0.11 * broad);
  if (r < 0.345) {
    float s = sin(-uSpin), c = cos(-uSpin);
    vec2 labelUv = mat2(c, -s, s, c) * p / 0.345 * 0.5 + 0.5;
    vec3 label = texture2D(uLabel, labelUv).rgb;
    color = mix(label, color, smoothstep(0.34 - aa, 0.345, r));
  }
  gl_FragColor = vec4(color, 1.0);
}`;
