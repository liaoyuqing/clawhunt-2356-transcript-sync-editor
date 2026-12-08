// AC2：播放高亮 + 自动滚动 + 点击分段跳转（真实浏览器录屏取证）
import { ensureServer, launchBrowser, writeJson } from './lib/browser.mjs';
import { renameSync, existsSync, mkdirSync } from 'node:fs';

const { base, stop } = await ensureServer();
const browser = await launchBrowser();
mkdirSync('e2e/.video', { recursive: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: 'e2e/.video', size: { width: 1440, height: 900 } },
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base + '/workbench/ip/projects/p-1001/transcript', { waitUntil: 'load' });
await page.waitForSelector('[data-testid="transcript-scroll"]', { timeout: 20000 });
await page.waitForFunction(() => window.__transcript && window.__transcript.getState().total === 800, { timeout: 20000 });
await page.waitForTimeout(800);
const initial = await page.evaluate(() => window.__transcript.getState());

// 1) 点击第 21 段时间码跳转（先滚到该段使其挂载）
await page.evaluate(() => window.__transcript.scrollToIndex(20));
await page.waitForTimeout(300);
const targetLabel = (await page.textContent('[data-testid="segment-time-20"]')).trim();
await page.click('[data-testid="segment-time-20"]');
await page.waitForTimeout(700);
const jumped = await page.evaluate((label) => {
  const [mm, ss] = label.split(':').map(Number);
  return { ...window.__transcript.getState(), targetLabel: label, expectedMs: (mm * 60 + ss) * 1000 };
}, targetLabel);

// 2) 播放：高亮随时间跨段推进，列表自动跟随滚动
const scrollBeforePlay = await page.evaluate(() => Math.round(document.querySelector('[data-testid="transcript-scroll"]').scrollTop));
await page.click('[data-testid="play-toggle"]');
await page.waitForTimeout(7000);
const playing = await page.evaluate(() => {
  const s = window.__transcript.getState();
  return {
    ...s,
    scrollTop: Math.round(document.querySelector('[data-testid="transcript-scroll"]').scrollTop),
    expectedCenteredTop: (() => {
      const el = document.querySelector('[data-testid="transcript-scroll"]');
      return Math.round(s.activeIndex * 108 - Math.max(0, (el.clientHeight - 108) / 2));
    })(),
    activeRowVisible: Boolean(document.querySelector('.seg-row[data-active="true"]')),
    activeRowText: document.querySelector('.seg-row[data-active="true"]')?.textContent.slice(0, 40),
    clockText: document.querySelector('[data-testid="player-clock"]').textContent,
  };
});
await page.screenshot({ path: 'docs/playback-sync.png' });

// 3) 手动滚动暂停跟随 5 秒
await page.mouse.move(760, 520);
await page.mouse.wheel(0, 700);
await page.waitForTimeout(300);
const followOn = await page.evaluate(() => ({
  chip: Boolean(document.querySelector('[data-testid="follow-chip"]')),
  chipText: document.querySelector('[data-testid="follow-chip"]')?.textContent,
}));
await page.waitForTimeout(5400);
const followOff = await page.evaluate(() => Boolean(document.querySelector('[data-testid="follow-chip"]')));

// 4) 快捷键：空格暂停、Alt+↓ 切下一段
await page.keyboard.press('Space');
await page.waitForTimeout(250);
const afterSpace = await page.evaluate(() => window.__transcript.getState());
await page.keyboard.press('Alt+ArrowDown');
await page.waitForTimeout(300);
const afterAltDown = await page.evaluate(() => window.__transcript.getState());

await page.waitForTimeout(700);
const video = page.video();
await ctx.close();
const videoPath = video ? await video.path() : null;
if (videoPath && existsSync(videoPath)) renameSync(videoPath, 'docs/playback-sync.webm');
await browser.close();
await stop();

const checks = {
  clickJumped: jumped.activeIndex === 20 && Math.abs(jumped.currentTimeMs - jumped.expectedMs) < 2500,
  playStarted: playing.playing === true,
  highlightAdvanced: playing.activeIndex > jumped.activeIndex,
  autoScrolled: playing.scrollTop !== scrollBeforePlay,
  autoScrollCentered: Math.abs(playing.scrollTop - playing.expectedCenteredTop) <= 4,
  activeRowVisible: playing.activeRowVisible,
  followChipShown: followOn.chip === true,
  followResumedAfter5s: followOff === false,
  spaceToggledPause: afterSpace.playing === false,
  altDownMoved: afterAltDown.activeIndex === afterSpace.activeIndex + 1,
};
const passed = Object.values(checks).every(Boolean);
const report = {
  measuredAt: new Date().toISOString(),
  initial: { activeIndex: initial.activeIndex, total: initial.total },
  jumped: { activeIndex: jumped.activeIndex, currentTimeMs: Math.round(jumped.currentTimeMs), targetLabel, expectedMs: jumped.expectedMs },
  playing: { activeIndex: playing.activeIndex, scrollBeforePlay, scrollTop: playing.scrollTop, expectedCenteredTop: playing.expectedCenteredTop, clockText: playing.clockText, activeRowVisible: playing.activeRowVisible, activeRowText: playing.activeRowText },
  follow: { chipShown: followOn.chip, chipText: followOn.chipText, chipAfter5s: followOff },
  keyboard: { spacePlaying: afterSpace.playing, altActiveFrom: afterSpace.activeIndex, altActiveTo: afterAltDown.activeIndex },
  checks, passed, video: 'docs/playback-sync.webm', errors,
};
await writeJson('docs/playback-sync.json', report);
console.log(JSON.stringify(report, null, 2));
if (!passed) process.exit(1);