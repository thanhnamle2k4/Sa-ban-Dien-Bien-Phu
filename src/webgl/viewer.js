import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { destinations, overviewElevation } from '../destinations.js';
import { reducedMotion } from '../effects/smoke.js';
import { makeSmokeLayer } from './smoke-layer.js';
import {
  loadA1,
  loadAirport,
  loadHill,
  loadOverview,
  airportOrigin,
  hillOrigin,
} from './models.js';

const anchor = new THREE.Vector3(-4, 4.5, 62);
const regionalTarget = new THREE.Vector3(0, 14, 100);

export async function mountWebGL(ui, catalog) {
  const { panel, pin, home, message, selectPreset } = ui;
  if (typeof DecompressionStream !== 'function')
    throw new Error('Giải nén mô hình không được hỗ trợ.');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  let map;
  try {
    map = await loadOverview();
  } catch (error) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }
  renderer.domElement.setAttribute(
    'aria-label',
    'Mô hình 3D. Có thể dùng thanh điều khiển để đổi góc.'
  );

  const scene = new THREE.Scene();
  const terrainWorld = new THREE.Scene();
  terrainWorld.scale.y = overviewElevation;
  scene.add(terrainWorld);
  const overviewFog = new THREE.FogExp2(0x777061, 0.00036);
  const detailFog = new THREE.FogExp2(0xa3a19d, 0.0057);
  const hillFog = new THREE.FogExp2(0x84919a, 0.0062);
  scene.fog = overviewFog;
  const fill = new THREE.HemisphereLight(0xd6d9eb, 0x918075, 1.6);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xffddae, 2.05);
  sun.position.set(-50, 65, 8);
  sun.target.position.set(-4, 0, 62);
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {
    left: -31,
    right: 31,
    top: 29,
    bottom: -29,
    near: 8,
    far: 125,
  });
  sun.shadow.normalBias = 0.013;
  sun.shadow.bias = -0.00012;
  renderer.shadowMap.autoUpdate = false;
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.045, 6000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 0.24;
  controls.maxDistance = 3900;
  controls.zoomSpeed = 1.25;

  const { model: overview, proxy, airportProxy, hillProxy } = map;
  let detail;
  let detailRequest;
  let airportModel;
  let airportRequest;
  let airportSky;
  let hillModel;
  let hillRequest;
  let hillSky;
  let hillPoses;
  let airportPoses;
  let detailPoses;
  let surroundings;
  let destination = 'a1';
  let immersion = false;
  let requestId = 0;
  let mode = 'overview';
  let animation;
  const smoke = makeSmokeLayer(scene, camera, draw, () => Boolean(animation));

  function overviewPose() {
    const zoom = camera.aspect < 1.24 ? Math.min(2.3, 1.28 / camera.aspect) : 1;
    return {
      position: regionalTarget
        .clone()
        .add(new THREE.Vector3(-905, 1320, 1305).multiplyScalar(1.12 * zoom)),
      target: regionalTarget,
    };
  }

  function overlays() {
    const point = anchor
      .clone()
      .setY(anchor.y * overviewElevation)
      .project(camera);
    const visible =
      mode === 'overview' &&
      !animation &&
      Math.abs(point.x) < 0.93 &&
      Math.abs(point.y) < 0.89 &&
      point.z < 1;
    pin.hidden = !visible;
    if (visible) {
      pin.style.left = `${(point.x + 1) * 50}%`;
      pin.style.top = `${(1 - point.y) * 50}%`;
    }
    refreshMarkers();
    const north = new THREE.Vector3(0, 0, -1).applyQuaternion(
      camera.quaternion.clone().invert()
    );
    panel.style.setProperty(
      '--north-rotation',
      `${(Math.atan2(north.x, north.y) * 180) / Math.PI}deg`
    );
  }

  function draw() {
    smoke.orient();
    renderer.render(scene, camera);
    overlays();
  }

  function frame(pose) {
    camera.position.copy(pose.position);
    controls.target.copy(pose.target);
    controls.update();
    draw();
  }

  function cancelFlight() {
    if (animation) cancelAnimationFrame(animation.frame);
    animation = null;
    controls.enabled = true;
  }

  function fly(pose, duration, { onStep, onDone } = {}) {
    cancelFlight();
    animation = { frame: 0 };
    controls.enabled = false;
    pin.hidden = true;
    if (reducedMotion.matches) duration = 0;
    const startTarget = controls.target.clone();
    const startOffset = camera.position.clone().sub(startTarget);
    const finalOffset = pose.position.clone().sub(pose.target);
    const startDistance = startOffset.length();
    const finalDistance = finalOffset.length();
    const from = startOffset.normalize();
    const to = finalOffset.normalize();
    const start = performance.now();
    const startFov = camera.fov;
    function step(now) {
      const t = duration ? Math.min((now - start) / duration, 1) : 1;
      const k = t * t * (3 - 2 * t);
      onStep?.(t);
      camera.fov = startFov + ((pose.fov ?? 42) - startFov) * k;
      camera.updateProjectionMatrix();
      controls.target.lerpVectors(startTarget, pose.target, k);
      const distance = Math.exp(
        (1 - k) * Math.log(startDistance) + k * Math.log(finalDistance)
      );
      camera.position.copy(
        from
          .clone()
          .lerp(to, k)
          .normalize()
          .multiplyScalar(distance)
          .add(controls.target)
      );
      controls.update();
      if (t < 1) animation.frame = requestAnimationFrame(step);
      else {
        animation = null;
        controls.enabled = true;
        onDone?.();
      }
      draw();
    }
    if (duration) animation.frame = requestAnimationFrame(step);
    else step(start);
  }

  function refreshButtons() {
    ui.update(mode, destination, true);
  }

  function showDetail(visible) {
    if (visible === immersion) return;
    if (visible) {
      sun.target.position.set(-4, 0, 62);
      sun.position.set(-50, 65, 8);
      sun.shadow.camera.left = -31;
      sun.shadow.camera.right = 31;
      sun.shadow.camera.top = 29;
      sun.shadow.camera.bottom = -29;
      sun.shadow.camera.updateProjectionMatrix();
    }
    smoke.show(visible ? 'a1' : null);
    immersion = visible;
    detail.visible = visible;
    proxy.visible = !visible;
    surroundings?.toggle(visible);
    scene.fog = visible ? detailFog : overviewFog;
    scene.backgroundIntensity = 0.98;
    fill.intensity = visible ? 1.24 : 1.6;
    sun.intensity = visible ? 2.25 : 2.05;
    sun.castShadow = visible;
    renderer.shadowMap.enabled = visible;
    renderer.shadowMap.needsUpdate = visible;
  }

  function showAirport(visible) {
    if (!airportModel || airportModel.visible === visible) return;
    airportModel.visible = visible;
    airportProxy.visible = !visible;
    scene.background = visible ? airportSky : null;
    scene.environment = visible ? airportSky : null;
    scene.backgroundIntensity = visible ? 0.97 : 1;
    scene.environmentIntensity = visible ? 0.52 : 1;
    scene.fog = visible ? detailFog : overviewFog;
    fill.intensity = visible ? 1.52 : 1.6;
    sun.intensity = visible ? 2.24 : 2.05;
    if (visible) {
      sun.target.position
        .copy(airportOrigin)
        .add(new THREE.Vector3(10.2, 1.5, 16.5));
      sun.position
        .copy(sun.target.position)
        .add(new THREE.Vector3(58, 54, -39));
      sun.shadow.camera.left = -25;
      sun.shadow.camera.right = 25;
      sun.shadow.camera.top = 36;
      sun.shadow.camera.bottom = -36;
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.castShadow = visible;
    renderer.shadowMap.enabled = visible;
    renderer.shadowMap.needsUpdate = visible;
  }

  function showHill(visible) {
    if (!hillModel || hillModel.visible === visible) return;
    smoke.show(visible ? 'hill' : null);
    hillModel.visible = visible;
    hillProxy.visible = !visible;
    scene.background = visible ? hillSky : null;
    scene.environment = visible ? hillSky : null;
    scene.environmentIntensity = visible ? 0.42 : 1;
    scene.fog = visible ? hillFog : overviewFog;
    scene.backgroundIntensity = visible ? 0.94 : 1;
    controls.maxPolarAngle = Math.PI * (visible ? 0.56 : 0.485);
    sun.color.setHex(visible ? 0xffd0a0 : 0xffddae);
    fill.intensity = visible ? 1.49 : 1.6;
    sun.intensity = visible ? 2.42 : 2.05;
    if (visible) {
      sun.target.position
        .copy(hillOrigin)
        .add(new THREE.Vector3(3.5, 4.3, -5.3));
      sun.position
        .copy(sun.target.position)
        .add(new THREE.Vector3(56, 38, -33));
      Object.assign(sun.shadow.camera, {
        left: -16,
        right: 16,
        top: 16,
        bottom: -16,
      });
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.castShadow = visible;
    renderer.shadowMap.enabled = visible;
    renderer.shadowMap.needsUpdate = visible;
  }

  function selectView(sceneKey, view, arriving = false) {
    if (mode !== 'detail' || sceneKey !== destination) return;
    const settings = viewSettings[sceneKey];
    const pose = settings.poses().get(view);
    if (!pose) return;
    selectPreset(sceneKey, view);
    if (!arriving) {
      fly(pose, settings.presetDuration);
      return;
    }
    const currentRelief = terrainWorld.scale.y;
    ui.enablePresets(sceneKey, false);
    fly(pose, settings.arrivalDuration, {
      onStep(time) {
        const progress = Math.min(time / settings.revealAt, 1);
        const blend = progress * progress * (3 - 2 * progress);
        terrainWorld.scale.y = currentRelief + (1 - currentRelief) * blend;
        if (progress === 1) settings.show(true);
      },
      onDone() {
        ui.enablePresets(sceneKey, true);
      },
    });
  }

  async function enter(next = 'a1') {
    if (mode !== 'overview') return;
    destination = next;
    const isAirport = next === 'airport';
    catalog.selectById(destinations[next].placeId);
    const token = ++requestId;
    mode = 'loading';
    refreshButtons();
    message(`Đang tải mô hình ${destinations[next].loadingName}…`);
    try {
      if (next === 'hill') {
        if (!hillModel) {
          hillRequest ??= loadHill()
            .then(({ model, poses, sky }) => {
              hillModel = model;
              hillPoses = poses;
              hillSky = sky;
              terrainWorld.add(model);
            })
            .catch((error) => {
              hillRequest = null;
              throw error;
            });
          await hillRequest;
        }
      } else if (isAirport && !airportModel) {
        airportRequest ??= loadAirport()
          .then(({ model, poses, sky }) => {
            airportModel = model;
            airportPoses = poses;
            airportSky = sky;
            terrainWorld.add(model);
          })
          .catch((error) => {
            airportRequest = null;
            throw error;
          });
        await airportRequest;
      } else if (next === 'a1' && !detail) {
        detailRequest ??= loadA1(scene, overview)
          .then(({ model, poses, context }) => {
            detail = model;
            detailPoses = poses;
            surroundings = context;
            terrainWorld.add(model);
            panel.dataset.detail = 'ready';
          })
          .catch((error) => {
            detailRequest = null;
            throw error;
          });
        await detailRequest;
      }
      if (token !== requestId) return;
      cancelFlight();
      clearDetail();
      mode = 'detail';

      message();
      refreshButtons();
      selectView(next, destinations[next].firstView, true);
    } catch (error) {
      if (token !== requestId) return;
      console.warn('Không tải được mô hình địa điểm.', error);
      mode = 'overview';
      destination = 'a1';
      refreshButtons();
      message('Tải mô hình chưa thành công. Bấm địa điểm để thử lại.');
      draw();
    }
  }

  function clearDetail() {
    if (detail) showDetail(false);
    showAirport(false);
    showHill(false);
  }

  function leave() {
    requestId++;
    mode = 'overview';
    destination = 'a1';
    refreshButtons();
    message();
    const startRelief = terrainWorld.scale.y;
    fly(overviewPose(), 1550, {
      onStep(time) {
        if (time < 0.28) return;
        clearDetail();
        const progress = (time - 0.28) / 0.72;
        const blend = progress * progress * (3 - 2 * progress);
        terrainWorld.scale.y =
          startRelief + (overviewElevation - startRelief) * blend;
      },
    });
  }

  function refreshMarkers() {
    catalog.positionMarkers(
      (row) => {
        const point = new THREE.Vector3(
          row.x,
          ((row.alt - 470) / 10) * overviewElevation + 1,
          -row.y
        ).project(camera);
        return { x: (point.x + 1) * 50, y: (1 - point.y) * 50, z: point.z };
      },
      mode === 'overview' && !animation,
      camera.position.distanceTo(controls.target) < 520
    );
  }
  function showPlace(row) {
    if (mode !== 'overview' || typeof row.x !== 'number') return;
    if (row.id === 'san-bay') {
      enter('airport');
      return;
    }
    if (row.id === 'doc-lap') {
      enter('hill');
      return;
    }
    clearDetail();
    terrainWorld.scale.y = overviewElevation;
    const target = new THREE.Vector3(
      row.x,
      ((row.alt - 470) / 10) * overviewElevation,
      -row.y
    );
    fly(
      {
        position: target.clone().add(new THREE.Vector3(-112, 145, 178)),
        target,
      },
      1050
    );
    home.disabled = false;
  }

  function zoom(multiplier) {
    if (animation) return;
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(
      Math.max(
        controls.minDistance,
        Math.min(controls.maxDistance, offset.length() * multiplier)
      )
    );
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }

  function resize() {
    camera.aspect = panel.clientWidth / panel.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(panel.clientWidth, panel.clientHeight, false);
  }

  const viewSettings = {
    a1: {
      poses: () => detailPoses,
      show: showDetail,
      revealAt: 0.69,
      arrivalDuration: 2200,
      presetDuration: 580,
    },
    airport: {
      poses: () => airportPoses,
      show: showAirport,
      revealAt: 0.72,
      arrivalDuration: 2050,
      presetDuration: 780,
    },
    hill: {
      poses: () => hillPoses,
      show: showHill,
      revealAt: 0.72,
      arrivalDuration: 1850,
      presetDuration: 800,
    },
  };
  terrainWorld.add(overview);
  try {
    resize();
    frame(overviewPose());
  } catch (error) {
    controls.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }

  panel.prepend(renderer.domElement);
  ui.bind({
    enter,
    leave,
    visitCurrent: () => (mode === 'detail' ? leave() : enter()),
    view: (key, view) => selectView(key, view),
    zoom,
  });
  catalog.connect({ showPlace, refreshMarkers });
  controls.addEventListener('change', () => {
    if (
      mode === 'detail' &&
      !animation &&
      camera.position.distanceTo(controls.target) >
        (destination === 'a1' ? 100 : 330)
    )
      leave();
    if (!animation) draw();
  });
  new ResizeObserver(() => {
    resize();
    draw();
  }).observe(panel);
  panel.dataset.ready = 'true';
  message();
  refreshButtons();
}
