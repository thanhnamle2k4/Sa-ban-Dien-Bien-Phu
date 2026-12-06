import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchModelFile, fetchModelJson, modelUrl } from '../assets.js';
import { destinations } from '../destinations.js';
import { createA1Surroundings } from './a1-surroundings.js';

export const airportOrigin = new THREE.Vector3(-172, 0, -96);
export const hillOrigin = new THREE.Vector3(-116.6094, 0, -362.9468);

const loader = new GLTFLoader();
const a1Views = {
  10: { distance: 3.2 },
  '02': { distance: 0.58 },
  '04': { distance: 0.95 },
  11: { distance: 1.7 },
};

async function parseCompressedModel(stream) {
  const bytes = await new Response(
    stream.pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer();
  return loader.parseAsync(bytes, '');
}

async function loadCompressedModel(filename) {
  return parseCompressedModel((await fetchModelFile(filename)).body);
}

function cameraPoses(gltf, views) {
  gltf.scene.updateMatrixWorld(true);
  const poses = new Map();
  for (const camera of gltf.cameras) {
    const key = camera.name.slice(0, 2);
    const view = views[key];
    if (!view) continue;
    const position = camera.getWorldPosition(new THREE.Vector3());
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const target = position.clone().addScaledVector(direction, view.distance);
    poses.set(key, { position, target, fov: view.fov });
  }
  if (poses.size !== Object.keys(views).length)
    throw new Error('Thiếu góc máy trong mô hình.');
  return poses;
}

async function loadSky(filename) {
  const sky = await new THREE.TextureLoader()
    .loadAsync(modelUrl(filename))
    .catch(() => null);
  if (sky) {
    sky.mapping = THREE.EquirectangularReflectionMapping;
    sky.colorSpace = THREE.SRGBColorSpace;
  }
  return sky;
}

export async function loadOverview() {
  const { scene: model } = await loadCompressedModel('muong-thanh.bin');
  const proxy = model.getObjectByName('A1_Proxy');
  const airportProxy = model.getObjectByName('Airport_Proxy');
  const hillProxy = model.getObjectByName('Doc_Lap_Proxy');
  if (!proxy || !airportProxy || !hillProxy)
    throw new Error('Thiếu vùng chuyển cảnh trên sa bàn.');
  return { model, proxy, airportProxy, hillProxy };
}

export async function loadA1(scene, overview) {
  const { parts } = await fetchModelJson('a1-parts.json');
  const buffers = await Promise.all(
    parts.map(async (part) => (await fetchModelFile(part)).arrayBuffer())
  );
  const gltf = await parseCompressedModel(new Blob(buffers).stream());
  const poses = cameraPoses(gltf, a1Views);
  const model = gltf.scene;
  model.visible = false;
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  const nearGround =
    overview.getObjectByName('Lưới_cận_trung_tâm_·_cao_độ_DEM') ??
    overview.children.find((node) => node.name.startsWith('Lưới'));
  const context = await createA1Surroundings(scene, nearGround).catch(
    (error) => {
      console.warn('Không tải được lớp chi tiết quanh A1.', error);
      return null;
    }
  );
  return { model, poses, context };
}

export async function loadAirport() {
  const [gltf, views, sky] = await Promise.all([
    loader.loadAsync(modelUrl('airfield.glb')),
    fetchModelJson('airfield-poses.json'),
    loadSky('airfield-sky.jpg'),
  ]);
  const model = gltf.scene;
  model.name = `${destinations.airport.name} · 1954`;
  model.scale.setScalar(0.1);
  model.position.copy(airportOrigin);
  model.visible = false;
  const poses = cameraPoses(gltf, views);
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.receiveShadow = true;
    node.castShadow = /Dakota|Lán|Kiện|Pallet|Đường_ghép/.test(node.name);
  });
  return { model, poses, sky };
}

export async function loadHill() {
  const [gltf, views, sky] = await Promise.all([
    loadCompressedModel('doc-lap.bin'),
    fetchModelJson('doc-lap-poses.json'),
    loadSky('doc-lap-sky.jpg'),
  ]);
  const model = gltf.scene;
  model.name = `${destinations.hill.name} · 1954`;
  model.scale.setScalar(0.1);
  model.position.copy(hillOrigin);
  model.visible = false;
  const poses = cameraPoses(gltf, views);
  model.traverse((node) => {
    if (!node.isMesh) return;
    const materials = [node.material].flat();
    if (
      materials.some((material) => material.name.startsWith('Khói bụi rìa tơi'))
    ) {
      node.visible = false;
      return;
    }
    if (materials.some((material) => material.transparent)) {
      for (const material of materials) material.depthWrite = false;
      node.renderOrder = 3;
      return;
    }
    node.receiveShadow = true;
    node.castShadow = !materials.some((material) =>
      material.name.startsWith('Đất đồi')
    );
  });
  return { model, poses, sky };
}
