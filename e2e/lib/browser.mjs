import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

export function findChromium() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  const pwRoot = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (fs.existsSync(pwRoot)) {
    const dirs = fs
      .readdirSync(pwRoot)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const dir of dirs) {
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const full = path.join(pwRoot, dir, rel);
        if (fs.existsSync(full)) {
          candidates.push(full);
          break;
        }
      }
    }
  }
  candidates.push(
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  );
  return candidates.find((candidate) => candidate && fs.existsSync(candidate));
}

export async function launchBrowser() {
  const executablePath = findChromium();
  if (!executablePath) {
    throw new Error('未找到 Chromium。请执行 npx playwright install chromium，或设置 CHROME_PATH 指向 Chrome/Chromium 可执行文件。');
  }
  return chromium.launch({
    executablePath,
    headless: process.env.HEADED !== '1',
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-dev-shm-usage'],
  });
}

async function reachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

/** 复用已有预览服务；没有则启动 vite preview，脚本结束时关闭。 */
export async function ensureServer() {
  const base = (process.env.BASE_URL || 'http://127.0.0.1:5199').replace(/\/$/, '');
  if (await reachable(base)) return { base, stop: async () => {} };
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(process.execPath, [viteBin, 'preview', '--port', '5199', '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i += 1) {
    if (await reachable(base)) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!(await reachable(base))) {
    child.kill();
    throw new Error('vite preview 未在 30 秒内就绪，请先执行 npm run build');
  }
  return { base, stop: async () => child.kill() };
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
}