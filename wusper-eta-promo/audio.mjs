import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { SFX, DURATION } from "./timeline.js";

const SR = 48000;
const N = Math.floor(SR * DURATION);
const L = new Float64Array(N);
const R = new Float64Array(N);

function noise(i, seed) {
  let x = Math.imul(i + 1, 374761393) + Math.imul(seed, 668265263);
  x = (x ^ (x >>> 13)) >>> 0;
  x = Math.imul(x, 1274126177) >>> 0;
  return (x / 4294967296) * 2 - 1;
}

function write(t0, dur, fn) {
  const s0 = Math.floor(t0 * SR);
  const n = Math.floor(dur * SR);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx < 0 || idx >= N) continue;
    const t = i / SR;
    const attack = Math.min(1, i / 18);
    const s = fn(t, i) * attack;
    L[idx] += s;
    const idxR = idx + 8;
    if (idxR < N) R[idxR] += s * 0.94;
    else R[idx] += s * 0.94;
  }
}

function tick(freq, amp) {
  return (t) => Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 48) * amp;
}

function glass(amp) {
  return (t, i) =>
    (Math.sin(2 * Math.PI * 2340 * t) * Math.exp(-t * 26) +
      Math.sin(2 * Math.PI * 3520 * t) * Math.exp(-t * 32) * 0.4 +
      noise(i, 9) * Math.exp(-t * 90) * 0.18) *
    amp;
}

function grain(amp, seed) {
  return (t, i) => noise(i, seed) * Math.exp(-t * 38) * amp;
}

let whooshLp = 0;
function whoosh(amp) {
  whooshLp = 0;
  return (t, i) => {
    const dur = 0.4;
    const env = Math.sin(Math.PI * Math.min(1, t / dur)) ** 1.15;
    const white = noise(i, 4);
    const cutoff = 0.06 + 0.4 * Math.sin(Math.PI * Math.min(1, t / dur));
    whooshLp += (white - whooshLp) * cutoff;
    return whooshLp * env * amp;
  };
}

function chord(amp) {
  const freqs = [196, 293.66, 392, 493.88];
  return (t) => {
    const env = Math.exp(-t * 1.35) * (1 - Math.exp(-t * 40));
    let s = 0;
    for (const f of freqs) s += Math.sin(2 * Math.PI * f * t);
    return (s / freqs.length) * env * amp;
  };
}

for (const ev of SFX) {
  const amp = ev.amp ?? 0.2;
  if (ev.type === "tick") write(ev.t, 0.08, tick(ev.freq || 1568, amp));
  else if (ev.type === "glass") write(ev.t, 0.2, glass(amp));
  else if (ev.type === "grain") write(ev.t, 0.09, grain(amp, Math.round(ev.t * 1000)));
  else if (ev.type === "whoosh") write(ev.t, 0.42, whoosh(amp));
  else if (ev.type === "chord") write(ev.t, 1.6, chord(amp));
}

for (let i = 0; i < N; i++) {
  const t = i / SR;
  if (t < 6.05 || t > 28.3) continue;
  const envIn = Math.min(1, (t - 6.05) / 1.5);
  const envOut = Math.min(1, (28.3 - t) / 1.8);
  const env = envIn * envOut * 0.09;
  const s = Math.sin(2 * Math.PI * 196 * t) * 0.65 + Math.sin(2 * Math.PI * 293.66 * t) * 0.35;
  L[i] += s * env;
  R[i] += s * env * 0.96;
}

function pcm(x) {
  const y = Math.tanh(x * 1.35);
  return Math.max(-32767, Math.min(32767, Math.round(y * 32767)));
}

const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0);
buf.writeUInt32LE(36 + N * 4, 4);
buf.write("WAVE", 8);
buf.write("fmt ", 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write("data", 36);
buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(pcm(L[i]), 44 + i * 4);
  buf.writeInt16LE(pcm(R[i]), 46 + i * 4);
}

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "out", "bed.wav");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, buf);
console.log("wrote", out, buf.length);
