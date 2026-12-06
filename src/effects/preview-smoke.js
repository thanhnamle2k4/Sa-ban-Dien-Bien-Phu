import { getSmokeLayout, reducedMotion, smokeFrame } from './smoke.js';
import { modelUrl } from '../assets.js';

export function makePreviewSmoke(frame) {
  const layer = document.createElement('canvas');
  layer.className = 'preview-smoke';
  layer.setAttribute('aria-hidden', 'true');
  layer.hidden = true;
  frame.after(layer);
  const ctx = layer.getContext('2d');
  if (!ctx) return () => {};
  let request,
    img,
    epoch = 0,
    animation;
  let current = null;
  let lastDraw = -Infinity;
  const titles = { a1: 'a1-preview', hill: 'doc-lap-preview' };

  function paint(now) {
    if (!current || layer.hidden) return;
    if (!reducedMotion.matches && (document.hidden || now - lastDraw < 42)) {
      animation = requestAnimationFrame(paint);
      return;
    }
    lastDraw = now;
    const maxWidth = layer.clientWidth;
    const maxHeight = layer.clientHeight;
    if (!maxWidth || !maxHeight) return;
    const px = Math.min(1.4, window.devicePixelRatio || 1);
    const wpx = Math.round(maxWidth * px),
      hpx = Math.round(maxHeight * px);
    if (layer.width !== wpx || layer.height !== hpx) {
      layer.width = wpx;
      layer.height = hpx;
    }
    ctx.setTransform(px, 0, 0, px, 0, 0);
    ctx.clearRect(0, 0, maxWidth, maxHeight);
    const w = Math.min(
      maxWidth,
      (maxHeight * frame.naturalWidth) / frame.naturalHeight
    );
    const h = (w * frame.naturalHeight) / frame.naturalWidth;
    const left = (maxWidth - w) / 2,
      top = (maxHeight - h) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.clip();
    const time = reducedMotion.matches ? 2.64 : (now - epoch) / 1000 + 2.64;
    for (const { path, dust, seed } of current) {
      const count = dust ? 5 : 8;
      for (let i = 0; i < count; i++) {
        const { age, opacity, turn } = smokeFrame(i, count, time, seed, dust);
        const j = path.findIndex(
          (row, k) =>
            k > 0 &&
            row[0] >= age &&
            path[k - 1][0] <= age &&
            row[0] - path[k - 1][0] < 0.078
        );
        if (j < 0) continue;
        const a = path[j - 1],
          b = path[j];
        const t = (age - a[0]) / (b[0] - a[0]);
        const x = left + w * (a[1] + (b[1] - a[1]) * t),
          y = top + h * (a[2] + (b[2] - a[2]) * t);
        const d = w * (a[3] + (b[3] - a[3]) * t) * 0.62;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.globalAlpha = opacity * 0.84;
        ctx.filter = dust ? 'brightness(.9)' : 'brightness(.55)';
        const dh = d * (dust ? 0.48 : 0.87);
        ctx.drawImage(img, -d / 2, -dh / 2, d, dh);
        ctx.restore();
      }
    }
    ctx.restore();
    if (!reducedMotion.matches) animation = requestAnimationFrame(paint);
  }
  let generation = 0;
  return (key, preset) => {
    const token = ++generation;
    if (animation) cancelAnimationFrame(animation);
    layer.hidden = true;
    current = null;
    if (!titles[key]) return;
    request ??= Promise.all([
      getSmokeLayout(),
      new Promise((resolve) => {
        img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = modelUrl('airborne.png');
      }),
    ]);
    let started = false;
    function start() {
      request.then(([layout, loaded]) => {
        if (
          started ||
          generation !== token ||
          !loaded ||
          !frame.currentSrc.includes(`${titles[key]}-${preset}.jpg`)
        )
          return;
        current = layout?.[key]?.views[preset];
        if (!current?.length) return;
        started = true;
        epoch = performance.now();
        lastDraw = -Infinity;
        layer.hidden = false;
        paint(epoch);
      });
    }
    frame.addEventListener('load', start, { once: true });
    if (frame.complete && frame.naturalWidth) start();
  };
}
