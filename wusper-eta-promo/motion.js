/** Time-pure easing. No randomness, no residual state. */

export const STAGE = { w: 2560, h: 1440, cx: 1280, cy: 720 };

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function remap(t, a, b) {
  if (b === a) return t >= b ? 1 : 0;
  return clamp((t - a) / (b - a), 0, 1);
}

export function easeOutExpo(t) {
  t = clamp(t, 0, 1);
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function easeOutQuart(t) {
  t = clamp(t, 0, 1);
  return 1 - Math.pow(1 - t, 4);
}

export function easeInExpo(t) {
  t = clamp(t, 0, 1);
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
}

export function easeInCubic(t) {
  t = clamp(t, 0, 1);
  return t * t * t;
}

export function easeInOutCubic(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeInOutQuart(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

export function easeInOutSine(t) {
  t = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

/** Underdamped step toward 1. zeta < 1. Overshoot stays under ~1% at zeta 0.88. */
export function spring01(t, freq = 2.6, zeta = 0.88) {
  if (t <= 0) return 0;
  const z = Math.min(zeta, 0.98);
  const w0 = Math.PI * 2 * freq;
  const wd = w0 * Math.sqrt(1 - z * z);
  const e = Math.exp(-z * w0 * t);
  return 1 - e * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t));
}

/** Superpose step responses so retargeting stays a pure function of t. */
export function springTrack(t, keys, freq, zeta) {
  let v = keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const delta = keys[i].v - keys[i - 1].v;
    v += delta * spring01(t - keys[i].t, freq, zeta);
  }
  return v;
}

/** Absolute keyframes. Each key after the first eases from the previous value. */
export function keyed(t, keys, ease) {
  let v = keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    const prev = keys[i - 1].v;
    const dur = k.dur ?? 0.5;
    if (t < k.t) break;
    if (t >= k.t + dur) {
      v = k.v;
      continue;
    }
    const p = ease((t - k.t) / dur);
    v = prev + (k.v - prev) * p;
    break;
  }
  return v;
}

export function arcPoint(u, from, to, bend) {
  const x = from[0] + (to[0] - from[0]) * u;
  const y = from[1] + (to[1] - from[1]) * u - Math.sin(Math.PI * u) * bend;
  return [x, y];
}

/**
 * Camera in stage pixels. translate + scale around stage center, then rotateX/Y.
 * Boundaries are continuous; the whip is a fast cubic swing, not a one-frame pop.
 */
export function camera(t) {
  let s = 1;
  let x = 0;
  let y = 0;
  let rx = 0;
  let ry = 0;

  if (t < 2) {
    s = lerp(1.04, 1.14, easeOutQuart(remap(t, 0, 2)));
  } else if (t < 5.5) {
    const pull = easeOutQuart(remap(t, 2, 3.3));
    s = lerp(1.14, 1, pull);
    if (t > 3.3) s = lerp(1, 0.99, easeInOutCubic(remap(t, 3.3, 5.5)));
    y = lerp(0, 6, easeInOutCubic(remap(t, 2, 5.5)));
  } else if (t < 12.5) {
    const p = spring01(t - 5.5, 2.4, 0.9);
    s = lerp(0.99, 1, p);
    if (t < 8) y = lerp(6, 0, easeOutQuart(remap(t, 5.5, 6.5)));
    else y = lerp(0, 18, easeInOutSine(remap(t, 8, 12.4)));
  } else if (t < 17.5) {
    s = lerp(1, 1.04, easeInOutCubic(remap(t, 12.55, 14.1)));
    s = lerp(s, 1, easeInOutCubic(remap(t, 16.8, 17.5)));
    const tiltIn = easeOutQuart(remap(t, 12.55, 13.25));
    const tiltOut = easeInOutCubic(remap(t, 15.55, 16.85));
    rx = 7 * tiltIn * (1 - tiltOut);
    const dip = lerp(18, -20, easeInOutCubic(remap(t, 15.15, 16.35)));
    y = lerp(dip, 0, easeInOutCubic(remap(t, 16.7, 17.5)));
    if (t < 15.15) y = 18;
  } else if (t < 21.5) {
    s = lerp(1, 1.05, easeInOutCubic(remap(t, 19.5, 21.3)));
    x = Math.sin(remap(t, 17.5, 19.5) * Math.PI) * -22;
    y = 0;
  } else if (t < 25.55) {
    if (t < 23.55) ry = lerp(0, -13, easeInOutCubic(remap(t, 21.55, 23.55)));
    else ry = lerp(-13, 9, easeInOutCubic(remap(t, 23.55, 25.45)));
    if (t < 23.15) s = lerp(1.05, 0.9, easeInOutCubic(remap(t, 21.5, 23.15)));
    else s = lerp(0.9, 1.0, easeInOutCubic(remap(t, 24.15, 25.5)));
    x = lerp(0, -80, easeInOutCubic(remap(t, 21.5, 23.2)));
    y = lerp(0, 16, easeInOutCubic(remap(t, 21.5, 23.2)));
  } else {
    const p = easeInOutCubic(remap(t, 25.55, 26.7));
    ry = lerp(9, 0, p);
    s = lerp(1.0, 1, p);
    x = lerp(-80, 0, p);
    y = lerp(16, 0, p);
  }

  if (t >= 5.32 && t < 5.5) x = easeInCubic(remap(t, 5.32, 5.5)) * -52;
  else if (t >= 5.5 && t < 5.86) x = (1 - easeOutQuart(remap(t, 5.5, 5.86))) * -52;

  return { s, x, y, rx, ry };
}

export function screenToWorld(sx, sy, cam) {
  const { cx, cy } = STAGE;
  return {
    x: cx + (sx - cam.x - cx) / cam.s,
    y: cy + (sy - cam.y - cy) / cam.s,
  };
}

export function worldToScreen(x, y, cam) {
  const { cx, cy } = STAGE;
  const ry = (cam.ry * Math.PI) / 180;
  const rx = (cam.rx * Math.PI) / 180;
  let X = (x - cx) * cam.s;
  let Y = (y - cy) * cam.s;
  let Z = 0;
  const x1 = X * Math.cos(ry) + Z * Math.sin(ry);
  const z1 = -X * Math.sin(ry) + Z * Math.cos(ry);
  const y2 = Y * Math.cos(rx) - z1 * Math.sin(rx);
  const z2 = Y * Math.sin(rx) + z1 * Math.cos(rx);
  const persp = 1800;
  const w = persp / (persp - z2);
  return { x: cx + x1 * w + cam.x, y: cy + y2 * w + cam.y };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function scrambleDigit(t, lockAt, final, seed) {
  if (t >= lockAt) return String(final);
  const n = Math.floor(t * 22);
  const u = mulberry32((seed + n * 997) >>> 0)();
  return String(Math.floor(u * 10));
}
