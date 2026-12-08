import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Button } from 'tdesign-react';
import { formatClock } from '../lib/format';

export interface PlayerApi {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (ms: number) => void;
  setRate: (rate: number) => void;
  getCurrentTime: () => number;
  isPlaying: () => boolean;
}

interface Props {
  url: string;
  peaks: number[];
  durationMs: number;
  expired: boolean;
  deletedAt: string | null;
  onTime: (ms: number) => void;
  onPlayingChange: (playing: boolean) => void;
}

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

export const AudioPlayer = forwardRef<PlayerApi, Props>(function AudioPlayer(props, ref) {
  const { url, peaks, durationMs, expired, deletedAt, onTime, onPlayingChange } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [clock, setClock] = useState(0);
  const [error, setError] = useState('');
  const onTimeRef = useRef(onTime);
  onTimeRef.current = onTime;
  const onPlayingRef = useRef(onPlayingChange);
  onPlayingRef.current = onPlayingChange;

  useEffect(() => {
    if (expired || !url || !containerRef.current) return;
    const ws = WaveSurfer.create({
      container: containerRef.current,
      height: 64,
      waveColor: '#a9bce4',
      progressColor: '#0052d9',
      cursorColor: '#e37318',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      normalize: true,
      url,
      peaks: [peaks],
      duration: durationMs / 1000,
      backend: 'MediaElement',
      interact: true,
    });
    wsRef.current = ws;
    const offReady = ws.on('ready', () => setReady(true));
    const offPlay = ws.on('play', () => {
      setPlaying(true);
      onPlayingRef.current(true);
    });
    const offPause = ws.on('pause', () => {
      setPlaying(false);
      onPlayingRef.current(false);
    });
    const offFinish = ws.on('finish', () => {
      setPlaying(false);
      onPlayingRef.current(false);
    });
    const offError = ws.on('error', (err: Error) => setError(err.message || '音频加载失败'));
    const timer = window.setInterval(() => {
      const current = wsRef.current;
      if (!current) return;
      const ms = current.getCurrentTime() * 1000;
      setClock(ms);
      onTimeRef.current(ms);
    }, 120);
    return () => {
      window.clearInterval(timer);
      offReady();
      offPlay();
      offPause();
      offFinish();
      offError();
      ws.destroy();
      wsRef.current = null;
    };
  }, [url, expired, peaks, durationMs]);

  useImperativeHandle(
    ref,
    () => ({
      play: () => void wsRef.current?.play(),
      pause: () => wsRef.current?.pause(),
      toggle: () => void wsRef.current?.playPause(),
      seek: (ms: number) => {
        const ws = wsRef.current;
        if (!ws) return;
        ws.setTime(Math.max(0, ms / 1000));
        setClock(ms);
        onTimeRef.current(ms);
      },
      setRate: (next: number) => {
        setRate(next);
        wsRef.current?.setPlaybackRate(next, true);
      },
      getCurrentTime: () => (wsRef.current ? wsRef.current.getCurrentTime() * 1000 : 0),
      isPlaying: () => Boolean(wsRef.current?.isPlaying()),
    }),
    [],
  );

  if (expired) {
    return (
      <div className="player-card player-card--expired" data-testid="player-expired">
        <div className="expired-banner">
          <span className="expired-icon" aria-hidden="true">!</span>
          <div>
            <div className="expired-title">原始录音已按保留期删除</div>
            <div className="expired-desc">
              保留期到期后录音不再提供播放与下载{deletedAt ? '，删除时间 ' + deletedAt.slice(0, 10) : ''}。转写稿仍可编辑、
              拆分与保存，音频同步功能不可用。
            </div>
          </div>
        </div>
        <div className="waveform-placeholder" aria-hidden="true">
          {Array.from({ length: 120 }).map((_, i) => (
            <span key={i} style={{ height: 6 + ((i * 37) % 34) }} />
          ))}
        </div>
        <div className="player-controls player-controls--disabled">
          <button className="play-btn" disabled aria-label="播放（不可用）">▶</button>
          <span className="player-clock">00:00 / {formatClock(durationMs)}</span>
          <span className="player-note">音频不可用</span>
        </div>
      </div>
    );
  }

  return (
    <div className="player-card" data-testid="player">
      <div className="waveform" ref={containerRef} data-testid="waveform" />
      {error && <div className="player-error">音频加载失败：{error}</div>}
      {!ready && !error && <div className="player-loading">波形加载中…</div>}
      <div className="player-controls">
        <button
          className="play-btn"
          aria-label={playing ? '暂停' : '播放'}
          onClick={() => wsRef.current?.playPause()}
          data-testid="play-toggle"
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <span className="player-clock" data-testid="player-clock">
          {formatClock(clock)} / {formatClock(durationMs)}
        </span>
        <Button size="small" variant="text" onClick={() => wsRef.current?.skip(-10)}>
          后退 10s
        </Button>
        <Button size="small" variant="text" onClick={() => wsRef.current?.skip(10)}>
          前进 10s
        </Button>
        <label className="rate-select">
          倍速
          <select
            value={rate}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRate(next);
              wsRef.current?.setPlaybackRate(next, true);
            }}
            aria-label="播放倍速"
            data-testid="rate-select"
          >
            {RATES.map((r) => (
              <option key={r} value={r}>
                {r}x
              </option>
            ))}
          </select>
        </label>
        <span className="player-hint">空格 播放/暂停 · 波形可点击定位</span>
      </div>
    </div>
  );
});
