// Preview 3D em alta qualidade do carro no menu/perfil do celular.
// Usa exatamente o mesmo modelo e acabamento metalico do host (`buildTruck` + `studioEnv`).
import * as THREE from 'three';
import { buildTruck, BODY_KINDS, setCarEnv } from '/host/render/models.js';

function makeStudioEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x162238);
  const addPanel = (color, x, y, z, w, h) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  addPanel(0xffffff, 0, 12, 0, 22, 22);
  addPanel(0xffe6ba, 12, 6, 8, 12, 8);
  addPanel(0x7cb8ff, -12, 5, -8, 14, 8);
  addPanel(0x283655, 0, -8, 0, 24, 24);
  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return rt;
}

export function createGaragePreview(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const envRt = makeStudioEnv(renderer);
  setCarEnv(envRt.texture);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.2, 60);
  camera.position.set(6.4, 3.6, 5.8);
  camera.lookAt(0, 1.35, 0);

  const hemi = new THREE.HemisphereLight(0xeef6ff, 0x222a3d, 1.15);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e0, 2.4);
  key.position.set(7, 11, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.camera.left = -5;
  key.shadow.camera.right = 5;
  key.shadow.camera.top = 5;
  key.shadow.camera.bottom = -5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7cc4ff, 1.15);
  rim.position.set(-8, 5, -6);
  scene.add(rim);

  // Plataforma circular escura com sombra suave
  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.26, 40),
    new THREE.MeshStandardMaterial({ color: 0x182235, roughness: 0.42, metalness: 0.35 })
  );
  stage.position.y = -0.13;
  stage.receiveShadow = true;
  scene.add(stage);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.55, 3.72, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.55 })
  );
  ring.position.y = 0.015;
  scene.add(ring);

  const root = new THREE.Group();
  scene.add(root);

  let truck = null;
  let currentKey = '';
  let raf = 0;
  let running = false;
  let yaw = 0.55;
  let lastT = 0;
  let dragging = false;
  let dragX = 0;
  let disposed = false;

  const onDown = (e) => { dragging = true; dragX = e.clientX; };
  const onMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragX;
    dragX = e.clientX;
    yaw += dx * 0.012;
  };
  const onUp = () => { dragging = false; };
  canvas.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });

  function resize() {
    if (disposed) return;
    const w = Math.max(160, canvas.clientWidth || 320);
    const h = Math.max(110, canvas.clientHeight || 180);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setCar(bodyIndex, hex) {
    if (disposed) return;
    const kind = BODY_KINDS[bodyIndex] || BODY_KINDS[0];
    const key = `${kind}|${hex}`;
    if (key === currentKey) return;
    currentKey = key;
    if (truck) {
      root.remove(truck.group);
      truck.body?.dispose?.();
      truck = null;
    }
    truck = buildTruck(hex, kind);
    truck.group.position.y = 0.05;
    root.add(truck.group);
    ring.material.color.set(hex);
    resize();
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (!running || disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
    lastT = now;
    if (!dragging) yaw += dt * 0.55;
    root.rotation.y = yaw;
    if (truck) truck.spin?.(dt * 1.4);
    renderer.render(scene, camera);
  }

  function start() {
    if (disposed || running) return;
    running = true;
    lastT = 0;
    resize();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (truck) { root.remove(truck.group); truck.body?.dispose?.(); truck = null; }
    envRt.dispose();
    renderer.dispose();
  }

  return { setCar, start, stop, resize, dispose };
}
