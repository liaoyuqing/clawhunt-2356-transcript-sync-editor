#!/usr/bin/env node
// 生成 60 分钟虚构占位录音（合成噪声，非真人语音）+ 波形峰值。
// 说明: 录音为虚构占位素材，仅用于验证播放器同步；不包含任何真实人物声音。
// 用法: node scripts/generate-audio.mjs   （需要 ffmpeg 在 PATH，或设置 FFMPEG 指向可执行文件）
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'mocks', 'transcript-800.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'public', 'media');
const PEAKS_OUT = path.join(ROOT, 'src', 'mocks', 'peaks-60min.json');
const SAMPLE_RATE = 8000;
const BAR_COUNT = 3200;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(97531);
const totalSamples = Math.round((DOC.project.duration_ms / 1000) * SAMPLE_RATE);
const pcm = new Int16Array(totalSamples);
const peaks = new Float32Array(BAR_COUNT);
const samplesPerBar = totalSamples / BAR_COUNT;
let noiseLp = 0;

for (const seg of DOC.segments) {
  const from = Math.round((seg.start_ms / 1000) * SAMPLE_RATE) + Math.round(0.12 * SAMPLE_RATE);
  const to = Math.round((seg.end_ms / 1000) * SAMPLE_RATE) - Math.round(0.1 * SAMPLE_RATE);
  const voiced = Math.max(0, to - from);
  const syllables = Math.max(1, Math.round((voiced / SAMPLE_RATE) * 4.1));
  for (let i = from; i < to; i++) {
    const pos = (i - from) / voiced;
    const attack = Math.min(1, (i - from) / (0.03 * SAMPLE_RATE));
    const decay = Math.min(1, (to - i) / (0.06 * SAMPLE_RATE));
    const syl = 0.55 + 0.45 * Math.sin(2 * Math.PI * syllables * pos);
    const gate = Math.sin(2 * Math.PI * syllables * pos) > -0.15 ? 1 : 0.18;
    noiseLp = 0.92 * noiseLp + 0.08 * (rand() * 2 - 1);
    const amp = 0.2 * attack * decay * (0.45 + 0.55 * syl) * gate;
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(noiseLp * amp * 32767 * 3.2)));
  }
}
for (let b = 0; b < BAR_COUNT; b++) {
  let peak = 0;
  const from = Math.floor(b * samplesPerBar);
  const to = Math.min(totalSamples, Math.floor((b + 1) * samplesPerBar));
  for (let i = from; i < to; i += 17) peak = Math.max(peak, Math.abs(pcm[i]) / 32768);
  peaks[b] = Math.round(Math.min(1, peak) * 1000) / 1000;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const rawPath = path.join(OUT_DIR, 'interview-60min.raw');
fs.writeFileSync(rawPath, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const outPath = path.join(OUT_DIR, 'interview-60min.ogg');
const res = spawnSync(ffmpeg, ['-y', '-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1', '-i', rawPath,
  '-c:a', 'libopus', '-b:a', '12k', '-application', 'voip', outPath], { encoding: 'utf8' });
fs.unlinkSync(rawPath);
if (res.status !== 0) {
  console.error('[audio] ffmpeg failed:', res.stderr?.split('\n').slice(-5).join('\n'));
  process.exit(1);
}
fs.writeFileSync(PEAKS_OUT, JSON.stringify(Array.from(peaks)), 'utf8');
const size = fs.statSync(outPath).size;
console.log('[audio] wrote', path.relative(ROOT, outPath), (size / 1024 / 1024).toFixed(2) + ' MB', DOC.project.duration_ms / 60000 + ' min');
console.log('[audio] peaks', BAR_COUNT, 'bars ->', path.relative(ROOT, PEAKS_OUT), (fs.statSync(PEAKS_OUT).size / 1024).toFixed(1) + ' KB');
