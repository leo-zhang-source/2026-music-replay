// The lens and the studio: bloom, vignette and a touch of chromatic fringe over
// the whole scene, plus the ring of soft lights that records and frames reflect.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { LEAN } from './record.js';

// The canvas is see-through over the page, so the last pass keeps alpha honest:
// colour is encoded as straight colour, and light brighter than its own alpha
// (glow) is added on top of the page instead of being clipped.
const LensShader = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.4 }, uAberration: { value: 0.001 }, uExposure: { value: 1 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette, uAberration, uExposure, uAspect;
    varying vec2 vUv;
    vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main() {
      vec2 d = vUv - 0.5;
      float edge = dot(d, d);
      vec2 shift = d * edge * uAberration * 4.0;
      vec4 mid = texture2D(tDiffuse, vUv);
      vec4 t = vec4(texture2D(tDiffuse, vUv + shift).r, mid.g, texture2D(tDiffuse, vUv - shift).b, mid.a);
      t.rgb *= uExposure;
      float a = clamp(t.a, 0.0, 1.0);
      vec3 base = min(t.rgb, vec3(a));
      vec3 straight = base / max(a, 1e-4);
      vec3 col = encode(straight) * a + encode(max(t.rgb - a, 0.0));
      vec2 v = d * vec2(mix(1.0, uAspect, 0.35), 1.0);
      float shade = smoothstep(0.18, 0.95, dot(v, v) * 2.1) * uVignette;
      col *= 1.0 - shade;
      // Browsers clip colour that is brighter than its own alpha, so glow brings enough alpha to survive.
      gl_FragColor = vec4(col, max(a + (1.0 - a) * shade, max(col.r, max(col.g, col.b))));
    }`,
};

// Draws the scene with multisampling into its own buffer, then hands a plain
// copy to the effects. (Effects that draw back into a multisampled buffer
// lose what was in it, which showed up as white-out under the glow.)
class ScenePass extends Pass {
  constructor(scene, width, height) {
    super();
    this.scene = scene; this.camera = null;
    this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // A highlight past what the half-float buffer holds comes back as infinity or NaN in one channel: a pure red,
      // green or blue pixel that the glow then spreads into a coloured dash. Such a pixel is put back in range here.
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); c = mix(vec4(0.0), c, vec4(equal(c, c))); gl_FragColor = clamp(c, 0.0, 32.0); }',
    }));
  }
  setSize(width, height) { this.target.setSize(width, height); }
  render(renderer, writeBuffer) {
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target); renderer.setClearAlpha(0); renderer.clear();
    renderer.render(this.scene, this.camera);
    this.quad.material.uniforms.tDiffuse.value = this.target.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); renderer.clear();
    this.quad.render(renderer);
    renderer.setClearAlpha(alpha);
  }
}

// three.js blurs the studio into its reflection map with shaders written for medium precision. A desktop graphics card
// runs them at full precision anyway; an iPhone's really works in 16 bits there, the blur reads the wrong pixels of
// the map, and the metal parts (the record player's top plate most of all, along its brushed streaks) showed
// coloured dashes. The same blur, asked for full precision: identical on a desktop, clean on a phone.
class FullPrecisionPMREM extends THREE.PMREMGenerator {
  _allocateTargets() {
    const target = super._allocateTargets();
    const m = this._blurMaterial;
    if (m && !m.userData.highp) {
      m.vertexShader = m.vertexShader.replace(/precision mediump (float|int);/g, 'precision highp $1;');
      m.fragmentShader = m.fragmentShader.replace(/precision mediump (float|int);/g, 'precision highp $1;');
      m.userData.highp = true; m.needsUpdate = true;
    }
    return target;
  }
}

// A dark studio with a few long soft boxes. Records pick these up as streaks.
function studio(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030305);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const lamp = (color, power, sx, sy, sz, x, y, z) => {
    const mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    mesh.scale.set(sx, sy, sz); mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); scene.add(mesh);
  };
  lamp(0xfff1dc, 26, 9, 0.5, 2.2, -7, 9, 5);      // warm key, high left
  lamp(0xcfd9ff, 15, 6, 0.5, 1.4, 9, 6, 3);       // cool fill, right
  lamp(0xffffff, 9, 14, 0.5, 0.6, 0, 11, -6);     // long strip overhead, behind
  lamp(0xb9a7ff, 6, 3, 3, 0.4, -10, -2, -4);      // violet kick, low left
  lamp(0xffd2a8, 5, 4, 0.4, 3, 6, -8, 6);         // floor bounce
  const pmrem = new FullPrecisionPMREM(renderer);
  const map = pmrem.fromScene(scene, 0.035).texture;
  pmrem.dispose(); box.dispose();
  return map;
}

export class Look {
  constructor(renderer, scene, tune) {
    this.renderer = renderer; this.scene = scene; this.tune = tune;
    scene.environment = studio(renderer);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new ScenePass(scene, size.x, size.y);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.6, 0.7, 0.9);
    // Glow adds light only. Left alone it would also fill in alpha and hide the page behind the canvas.
    Object.assign(this.bloom.blendMaterial, {
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.lens = new ShaderPass(LensShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.lens);
  }

  resize(width, height, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.lens.uniforms.uAspect.value = width / height;
    // Phones skip the lens pass and draw straight to the screen: a phone on its side is wider than 720, and the lens
    // pass's buffers (about 100 MB at its size) and three extra full-screen passes a frame helped Safari close the page.
    this.small = LEAN || width < 720;
  }

  render(camera) {
    const t = this.tune.look;
    this.scene.environmentIntensity = t.reflections;
    if (!t.post || this.small) { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, camera); return; }
    this.renderPass.camera = camera;
    this.bloom.enabled = t.bloom > 0.001;
    this.bloom.strength = t.bloom; this.bloom.radius = t.bloomRadius; this.bloom.threshold = t.bloomThreshold;
    const u = this.lens.uniforms;
    u.uVignette.value = t.vignette; u.uAberration.value = t.aberration; u.uExposure.value = t.exposure;
    this.composer.render();
  }
}
