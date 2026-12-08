import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Button, Dialog, Tag } from 'tdesign-react';
import peaksData from '../mocks/peaks-60min.json';
import { createGateway, type TranscriptGateway } from '../api';
import type { Segment } from '../api/types';
import { useTranscriptEditor } from '../hooks/useTranscriptEditor';
import { AudioPlayer, type PlayerApi } from '../components/AudioPlayer';
import { TranscriptList, type TranscriptListHandle } from '../components/TranscriptList';
import { FpsHud } from '../components/FpsHud';
import { ToastView } from '../components/ToastView';
import { formatClock, formatDuration } from '../lib/format';

const PEAKS = peaksData as number[];

function indexAtTime(segments: Segment[], ms: number): number {
  if (segments.length === 0) return 0;
  let lo = 0;
  let hi = segments.length - 1;
  let answer = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].start_ms <= ms) {
      answer = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return answer;
}

export function TranscriptPage() {
  const { projectId = 'p-1001' } = useParams();
  const [search] = useSearchParams();
  const gateway = useMemo(() => createGateway(), []);
  return (
    <TranscriptWorkbench
      gateway={gateway}
      projectId={projectId}
      debugFps={search.get('debug') === 'fps'}
    />
  );
}

interface WorkbenchProps {
  gateway: TranscriptGateway;
  projectId: string;
  debugFps?: boolean;
}

export function TranscriptWorkbench({ gateway, projectId, debugFps = false }: WorkbenchProps) {
  const editor = useTranscriptEditor(gateway, projectId);
  const { segments, speakers, project, version, dirtyCount, dirtyIds, saving, conflict, toast, status, loadError } = editor;

  const playerRef = useRef<PlayerApi>(null);
  const listRef = useRef<TranscriptListHandle>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mountedRows, setMountedRows] = useState(0);
  const [followPausedUntil, setFollowPausedUntil] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const activeIndexRef = useRef(0);
  const playingRef = useRef(false);
  const followUntilRef = useRef<number | null>(null);
  const segmentsRef = useRef<Segment[]>(segments);
  const followTimerRef = useRef<number | null>(null);

  segmentsRef.current = segments;

  const activeId = segments[activeIndex] ? segments[activeIndex].id : null;

  useEffect(() => {
    if (segments.length === 0) return;
    if (activeIndexRef.current >= segments.length) {
      activeIndexRef.current = segments.length - 1;
      setActiveIndex(segments.length - 1);
    }
  }, [segments.length]);

  useEffect(() => {
    if (followPausedUntil === null) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [followPausedUntil]);

  useEffect(() => {
    return () => {
      if (followTimerRef.current !== null) window.clearTimeout(followTimerRef.current);
    };
  }, []);

  const pauseFollow = useCallback(() => {
    if (followTimerRef.current !== null) window.clearTimeout(followTimerRef.current);
    const until = Date.now() + 5000;
    followUntilRef.current = until;
    setFollowPausedUntil(until);
    setNowTick(Date.now());
    followTimerRef.current = window.setTimeout(() => {
      followUntilRef.current = null;
      setFollowPausedUntil(null);
    }, 5000);
  }, []);

  const resumeFollow = useCallback(() => {
    if (followTimerRef.current !== null) window.clearTimeout(followTimerRef.current);
    followUntilRef.current = null;
    setFollowPausedUntil(null);
    listRef.current?.scrollToIndex(activeIndexRef.current, true);
  }, []);

  const handleTime = useCallback((ms: number) => {
    const list = segmentsRef.current;
    if (list.length === 0) return;
    const index = indexAtTime(list, ms);
    if (index === activeIndexRef.current) return;
    activeIndexRef.current = index;
    setActiveIndex(index);
    if (playingRef.current && followUntilRef.current === null) {
      listRef.current?.scrollToIndex(index, true);
    }
  }, []);

  const handlePlayingChange = useCallback((next: boolean) => {
    playingRef.current = next;
    setPlaying(next);
  }, []);

  const activate = useCallback((id: string) => {
    const list = segmentsRef.current;
    const index = list.findIndex((s) => s.id === id);
    if (index < 0) return;
    activeIndexRef.current = index;
    setActiveIndex(index);
  }, []);

  const seek = useCallback((ms: number) => {
    playerRef.current?.seek(ms);
  }, []);

  const moveActive = useCallback((dir: number) => {
    const list = segmentsRef.current;
    if (list.length === 0) return;
    const next = Math.min(list.length - 1, Math.max(0, activeIndexRef.current + dir));
    activeIndexRef.current = next;
    setActiveIndex(next);
    listRef.current?.scrollToIndex(next, true);
    playerRef.current?.seek(list[next].start_ms);
  }, []);

  const save = useCallback(() => {
    void editor.save();
  }, [editor]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (event.code === 'Space' && !typing && !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();
        playerRef.current?.toggle();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        save();
        return;
      }
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        moveActive(event.key === 'ArrowUp' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveActive, save]);

  useEffect(() => {
    const bridge = {
      getState: () => ({
        activeIndex: activeIndexRef.current,
        total: segmentsRef.current.length,
        version,
        dirty: dirtyCount,
        audioExpired: Boolean(project?.audio.retention_expired),
        playing: playingRef.current,
        currentTimeMs: playerRef.current ? playerRef.current.getCurrentTime() : 0,
        mountedRows: listRef.current ? listRef.current.getMountedCount() : 0,
        followPaused: followUntilRef.current !== null,
      }),
      segmentTexts: () => segmentsRef.current.map((s) => s.text),
      scrollToIndex: (index: number) => listRef.current?.scrollToIndex(index, false),
      seek: (ms: number) => playerRef.current?.seek(ms),
    };
    (window as unknown as { __transcript?: unknown }).__transcript = bridge;
  }, [version, dirtyCount, project]);

  const speakerCounts = useMemo(() => {
    const counts = new Map<string, number>();
    segments.forEach((s) => counts.set(s.speaker_id, (counts.get(s.speaker_id) ?? 0) + 1));
    return counts;
  }, [segments]);

  if (status === 'loading') {
    return (
      <div className="app-shell">
        <aside className="side-rail" />
        <main className="main">
          <div className="page-state" data-testid="page-loading">
            正在加载转写稿…
          </div>
        </main>
      </div>
    );
  }

  if (status === 'error' || !project) {
    return (
      <div className="app-shell">
        <aside className="side-rail" />
        <main className="main">
          <div className="page-state page-state--error" data-testid="page-error">
            加载失败：{loadError || '未知错误'}
          </div>
        </main>
      </div>
    );
  }

  const followRemaining = followPausedUntil ? Math.max(0, Math.ceil((followPausedUntil - nowTick) / 1000)) : 0;

  return (
    <div className="app-shell">
      <aside className="side-rail">
        <div className="brand">
          <span className="brand-mark">IP</span>
          <div>
            <div className="brand-name">会员空间工作台</div>
            <div className="brand-sub">PERSONAL IP STUDIO</div>
          </div>
        </div>
        <nav className="rail-nav">
          <span className="rail-item">项目总览</span>
          <span className="rail-item is-active">转写稿校对</span>
          <span className="rail-item">素材仓库</span>
          <span className="rail-item">内容发布</span>
          <span className="rail-item">团队协作</span>
        </nav>
        <div className="rail-foot">接口桩模式 · 数据为虚构样片</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="crumbs">内容助手 / 个人 IP 项目 / 转写稿校对</div>
          <div className="title-row">
            <h1>{project.title}</h1>
            <Tag variant="light" size="medium" className="version-tag">
              v{version}
            </Tag>
            {dirtyCount > 0 ? (
              <span className="save-state is-dirty" data-testid="save-state">
                {dirtyCount} 处未保存
              </span>
            ) : (
              <span className="save-state" data-testid="save-state">
                已保存
              </span>
            )}
          </div>
          <div className="meta-row">
            <span>录制于 {project.recorded_at.slice(0, 10)}</span>
            <span className="dot" />
            <span>{formatDuration(project.duration_ms)}</span>
            <span className="dot" />
            <span>{segments.length} 个分段</span>
            <span className="dot" />
            <span>{speakers.length} 位说话人</span>
          </div>
          <div className="top-actions">
            <Button size="medium" onClick={() => void editor.reload()} data-testid="reload-button">
              重新加载
            </Button>
            <Button
              theme="primary"
              size="medium"
              loading={saving}
              onClick={save}
              data-testid="save-button"
            >
              保存
              <span className="kbd-inline">Ctrl + Enter</span>
            </Button>
          </div>
        </header>

        <AudioPlayer
          ref={playerRef}
          url={project.audio.url}
          peaks={PEAKS}
          durationMs={project.audio.duration_ms}
          expired={project.audio.retention_expired}
          deletedAt={project.audio.deleted_at}
          onTime={handleTime}
          onPlayingChange={handlePlayingChange}
        />

        <section className="editor-card">
          <div className="editor-toolbar">
            <div className="toolbar-left">
              <span className="toolbar-strong">
                当前 #{activeIndex + 1} · {segments[activeIndex] ? formatClock(segments[activeIndex].start_ms) : '--:--'}
              </span>
              <span className="toolbar-sub">{playing ? '播放中，自动跟随高亮' : '已暂停'}</span>
            </div>
            <div className="speaker-legend">
              {speakers.map((s) => (
                <span key={s.id} className="legend-item">
                  <span className="spk-dot" style={{ background: s.color }} />
                  {s.short}
                  <span className="legend-count">{speakerCounts.get(s.id) ?? 0}</span>
                </span>
              ))}
            </div>
            {followPausedUntil !== null ? (
              <span className="follow-chip" data-testid="follow-chip">
                手动滚动，暂停跟随 {followRemaining}s
                <button type="button" onClick={resumeFollow}>
                  恢复
                </button>
              </span>
            ) : (
              <span className="follow-chip follow-chip--idle">跟随高亮</span>
            )}
          </div>

          <TranscriptList
            ref={listRef}
            segments={segments}
            speakers={speakers}
            activeId={activeId}
            dirtyIds={dirtyIds}
            onSeek={seek}
            onActivate={activate}
            onTextChange={editor.updateText}
            onSplit={editor.splitSegment}
            onMerge={editor.mergeWithNext}
            onSpeakerChange={editor.updateSpeaker}
            onManualScroll={pauseFollow}
            onMountedChange={setMountedRows}
          />

          <div className="editor-statusbar">
            <span>
              <kbd>空格</kbd> 播放 / 暂停
            </span>
            <span>
              <kbd>Ctrl</kbd>+<kbd>Enter</kbd> 保存
            </span>
            <span>
              <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> 切换分段
            </span>
            <span className="statusbar-right">点击分段跳转 · 点击文本编辑 · 悬停「已自动修改」查看前后差异</span>
          </div>
        </section>
      </main>

      <ToastView toast={toast} />
      {debugFps && <FpsHud total={segments.length} mounted={mountedRows} />}

      {conflict && (
      <Dialog
        visible
        header="他人已修改"
        width={520}
        onClose={editor.dismissConflict}
        footer={
          <div className="dialog-footer">
            <Button onClick={editor.dismissConflict}>保留我的修改</Button>
            <Button theme="primary" onClick={() => void editor.reload()} data-testid="conflict-reload">
              重新加载
            </Button>
          </div>
        }
      >
        <div className="conflict-body" data-testid="conflict-dialog">
          <p>
            这段转写稿已被其他人保存：服务端当前为 <b>v{conflict ? conflict.currentVersion : '?'}</b>
            ，你基于更早的版本编辑。
          </p>
          <p className="conflict-warn">
            直接保存会覆盖他人的修改。重新加载会丢弃你尚未保存的 {conflict ? conflict.dirtyCount : 0} 处修改。
          </p>
        </div>
      </Dialog>
      )}
    </div>
  );
}