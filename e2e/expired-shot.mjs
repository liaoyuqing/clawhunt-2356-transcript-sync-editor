// AC4：原始录音过保留期 → 播放器置灰 + 说明文字（截图取证）
import { ensureServer, launchBrowser, writeJson } from './lib/browser.mjs';

const { base, stop } = await ensureServer();
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(base + '/workbench/ip/projects/p-1002/transcript', { waitUntil: 'load' });
await page.waitForSelector('[data-testid="player-expired"]', { timeout: 20000 });
await page.waitForTimeout(1200);

const result = await page.evaluate(() => {
  const panel = document.querySelector('[data-testid="player-expired"]');
  const playBtn = document.querySelector('[data-testid="player-expired"] .play-btn');
  const style = getComputedStyle(panel);
  return {
    notice: panel.querySelector('.expired-title')?.textContent,
    description: panel.querySelector('.expired-desc')?.textContent?.trim(),
    playDisabled: playBtn?.disabled === true,
    waveformAbsent: !document.querySelector('[data-testid="waveform"]'),
    grayscalePlaceholder: Boolean(panel.querySelector('.waveform-placeholder')),
    backgroundColor: style.backgroundColor,
    borderStyle: style.borderTopStyle,
    editableSegments: document.querySelectorAll('.seg-row').length,
    audioExpiredState: window.__transcript.getState().audioExpired,
  };
});
await page.screenshot({ path: 'docs/audio-expired.png' });
const passed = result.notice === '原始录音已按保留期删除' && result.playDisabled && result.waveformAbsent && result.audioExpiredState;
const report = { measuredAt: new Date().toISOString(), ...result, passed };
await writeJson('docs/audio-expired.json', report);
console.log(JSON.stringify(report, null, 2));
await browser.close();
await stop();
if (!passed) process.exit(1);
