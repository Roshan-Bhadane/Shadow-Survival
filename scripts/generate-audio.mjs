// Generates all procedural 16-bit mono PCM WAV audio effects for SHADOW SURVIVAL.
// Run with: node scripts/generate-audio.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'assets', 'audio');
const SR = 44100;

mkdirSync(OUT_DIR, { recursive: true });

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeWav(filename, samples) {
  // Soft-limit & normalize peak slightly below clipping
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0.96 ? 0.94 / peak : 1.0;

  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20);  // PCM format
  buf.writeUInt16LE(1, 22);  // Mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28); // Byte rate
  buf.writeUInt16LE(2, 32);  // Block align
  buf.writeUInt16LE(16, 34); // Bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * gain));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  writeFileSync(join(OUT_DIR, filename), buf);
}

function makeBuf(duration) {
  return new Float32Array(Math.floor(SR * duration));
}

function lowpass(arr, alpha) {
  let y = 0;
  for (let i = 0; i < arr.length; i++) {
    y += alpha * (arr[i] - y);
    arr[i] = y;
  }
  return arr;
}

function highpass(arr, alpha) {
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < arr.length; i++) {
    const y = alpha * (prevY + arr[i] - prevX);
    prevX = arr[i];
    prevY = y;
    arr[i] = y;
  }
  return arr;
}

function envAD(t, attack, decay) {
  if (t < 0) return 0;
  if (t < attack) return t / Math.max(0.0001, attack);
  return Math.exp(-(t - attack) / Math.max(0.0001, decay));
}

// --- Weapon shots ---
function genPistol() {
  const rand = mulberry32(1);
  const out = makeBuf(0.24);
  const noise = makeBuf(0.24);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    noise[i] = (rand() * 2 - 1) * envAD(t, 0.001, 0.042);
    const freq = 260 * Math.exp(-t * 28) + 65;
    out[i] = Math.sin(2 * Math.PI * freq * t) * envAD(t, 0.001, 0.045) * 0.72;
  }
  lowpass(noise, 0.42);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] + noise[i] * 1.15) * 1.4) * 0.92;
  writeWav('pistol.wav', out);
}

function genShotgun() {
  const rand = mulberry32(2);
  const out = makeBuf(0.52);
  const crack = makeBuf(0.52);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const n = rand() * 2 - 1;
    crack[i] = n * envAD(t, 0.0015, 0.095);
    const sub = Math.sin(2 * Math.PI * (140 * Math.exp(-t * 16) + 38) * t) * envAD(t, 0.0015, 0.14);
    const tail = n * envAD(t, 0.012, 0.16) * 0.35;
    out[i] = sub * 0.95 + tail;
  }
  lowpass(crack, 0.32);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    let s = Math.tanh((out[i] + crack[i] * 1.25) * 1.55) * 0.92;
    // Pump rattle hint near end
    if (t > 0.30 && t < 0.36) {
      s += (rand() * 2 - 1) * 0.08 * Math.sin((t - 0.30) * Math.PI / 0.06);
    }
    out[i] = s;
  }
  writeWav('shotgun.wav', out);
}

function genRifle() {
  const rand = mulberry32(3);
  const out = makeBuf(0.22);
  const noise = makeBuf(0.22);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    noise[i] = (rand() * 2 - 1) * envAD(t, 0.0008, 0.036);
    const body = Math.sin(2 * Math.PI * (220 * Math.exp(-t * 32) + 80) * t) * envAD(t, 0.001, 0.038);
    const mech = (t > 0.03 && t < 0.055) ? Math.sin(2 * Math.PI * 1950 * t) * 0.12 * envAD(t - 0.03, 0.001, 0.01) : 0;
    out[i] = body * 0.72 + mech;
  }
  lowpass(noise, 0.5);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] + noise[i] * 1.2) * 1.6) * 0.9;
  writeWav('rifle.wav', out);
}

function genSniper() {
  const rand = mulberry32(4);
  const out = makeBuf(0.75);
  const boom = makeBuf(0.75);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const n = rand() * 2 - 1;
    boom[i] = n * envAD(t, 0.001, 0.21);
    const crack = Math.sin(2 * Math.PI * (340 * Math.exp(-t * 22) + 42) * t) * envAD(t, 0.001, 0.16);
    const echo = n * envAD(t - 0.14, 0.01, 0.24) * 0.22;
    out[i] = crack * 0.85 + echo;
  }
  lowpass(boom, 0.26);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] + boom[i] * 1.4) * 1.7) * 0.94;
  writeWav('sniper.wav', out);
}

function genHmg() {
  const rand = mulberry32(5);
  const out = makeBuf(0.28);
  const noise = makeBuf(0.28);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    noise[i] = (rand() * 2 - 1) * envAD(t, 0.001, 0.055);
    const thump = Math.sin(2 * Math.PI * (170 * Math.exp(-t * 24) + 55) * t) * envAD(t, 0.001, 0.068);
    out[i] = thump * 0.85;
  }
  lowpass(noise, 0.36);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh((out[i] + noise[i] * 1.25) * 1.6) * 0.92;
  writeWav('hmg.wav', out);
}

function genReload() {
  const rand = mulberry32(6);
  const out = makeBuf(0.48);
  const clickAt = (t0, freq, amp, dec) => {
    for (let i = 0; i < out.length; i++) {
      const t = i / SR - t0;
      if (t < 0 || t > 0.08) continue;
      const metallic = (Math.sin(2 * Math.PI * freq * t) + 0.5 * Math.sin(2 * Math.PI * freq * 2.13 * t)) * envAD(t, 0.001, dec);
      const scrape = (rand() * 2 - 1) * 0.45 * envAD(t, 0.001, dec * 1.4);
      out[i] += (metallic + scrape) * amp;
    }
  };
  clickAt(0.02, 720, 0.5, 0.015);
  clickAt(0.18, 960, 0.55, 0.014);
  clickAt(0.32, 1340, 0.72, 0.02);
  clickAt(0.34, 520, 0.42, 0.025);
  writeWav('reload.wav', out);
}

function genEmpty() {
  const rand = mulberry32(7);
  const out = makeBuf(0.11);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const tone = (Math.sin(2 * Math.PI * 1650 * t) * 0.6 + Math.sin(2 * Math.PI * 2400 * t) * 0.3) * envAD(t, 0.0005, 0.012);
    const snap = (rand() * 2 - 1) * 0.35 * envAD(t, 0.0005, 0.006);
    out[i] = tone + snap;
  }
  writeWav('empty.wav', out);
}

// --- Zombies & Player ---
function genZombieGrowl() {
  const rand = mulberry32(8);
  const out = makeBuf(0.72);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const env = Math.sin(Math.min(1, t / 0.1) * Math.PI / 2) * Math.exp(-Math.max(0, t - 0.18) / 0.32);
    const pitch = 92 + 18 * Math.sin(2 * Math.PI * 5.2 * t) - 22 * t;
    phase += (2 * Math.PI * Math.max(40, pitch)) / SR;
    const saw = ((phase / (2 * Math.PI)) % 1) * 2 - 1;
    const am = 0.55 + 0.45 * Math.sin(2 * Math.PI * 28 * t);
    out[i] = (saw * 0.55 + (rand() * 2 - 1) * 0.35) * am * env * 0.85;
  }
  lowpass(out, 0.14);
  writeWav('zombie_growl.wav', out);
}

function genZombieHit() {
  const rand = mulberry32(9);
  const out = makeBuf(0.16);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const thud = Math.sin(2 * Math.PI * (180 * Math.exp(-t * 25) + 52) * t) * envAD(t, 0.001, 0.045);
    const squish = (rand() * 2 - 1) * envAD(t, 0.002, 0.032) * 0.55;
    out[i] = thud * 0.72 + squish;
  }
  lowpass(out, 0.35);
  writeWav('zombie_hit.wav', out);
}

function genZombieDie() {
  const rand = mulberry32(10);
  const out = makeBuf(0.46);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const env = envAD(t, 0.015, 0.22);
    const pitch = 135 * Math.exp(-t * 3.1) + 42;
    phase += (2 * Math.PI * pitch) / SR;
    const rasp = Math.sin(phase) + 0.5 * Math.sin(phase * 2.02) + (rand() * 2 - 1) * 0.45;
    out[i] = rasp * env * 0.45;
  }
  lowpass(out, 0.18);
  writeWav('zombie_die.wav', out);
}

function genPlayerHurt() {
  const rand = mulberry32(11);
  const out = makeBuf(0.28);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const punch = Math.sin(2 * Math.PI * (145 * Math.exp(-t * 18) + 48) * t) * envAD(t, 0.001, 0.09);
    const grunt = Math.sin(2 * Math.PI * (240 - 110 * t) * t) * envAD(t, 0.01, 0.11) * 0.4;
    const grit = (rand() * 2 - 1) * envAD(t, 0.002, 0.05) * 0.45;
    out[i] = Math.tanh((punch * 0.8 + grunt + grit) * 1.4) * 0.9;
  }
  lowpass(out, 0.28);
  writeWav('player_hurt.wav', out);
}

// --- Pickups ---
function genToneSeq(filename, notes, wave = 'sine', tail = 0.22) {
  const total = notes[notes.length - 1].t + tail;
  const out = makeBuf(total);
  for (const n of notes) {
    for (let i = 0; i < out.length; i++) {
      const t = i / SR - n.t;
      if (t < 0) continue;
      let osc = Math.sin(2 * Math.PI * n.f * t);
      if (wave === 'tri') osc = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * n.f * t));
      if (wave === 'bright') osc = Math.sin(2 * Math.PI * n.f * t) + 0.3 * Math.sin(4 * Math.PI * n.f * t);
      out[i] += osc * envAD(t, 0.004, n.d) * n.a;
    }
  }
  writeWav(filename, out);
}

function genPickups() {
  genToneSeq('pickup_health.wav', [
    { t: 0.0, f: 523.25, d: 0.14, a: 0.45 },
    { t: 0.07, f: 659.25, d: 0.16, a: 0.48 },
    { t: 0.14, f: 783.99, d: 0.22, a: 0.52 },
  ], 'bright', 0.34);

  genToneSeq('pickup_ammo.wav', [
    { t: 0.0, f: 340, d: 0.05, a: 0.55 },
    { t: 0.055, f: 480, d: 0.055, a: 0.55 },
    { t: 0.11, f: 620, d: 0.09, a: 0.52 },
  ], 'tri', 0.18);

  genToneSeq('pickup_generic.wav', [
    { t: 0.0, f: 587.33, d: 0.09, a: 0.48 },
    { t: 0.075, f: 880.0, d: 0.16, a: 0.52 },
  ], 'bright', 0.28);
}

// --- Bosses & Game State ---
function genBossRoar() {
  const rand = mulberry32(12);
  const out = makeBuf(1.35);
  let p1 = 0;
  let p2 = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const attack = Math.min(1, t / 0.12);
    const decay = Math.exp(-Math.max(0, t - 0.35) / 0.58);
    const env = attack * decay;
    const f1 = 76 + 22 * Math.sin(2 * Math.PI * 3.8 * t) - 24 * t;
    const f2 = f1 * 1.48;
    p1 += (2 * Math.PI * Math.max(32, f1)) / SR;
    p2 += (2 * Math.PI * Math.max(46, f2)) / SR;
    const w = Math.sin(p1) * 0.6 + Math.sin(p2) * 0.38 + (rand() * 2 - 1) * 0.45;
    out[i] = Math.tanh(w * (0.7 + 0.3 * Math.sin(2 * Math.PI * 24 * t)) * 2.1) * env * 0.9;
  }
  lowpass(out, 0.12);
  writeWav('boss_roar.wav', out);
}

function genBossDie() {
  const rand = mulberry32(13);
  const out = makeBuf(1.4);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const rumble = Math.sin(2 * Math.PI * (90 * Math.exp(-t * 2.2) + 28) * t) * envAD(t, 0.01, 0.62);
    const blast = (rand() * 2 - 1) * envAD(t, 0.005, 0.45) * 0.85;
    const hiss = (rand() * 2 - 1) * envAD(t - 0.18, 0.02, 0.55) * 0.25;
    out[i] = Math.tanh((rumble + blast + hiss) * 1.4) * 0.94;
  }
  lowpass(out, 0.16);
  writeWav('boss_die.wav', out);
}

function genWaveClear() {
  genToneSeq('wave_clear.wav', [
    { t: 0.0, f: 392.0, d: 0.18, a: 0.45 },
    { t: 0.11, f: 523.25, d: 0.20, a: 0.45 },
    { t: 0.22, f: 659.25, d: 0.24, a: 0.48 },
    { t: 0.34, f: 783.99, d: 0.42, a: 0.55 },
  ], 'bright', 0.62);
}

function genGameOver() {
  const out = makeBuf(1.35);
  const notes = [
    { t: 0.0, f: 220, d: 0.45 },
    { t: 0.28, f: 196, d: 0.45 },
    { t: 0.56, f: 174.6, d: 0.55 },
    { t: 0.82, f: 130.8, d: 0.85 },
  ];
  for (const n of notes) {
    for (let i = 0; i < out.length; i++) {
      const t = i / SR - n.t;
      if (t < 0) continue;
      const s = (Math.sin(2 * Math.PI * n.f * t) + 0.35 * Math.sin(2 * Math.PI * (n.f / 2) * t)) * envAD(t, 0.015, n.d);
      out[i] += s * 0.42;
    }
  }
  lowpass(out, 0.2);
  writeWav('gameover.wav', out);
}

// --- UI ---
function genClick() {
  const out = makeBuf(0.065);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    out[i] = Math.sin(2 * Math.PI * (1200 * Math.exp(-t * 40) + 420) * t) * envAD(t, 0.0008, 0.014) * 0.72;
  }
  highpass(out, 0.82);
  writeWav('click.wav', out);
}

function genBuy() {
  genToneSeq('buy.wav', [
    { t: 0.0, f: 987.77, d: 0.09, a: 0.48 },
    { t: 0.075, f: 1318.51, d: 0.22, a: 0.55 },
  ], 'bright', 0.34);
}

function main() {
  genPistol();
  genShotgun();
  genRifle();
  genSniper();
  genHmg();
  genReload();
  genEmpty();
  genZombieGrowl();
  genZombieHit();
  genZombieDie();
  genPlayerHurt();
  genPickups();
  genBossRoar();
  genBossDie();
  genWaveClear();
  genGameOver();
  genClick();
  genBuy();
  console.log('Generated all WAV audio files in public/assets/audio/');
}

main();
