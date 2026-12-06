import { modelUrl, fetchModelJson } from './assets.js';
import { destinations, overviewElevation } from './destinations.js';
import { makePreviewSmoke } from './effects/preview-smoke.js';
import { reducedMotion } from './effects/smoke.js';

const overviewAlt = 'Sa bàn Mường Thanh nhìn từ trên cao';
const overviewAspect = 1100 / 675;

async function decodeImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
}

export function mountPreview(ui, catalog) {
  const { panel, pin, message } = ui;
  ui.showPreviewHelp();
  const frame = new Image();
  frame.className = 'preview-frame';
  frame.alt = overviewAlt;
  panel.prepend(frame);
  const previewSmoke = makePreviewSmoke(frame);
  const overviewImage = modelUrl('valley-relief.jpg');
  let mode = 'overview';
  let destination = 'a1';
  let generation = 0;
  let ready = false;
  let positions = {};

  function project(point) {
    const width = panel.clientWidth;
    const height = panel.clientHeight;
    const imageWidth = Math.min(width, height * overviewAspect);
    const imageHeight = imageWidth / overviewAspect;
    return {
      x:
        (((width - imageWidth) / 2 + (imageWidth * point.x) / 100) / width) *
        100,
      y:
        (((height - imageHeight) / 2 + (imageHeight * point.y) / 100) /
          height) *
        100,
    };
  }

  function refreshMarkers() {
    catalog.positionMarkers(
      (row) => (positions[row.id] ? project(positions[row.id]) : null),
      ready && mode === 'overview',
      catalog.hasSectorFilter
    );
  }

  function positionPin(zoomPlace = 'a1') {
    const point = project(
      positions[zoomPlace] ?? positions.a1 ?? { x: 51, y: 47 }
    );
    panel.style.setProperty('--a1-x', `${point.x}%`);
    panel.style.setProperty('--a1-y', `${point.y}%`);
    if (zoomPlace === 'a1') {
      pin.style.left = `${point.x}%`;
      pin.style.top = `${point.y}%`;
    }
  }

  function update() {
    ui.update(mode, destination, ready);
    pin.hidden = !ready || mode !== 'overview';
    refreshMarkers();
  }

  function leave() {
    generation++;
    mode = 'overview';
    destination = 'a1';
    frame.getAnimations().forEach((animation) => animation.cancel());
    previewSmoke(null);
    frame.src = overviewImage;
    frame.alt = overviewAlt;
    positionPin();
    message();
    update();
  }

  function displayView(key, view, url, alt) {
    frame.src = url;
    frame.alt = alt;
    previewSmoke(key, view);
    ui.selectPreset(key, view);
  }

  async function enter(key = 'a1') {
    if (!ready || mode !== 'overview') return;
    const place = destinations[key];
    const token = ++generation;
    destination = key;
    mode = 'loading';
    catalog.selectById(place.placeId);
    update();
    message(`Đang mở ${place.loadingName}…`);
    try {
      const approach =
        key === 'a1' ? modelUrl('approach-preview.jpg') : overviewImage;
      const close = modelUrl(`${place.previewPrefix}-${place.firstView}.jpg`);
      const animate = !reducedMotion.matches;
      await Promise.all(
        animate
          ? [decodeImage(approach), decodeImage(close)]
          : [decodeImage(close)]
      );
      if (token !== generation) return;
      if (animate) {
        positionPin(place.placeId);
        await frame.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(2.8)' }],
          { duration: 450, easing: 'ease-in' }
        ).finished;
        if (token !== generation) return;
        frame.src = approach;
        await frame.animate([{ opacity: 0.5 }, { opacity: 1 }], {
          duration: 310,
        }).finished;
        if (token !== generation) return;
      }
      displayView(key, place.firstView, close, place.previewAlt);
      mode = 'detail';
      message();
      update();
    } catch {
      if (token !== generation) return;
      leave();
      message('Tải ảnh chưa xong. Bấm Khám phá để thử lại.');
    }
  }

  async function selectView(key, view, label) {
    if (mode !== 'detail' || key !== destination) return;
    const token = ++generation;
    const place = destinations[key];
    const url = modelUrl(`${place.previewPrefix}-${view}.jpg`);
    try {
      await decodeImage(url);
      if (token !== generation) return;
      displayView(key, view, url, `${place.name} · ${label}`);
      message();
    } catch {
      if (token === generation)
        message('Chưa tải được góc nhìn. Bấm để thử lại.');
    }
  }

  ui.bind({
    enter,
    leave,
    visitCurrent: () => (mode === 'detail' ? leave() : enter()),
    view: selectView,
  });
  catalog.connect({
    refreshMarkers,
    showPlace(row) {
      const key = Object.keys(destinations).find(
        (id) => destinations[id].placeId === row.id
      );
      if (key && key !== 'a1') enter(key);
    },
  });
  function reproject() {
    if (mode === 'overview') positionPin();
    refreshMarkers();
  }
  new ResizeObserver(reproject).observe(panel);
  fetchModelJson('projected-places.json')
    .then((data) => {
      positions = data[overviewElevation] ?? {};
      reproject();
    })
    .catch((error) =>
      console.warn('Không tải được vị trí trên ảnh sa bàn.', error)
    );

  message('Đang tải ảnh toàn cảnh Mường Thanh…');
  frame.addEventListener(
    'load',
    () => {
      ready = true;
      panel.dataset.ready = 'true';
      message();
      reproject();
      update();
    },
    { once: true }
  );
  frame.addEventListener(
    'error',
    () => {
      if (!ready)
        message('Chưa tải được ảnh sa bàn. Tải lại trang để thử lại.');
    },
    { once: true }
  );
  frame.src = overviewImage;
}
