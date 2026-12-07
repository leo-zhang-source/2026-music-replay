import * as THREE from 'three';
import { HELIX } from './collection.js';
import { HELIX_ROOM, OPENING_ALBUM } from './collection.js';
import { GRAIN } from './shaders.js';
import {
  COVER_ARC,
  tail,
  dimensions,
  galleryPieces,
  pose,
  recordPose,
  smooth,
  ribbonAlpha,
} from './album-path.js';

// Artwork, pitch and lighting follow the original Album Helix composition (f644fcee45b0).
const plateVertex =
  'varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const plateFrag = `
varying vec2 uv0;
uniform sampler2D art;
uniform float lightness,alpha,angle,bend;
${GRAIN}
void main(){
  vec2 st=uv0;
  if(!gl_FrontFacing) st.x=1.0-st.x;
  vec3 albedo=texture2D(art,st).rgb;
  float tooth=.6*grain(st*300.0)+.4*grain(st*120.0)+.35*grain(st*vec2(240.0,50.0));
  albedo=albedo*(1.0+.30*tooth)+.030*tooth;   // printed card, as on every other sleeve
  float edge=min(min(st.x,1.0-st.x),min(st.y,1.0-st.y));
  float paper=1.0-smoothstep(0.001,0.0045,edge);
  float reflected=.024*pow(1.0-st.x,4.0)+.008*st.y;
  vec3 ink=mix(albedo*(.958+.042*st.y)+reflected,vec3(.48,.425,.372),paper*.62);
  float a=angle+(uv0.x-.5)*${COVER_ARC.toFixed(9)};
  float facing=.5+.5*cos(a);
  float studio=.425+.565*smoothstep(.09,.87,facing)+.023*cos(a+.7);
  float l=mix(lightness,studio,bend)*(!gl_FrontFacing?.965:1.0);
  float ends=smoothstep(${tail.top},${tail.upperSolid},a)*(1.0-smoothstep(${tail.lowerSolid},${tail.bottom},a));
  float coverage=alpha*mix(1.0,ends,bend);
  if(coverage<.004)discard;
  gl_FragColor=vec4(ink*l*l,coverage);
  #include <colorspace_fragment>
}`;

export class AlbumHelix {
  constructor(gallery) {
    this.gallery = gallery;
    this.group = new THREE.Group();
    this.group.visible = false;
    gallery.scene.add(this.group);
    const albums = HELIX.map((album, index) => gallery.byId['h' + index]);
    this.origins = albums.map((plate) => {
      const entrance = gallery.plates.find((other) => other.cloud && other.url === plate.url) || plate;
      return { plate: entrance, state: { p: new THREE.Vector3(), q: new THREE.Quaternion() } };
    });
    this.pieces = galleryPieces(albums.length, albums.length).map((item) => {
      const album = albums[item.art];
      const geometry = new THREE.PlaneGeometry(1, 1, 30, 1);
      geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
      const material = new THREE.ShaderMaterial({
        vertexShader: plateVertex,
        fragmentShader: plateFrag,
        side: THREE.DoubleSide,
        transparent: true,
        forceSinglePass: true,
        uniforms: {
          art: album.u.map,
          lightness: { value: 1 },
          alpha: { value: 1 },
          angle: { value: 0 },
          bend: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.plate = album;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { item, mesh, flat: geometry.attributes.position.array.slice() };
    });
    this.focus = OPENING_ALBUM;
  }

  resize(width, height) {
    this.size = [width, height];
    const T = this.gallery.tune.helix;
    this.shapeKey = [T.size, T.pitch, T.lean].join();
    this.layout = dimensions(width, height);
    // Shape set in the Direct panel: overall size, spacing between the turns, and how far the coil leans.
    this.layout.radius *= T.size; this.layout.pitchK = T.pitch; this.layout.leanK = T.lean;
    this.scale = 10 / this.layout.d;
    this.record = recordPose(this.layout, 1);
    this.heldFocus = null;
  }

  // Start at the positions of the actual covers in the entrance, including any drag rotation.
  entryFrames() {
    const scale = this.scale;
    return this.origins.map(({ plate, state }) => {
      this.gallery.layout(0, plate, 1, state);
      const { p, q, s, dim } = state;
      const right = new THREE.Vector3((s * plate.aspect) / scale, 0, 0).applyQuaternion(q);
      const up = new THREE.Vector3(0, s / scale, 0).applyQuaternion(q);
      return {
        center: [p.x / scale, p.y / scale, p.z / scale],
        phase: Math.atan2(p.z, p.x),
        light: 1 - dim * 0.5,
        edge: (x, y) => [x * right.x + y * up.x, x * right.y + y * up.y, x * right.z + y * up.z],
      };
    });
  }

  render({ k, b, u }, dt) {
    const entrance = k === 0 && b > 0;
    const visible = !this.gallery.selected && (entrance || (k === HELIX_ROOM && b < 0.995));
    this.group.visible = visible;
    if (!visible) {
      this.heldFocus = null;
      this.arrive = k > HELIX_ROOM ? 1 : k === 0 ? 0 : this.arrive;
      return;
    }
    { const T = this.gallery.tune.helix; if ([T.size, T.pitch, T.lean].join() !== this.shapeKey) this.resize(...this.size); }
    // The arrival also plays out in time, so a quick flick of the wheel cannot make it snap.
    const aim = entrance ? b : 1, calm = this.gallery.snap || this.gallery.reduced;
    this.arrive = this.arrive === undefined || calm ? aim : this.arrive + (aim - this.arrive) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(aim - this.arrive) < 0.0015) this.arrive = aim;
    const phase = this.arrive;
    const fade = entrance ? 1 : 1 - smooth(0, 0.87, b);
    const slot = OPENING_ALBUM + (entrance ? 0 : this.gallery.F(HELIX_ROOM, u));
    // The last and first scroll stops are neighbours on the same ribbon.
    const target = slot + HELIX.length * Math.round((this.focus - slot) / HELIX.length);
    const jump = this.gallery.snap || this.gallery.reduced;
    this.focus += (target - this.focus) * (jump ? 1 : 1 - Math.exp(-dt * 13));
    if (Math.abs(target - this.focus) < 0.001) this.focus = target;
    if (phase === 1 && fade === 1 && this.heldFocus === this.focus) return;
    this.heldFocus = phase === 1 && fade === 1 ? this.focus : null;
    const origins = null;
    for (const piece of this.pieces) {
      const { item, mesh, flat } = piece;
      const frame = pose(
        this.layout,
        item,
        phase,
        this.focus,
        this.gallery.time,
        OPENING_ALBUM,
        origins?.[item.art]
      );
      mesh.visible = Boolean(frame);
      if (!frame) continue;
      mesh.position.fromArray(frame.center).multiplyScalar(this.scale);
      const uniforms = mesh.material.uniforms;
      uniforms.lightness.value = frame.light;
      uniforms.alpha.value = fade * frame.alpha;
      uniforms.angle.value = frame.theta;
      uniforms.bend.value = frame.bend;
      mesh.userData.helixFrame = frame;
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = frame.vertex(flat[i * 3], flat[i * 3 + 1]);
        pos.setXYZ(i, x * this.scale, y * this.scale, z * this.scale);
      }
      pos.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }
  }

  pickTargets() {
    return this.group.visible
      ? this.group.children.filter((mesh) => mesh.visible && mesh.material.uniforms.alpha.value > 0.45)
      : [];
  }

  isInk(hit) {
    return ribbonAlpha(hit.object.userData.helixFrame, hit.uv.x - 0.5) > 0.45;
  }
}
