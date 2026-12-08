import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Segment, Speaker } from '../api/types';
import { ROW_HEIGHT, SegmentRow } from './SegmentRow';

export interface TranscriptListHandle {
  scrollToIndex: (index: number, center?: boolean) => void;
  getMountedCount: () => number;
  getScrollTop: () => number;
}

interface Props {
  segments: Segment[];
  speakers: Speaker[];
  activeId: string | null;
  dirtyIds: Set<string>;
  onSeek: (ms: number) => void;
  onActivate: (id: string) => void;
  onTextChange: (id: string, text: string) => void;
  onSplit: (id: string, caret: number) => void;
  onMerge: (id: string) => void;
  onSpeakerChange: (id: string, speakerId: string) => void;
  onManualScroll: () => void;
  onMountedChange?: (mounted: number) => void;
}

const OVERSCAN = 6;

export const TranscriptList = forwardRef<TranscriptListHandle, Props>(function TranscriptList(props, ref) {
  const { segments, speakers, activeId, dirtyIds, onSeek, onActivate, onTextChange, onSplit, onMerge, onSpeakerChange, onManualScroll, onMountedChange } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(640);
  const rafRef = useRef(0);
  const suppressUntilRef = useRef(0);
  const mountedRef = useRef(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setViewport(el.clientHeight));
    observer.observe(el);
    setViewport(el.clientHeight);
    return () => observer.disconnect();
  }, []);

  const handleScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = scrollRef.current;
      if (el) setScrollTop(el.scrollTop);
    });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index: number, center = true) => {
        const el = scrollRef.current;
        if (!el) return;
        const top = center
          ? index * ROW_HEIGHT - Math.max(0, (el.clientHeight - ROW_HEIGHT) / 2)
          : index * ROW_HEIGHT - ROW_HEIGHT;
        suppressUntilRef.current = performance.now() + 160;
        void suppressUntilRef.current;
        el.scrollTop = Math.max(0, top);
      },
      getMountedCount: () => mountedRef.current,
      getScrollTop: () => (scrollRef.current ? scrollRef.current.scrollTop : 0),
    }),
    [],
  );

  const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(segments.length, Math.ceil((scrollTop + viewport) / ROW_HEIGHT) + OVERSCAN);
  mountedRef.current = last - first;

  useEffect(() => {
    if (onMountedChange) onMountedChange(last - first);
  }, [first, last, onMountedChange]);

  return (
    <div
      className="transcript-scroll"
      ref={scrollRef}
      onScroll={handleScroll}
      onWheel={() => onManualScroll()}
      onTouchMove={() => onManualScroll()}
      data-testid="transcript-scroll"
    >
      <div className="transcript-inner" style={{ height: segments.length * ROW_HEIGHT }}>
        {segments.slice(first, last).map((segment) => (
          <div
            key={segment.id}
            className="seg-slot"
            style={{ transform: 'translateY(' + segment.index * ROW_HEIGHT + 'px)', height: ROW_HEIGHT }}
          >
            <SegmentRow
              segment={segment}
              speakers={speakers}
              active={segment.id === activeId}
              dirty={dirtyIds.has(segment.id)}
              onSeek={onSeek}
              onActivate={onActivate}
              onTextChange={onTextChange}
              onSplit={onSplit}
              onMerge={onMerge}
              onSpeakerChange={onSpeakerChange}
            />
          </div>
        ))}
      </div>
    </div>
  );
});