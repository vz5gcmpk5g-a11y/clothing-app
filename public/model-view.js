// Viewer for the AI-generated 3D model (GLB). Rotate with drag, zoom with scroll or pinch.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function createModelView(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(80, 120, 160); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.0); rim.position.set(-120, 60, -120); scene.add(rim);

  let model = null, size = new THREE.Vector3(1, 1, 1);
  function frameModel() {
    const dist = Math.max(size.y, size.x / Math.max(0.5, camera.aspect)) / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.25;
    camera.position.set(dist * 0.45, size.y * 0.08, dist * 0.9);
    controls.target.set(0, 0, 0); controls.minDistance = dist * 0.25; controls.maxDistance = dist * 3;
    controls.update();
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    const first = renderer.domElement.width <= 1 || camera.aspect === 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (first && model) frameModel();
  }
  new ResizeObserver(resize).observe(container);

  function clear() {
    if (!model) return;
    scene.remove(model);
    model.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.dispose(); }); });
    model = null;
  }
  async function load(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    clear();
    model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const k = 100 / (box.getSize(new THREE.Vector3()).y || 1);   // normalise height
    model.scale.setScalar(k);
    model.position.copy(box.getCenter(new THREE.Vector3()).multiplyScalar(-k));
    size = box.getSize(new THREE.Vector3()).multiplyScalar(k);
    // Generated files omit metalness (glTF then means fully metallic): force matte fabric.
    model.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.side = THREE.DoubleSide; m.metalness = 0; m.roughness = Math.max(0.85, m.roughness ?? 1); m.needsUpdate = true; }); });
    scene.add(model);
    resize(); frameModel();
  }
  (function frame() { if (container.offsetParent) { controls.update(); renderer.render(scene, camera); } requestAnimationFrame(frame); })();
  return { load, clear, get loaded() { return !!model; } };
}
