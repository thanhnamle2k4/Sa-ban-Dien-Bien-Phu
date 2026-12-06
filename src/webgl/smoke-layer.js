import * as THREE from 'three';
import { getSmokeLayout, reducedMotion, smokeFrame } from '../effects/smoke.js';
import { modelUrl } from '../assets.js';

export function makeSmokeLayer(scene, camera, redraw, busy) {
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0,
        -0.5, 0.5, 0,
      ]),
      3
    )
  );
  mesh.setAttribute(
    'uv',
    new THREE.BufferAttribute(
      new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
      2
    )
  );
  let request,
    active,
    tick,
    selection = '',
    stamp = 0,
    time = 0;
  const layers = new Map();

  function prepare(key, layout, map) {
    const group = new THREE.Group();
    group.name = 'Khói chuyển động · ' + key;
    const particles = [];
    for (const [seed, source] of layout.world.entries()) {
      const count = source.dust ? 5 : 8;
      for (let index = 0; index < count; index++) {
        const material = new THREE.MeshBasicMaterial({
          map,
          color: source.dust ? 0xab9d87 : 0x615e5c,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          fog: true,
        });
        const puff = new THREE.Mesh(mesh, material);
        group.add(puff);
        particles.push({ puff, source, seed, index, count });
      }
    }
    group.visible = false;
    scene.add(group);
    return { group, particles };
  }

  function pulse(now) {
    if (!active || reducedMotion.matches) {
      tick = null;
      return;
    }
    tick = requestAnimationFrame(pulse);
    if (document.hidden || busy() || now - stamp < 42) return;
    time += stamp ? Math.min(0.09, (now - stamp) / 1000) : 0.042;
    stamp = now;
    redraw();
  }

  return {
    show(key) {
      selection = key;
      if (active) active.group.visible = false;
      active = null;
      if (tick != null) cancelAnimationFrame(tick);
      tick = null;
      if (!key) return;
      request ??= Promise.all([
        getSmokeLayout(),
        new THREE.TextureLoader()
          .loadAsync(modelUrl('airborne.png'))
          .catch(() => null),
      ]);
      request.then(([layout, map]) => {
        if (selection !== key || active || !layout?.[key] || !map) return;
        map.colorSpace = THREE.SRGBColorSpace;
        if (!layers.has(key)) layers.set(key, prepare(key, layout[key], map));
        active = layers.get(key);
        active.group.visible = true;
        time = 2.64;
        stamp = 0;
        redraw();
        if (!reducedMotion.matches) tick = requestAnimationFrame(pulse);
      });
    },
    orient() {
      if (!active) return;
      for (const { puff, source, seed, index, count } of active.particles) {
        const { age, opacity, turn } = smokeFrame(
          index,
          count,
          time,
          seed,
          source.dust
        );
        const { at, width, rise, drift } = source;
        const ripple =
          Math.sin(age * 8 + seed * 3.2 + time * 0.41) * width * 0.12 * age;
        puff.position.set(
          at[0] + drift * age * age + ripple,
          at[1] + rise * (0.08 + 0.92 * age),
          at[2] - drift * 0.36 * age - ripple * 0.64
        );
        const size = width * (0.53 + age * 1.28);
        puff.scale.set(size, size * (source.dust ? 0.52 : 0.93), 1);
        puff.quaternion.copy(camera.quaternion);
        puff.rotateZ(turn);
        const near = Math.min(
          1,
          Math.max(
            0,
            (puff.position.distanceTo(camera.position) / size - 0.43) * 1.3
          )
        );
        puff.material.opacity = opacity * near;
      }
    },
  };
}
