import { fetchModelJson } from '../assets.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let smokeLayout;

export function getSmokeLayout() {
  smokeLayout ??= fetchModelJson('smoke-layout.json').catch(() => null);
  return smokeLayout;
}

export function smokeFrame(index, count, now, seed, dust) {
  const rate = dust ? 0.115 : 0.082;
  const age = (index / count + now * rate + seed * 0.137) % 1;
  const fade = Math.min(1, age * 9, (1 - age) * 3.8);
  return {
    age,
    opacity:
      fade *
      (dust ? 0.137 : 0.249) *
      (0.85 + 0.15 * Math.sin(seed * 5.8 + index * 2.9)),
    turn: 0.48 * Math.sin(now * 0.22 + index * 1.91 + seed),
  };
}
