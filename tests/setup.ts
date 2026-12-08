import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/**
 * jsdom 没有 canvas/media 解码能力，这里用轻量桩替代 wavesurfer.js，
 * 只保留页面用到的 API 与事件模型；真实波形渲染由 Playwright 在 Chromium 中取证。
 */
vi.mock('wavesurfer.js', () => {
  type Handler = (...args: unknown[]) => void;
  class FakeWaveSurfer {
    private time = 0;
    private playing = false;
    private rate = 1;
    private handlers = new Map<string, Set<Handler>>();

    static create() {
      return new FakeWaveSurfer();
    }

    on(event: string, handler: Handler) {
      if (!this.handlers.has(event)) this.handlers.set(event, new Set());
      this.handlers.get(event)?.add(handler);
      return () => this.handlers.get(event)?.delete(handler);
    }

    emit(event: string, ...args: unknown[]) {
      this.handlers.get(event)?.forEach((handler) => handler(...args));
    }

    getCurrentTime() {
      return this.time;
    }

    setTime(time: number) {
      this.time = time;
      this.emit('timeupdate', time);
    }

    play() {
      this.playing = true;
      this.emit('play');
    }

    pause() {
      this.playing = false;
      this.emit('pause');
    }

    playPause() {
      return this.playing ? this.pause() : this.play();
    }

    isPlaying() {
      return this.playing;
    }

    setPlaybackRate(rate: number) {
      this.rate = rate;
    }

    getPlaybackRate() {
      return this.rate;
    }

    skip(seconds: number) {
      this.setTime(Math.max(0, this.time + seconds));
    }

    getDuration() {
      return 3600;
    }

    destroy() {
      this.handlers.clear();
    }
  }
  return { default: FakeWaveSurfer };
});
