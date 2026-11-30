// Synthesizes the placeholder game sound effects into src/assets/audio/sfx (run: node scripts/generate-sfx.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'audio', 'sfx');

let seed = 1234567;
const noise = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed / 0x7fffffff) * 2 - 1;
};

const env = (t, attack, decay) => (t < 0 ? 0 : t < attack ? t / attack : Math.exp(-(t - attack) / decay));
const TAU = Math.PI * 2;

function render(seconds, fn) {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = fn(i / RATE, i);
  return out;
}

/** Peak-normalizes and fades the tail so no sound ends with a click. */
function finish(samples, peak = 0.85) {
  const max = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0) || 1;
  const fade = Math.round(0.012 * RATE);
  return samples.map((s, i) => (s / max) * peak * Math.min(1, (samples.length - 1 - i) / fade));
}

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return buf;
}

const chip = (f, t) => Math.sin(TAU * f * t) + Math.sin(TAU * 3 * f * t) / 3 + Math.sin(TAU * 5 * f * t) / 5;
const bell = (f, t) => Math.sin(TAU * f * t) * env(t, 0.005, 0.5)
  + 0.5 * Math.sin(TAU * 2.76 * f * t) * env(t, 0.005, 0.22)
  + 0.25 * Math.sin(TAU * 5.4 * f * t) * env(t, 0.005, 0.1);

function matchStart() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  return render(1.4, (t) => {
    let s = 0;
    notes.forEach((f, i) => {
      const start = i * 0.12;
      const last = i === notes.length - 1;
      s += 0.5 * chip(f, t - start) * env(t - start, 0.01, last ? 0.45 : 0.18);
    });
    // Low "power on" sweep under the arpeggio
    s += 0.35 * Math.sin(TAU * (110 * t + 140 * t * t)) * env(t, 0.05, 0.25);
    s += 0.25 * bell(2093, t - 0.36);
    return s;
  });
}

function roundChange() {
  return render(1.1, (t) => (t >= 0 ? bell(783.99, t) : 0) + (t >= 0.18 ? bell(1046.5, t - 0.18) : 0));
}

function cardPlay() {
  let lp = 0;
  let phase = 0;
  return render(0.3, (t) => {
    lp += 0.3 * (noise() - lp);
    phase += TAU * (70 + 90 * Math.exp(-t / 0.03)) / RATE;
    return 0.9 * lp * env(t, 0.002, 0.035) + 0.8 * Math.sin(phase) * env(t, 0.003, 0.07);
  });
}

function cardDraw() {
  let lp = 0;
  let prev = 0;
  const T = 0.32;
  return render(T, (t) => {
    const a = 0.04 + 0.5 * (t / T);
    lp += a * (noise() - lp);
    const hp = lp - prev;
    prev = lp;
    const shape = Math.sin(Math.PI * Math.min(1, t / (T * 0.85))) ** 2;
    return hp * shape * 3 + 0.3 * Math.sin(TAU * 1800 * t) * env(t - 0.26, 0.002, 0.015);
  });
}

function hit() {
  let lp = 0;
  let phase = 0;
  return render(0.45, (t) => {
    lp += 0.45 * (noise() - lp);
    phase += TAU * (45 + 140 * Math.exp(-t / 0.05)) / RATE;
    const body = Math.sin(phase) * env(t, 0.002, 0.13);
    return Math.tanh(2.2 * (body + 0.8 * lp * env(t, 0.001, 0.03)));
  });
}

function powerUp() {
  let phase = 0;
  const sparkles = [[0.12, 2093], [0.22, 2637], [0.32, 3136], [0.42, 2637]];
  return render(0.85, (t) => {
    const f = 420 * Math.pow(1300 / 420, Math.min(1, t / 0.5)) * (1 + 0.02 * Math.sin(TAU * 18 * t));
    phase += (TAU * f) / RATE;
    let s = 0.7 * Math.sin(phase) * env(t, 0.02, 0.35);
    for (const [start, sf] of sparkles) s += 0.18 * Math.sin(TAU * sf * (t - start)) * env(t - start, 0.003, 0.08);
    return s;
  });
}

const SOUNDS = {
  'match-start': matchStart,
  'round-change': roundChange,
  'card-play': cardPlay,
  'card-draw': cardDraw,
  hit,
  'power-up': powerUp,
};

mkdirSync(OUT_DIR, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  const samples = finish(make());
  writeFileSync(join(OUT_DIR, `${name}.wav`), wav(samples));
  console.log(`${name}.wav  ${(samples.length / RATE).toFixed(2)}s`);
}
