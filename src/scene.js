import * as THREE from 'three';
import { discVertex, discFragment } from './shaders.js';

function discLabel() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fa724c';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = ctx.fillStyle = '#302426';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 230, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px Arial';
  ctx.fillText('REPLAY', 256, 159);
  ctx.font = '22px monospace';
  ctx.fillText('LZ—026', 256, 357);
  ctx.font = '17px monospace';
  ctx.fillText('STEREO   33⅓', 256, 393);
  return new THREE.CanvasTexture(c);
}

export async function mountPressing(stage, invalidate) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.pointerEvents = 'none';

  const originals = ['.still-front', '.still-back'].map((selector) => stage.querySelector(selector));
  try {
    await Promise.all(originals.map((img) => img.decode()));
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const textures = originals.map((img) => {
    const texture = new THREE.Texture(img);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    return texture;
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 35);
  const piece = new THREE.Group();
  piece.rotation.order = 'YXZ';
  scene.add(piece);

  const stock = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0 });
  const face = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0.01 });
  const jacket = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 0.061), [
    stock(0x653829),
    stock(0xe9d8be),
    stock(0xda956c),
    stock(0x813825),
    ...textures.map(face),
  ]);
  jacket.position.x = -0.55;
  piece.add(jacket);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.002, 2.54, 0.021), stock(0x2b2523));
  slit.position.x = 0.751;
  piece.add(slit);

  const uniforms = { uLabel: { value: discLabel() }, uSpin: { value: 0.18 }, uAngle: { value: 0 } };
  const wax = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: discVertex,
    fragmentShader: discFragment,
    side: THREE.DoubleSide,
  });
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.021, 1.288, 192), wax);
  disc.position.set(0.67, 0.012, 0);
  piece.add(disc);
  const edge = new THREE.Mesh(
    new THREE.CylinderGeometry(1.288, 1.288, 0.016, 192, 1, true),
    stock(0x40414a)
  );
  edge.rotation.x = Math.PI / 2;
  edge.position.copy(disc.position);
  piece.add(edge);
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xd2c3be, 1.12));
  const key = new THREE.DirectionalLight(0xfff9f2, 1.9);
  key.position.set(-3, 6, 8);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdddde7, 1.5);
  fill.position.set(3, 4, -7);
  scene.add(fill);
  stage.append(canvas);
  let available = true;
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    available = false;
    stage.classList.remove('has-gl');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    available = true;
    invalidate();
  });
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const frameHeight = Math.max(3.22, 4.27 / camera.aspect);
    camera.position.z = frameHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix();
    invalidate();
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  return (yaw, tilt, spin, travel) => {
    if (!available) return;
    piece.rotation.set(tilt, yaw, 0.125, 'YXZ');
    disc.position.x = edge.position.x = 0.67 + travel * 0.42;
    uniforms.uAngle.value = yaw;
    uniforms.uSpin.value = spin;
    renderer.render(scene, camera);
    stage.classList.add('has-gl');
  };
}
