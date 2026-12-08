// AC1：800 段虚拟滚动帧率实测（rAF 采样，非估算）
import { ensureServer, launchBrowser, writeJson } from './lib/browser.mjs';

const { base, stop } = await ensureServer();
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base + '/workbench/ip/projects/p-1001/transcript?debug=fps', { waitUntil: 'load' });
await page.waitForSelector('[data-testid="transcript-scroll"]', { timeout: 20000 });
await page.waitForFunction(() => window.__transcript && window.__transcript.getState().total === 800, { timeout: 20000 });
await page.waitForTimeout(1200);

const result = await page.evaluate(async () => {
  const el = document.querySelector('[data-testid="transcript-scroll"]');
  const hud = document.querySelector('[data-testid="fps-hud"]');
  el.scrollTop = 0;
  await new Promise((r) => requestAnimationFrame(r));

  const longTasks = [];
  const po = new PerformanceObserver((list) => longTasks.push(...list.getEntries().map((e) => e.duration)));
  try { po.observe({ type: 'longtask', buffered: false }); } catch { /* 老内核无 longtask */ }

  const deltas = [];
  let maxRows = 0;
  const DURATION = 6000;
  const start = performance.now();
  let prev = start;

  await new Promise((resolve) => {
    function frame(now) {
      deltas.push(now - prev);
      prev = now;
      // 约 60px/帧，6 秒推进约 21000px ≈ 195 段，充分触发挂载/卸载
      el.scrollTop = el.scrollTop + 60;
      maxRows = Math.max(maxRows, document.querySelectorAll('.seg-row').length);
      if (now - start < DURATION) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });

  po.disconnect();
  const elapsed = deltas.reduce((a, b) => a + b, 0);
  const frames = deltas.length;
  const avgFps = (frames / elapsed) * 1000;
  const sorted = [...deltas].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const slowFrames = deltas.filter((d) => d > 20).length;
  // 逐秒窗口 FPS，取最差窗口
  const windows = [];
  let acc = 0;
  let accFrames = 0;
  let winStart = 0;
  for (const d of deltas) {
    acc += d; accFrames += 1;
    if (acc >= 1000) {
      windows.push({ from: winStart, fps: Number(((accFrames / acc) * 1000).toFixed(1)) });
      winStart += Math.round(acc); acc = 0; accFrames = 0;
    }
  }
  return {
    durationMs: Math.round(elapsed),
    frames,
    avgFps: Number(avgFps.toFixed(1)),
    minWindowFps: windows.length ? Math.min(...windows.map((w) => w.fps)) : null,
    p95FrameMs: Number(p95.toFixed(2)),
    slowFramesOver20ms: slowFrames,
    longTasks: longTasks.length,
    maxLongTaskMs: longTasks.length ? Number(Math.max(...longTasks).toFixed(1)) : 0,
    maxMountedRows: maxRows,
    hudFps: hud ? hud.getAttribute('data-fps') : null,
    scrollTop: Math.round(el.scrollTop),
  };
});

const state = await page.evaluate(() => window.__transcript.getState());
await page.screenshot({ path: 'docs/fps-800-segments.png', fullPage: false });
const report = { measuredAt: new Date().toISOString(), threshold: 50, segments: state.total, ...result, errors };
await writeJson('docs/fps-report.json', report);
console.log(JSON.stringify(report, null, 2));
await browser.close();
await stop();
if (result.avgFps < 50) { console.error('FAIL: 平均帧率低于 50fps'); process.exit(1); }