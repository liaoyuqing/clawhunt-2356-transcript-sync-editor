import { useCallback, useEffect, useRef, useState } from 'react';
import { segmentsToPayload, VersionConflictError, type TranscriptGateway } from '../api/gateway';
import type { Segment, Speaker, TranscriptDoc } from '../api/types';

export type EditorStatus = 'loading' | 'ready' | 'error';

export interface Toast {
  id: number;
  text: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

interface ConflictState {
  currentVersion: number;
  dirtyCount: number;
}

let toastSeq = 0;

function nextSegmentId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return 'seg-' + c.randomUUID();
  return 'seg-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

export function useTranscriptEditor(gateway: TranscriptGateway, projectId: string) {
  const [status, setStatus] = useState<EditorStatus>('loading');
  const [doc, setDoc] = useState<TranscriptDoc | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [version, setVersion] = useState(0);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  const segmentsRef = useRef<Segment[]>([]);
  const versionRef = useRef(0);
  const dirtyRef = useRef<Set<string>>(new Set());
  const savingRef = useRef(false);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    toastSeq += 1;
    setToast({ id: toastSeq, text, tone });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const applyDoc = useCallback((next: TranscriptDoc) => {
    setDoc(next);
    setSegments(next.segments);
    segmentsRef.current = next.segments;
    setVersion(next.version);
    versionRef.current = next.version;
    dirtyRef.current = new Set();
    setDirtyIds(new Set());
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    gateway
      .load(projectId)
      .then((next) => {
        if (cancelled) return;
        applyDoc(next);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [gateway, projectId, applyDoc]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const markDirty = useCallback((ids: string[]) => {
    ids.forEach((id) => dirtyRef.current.add(id));
    setDirtyIds(new Set(dirtyRef.current));
  }, []);

  const updateText = useCallback(
    (id: string, text: string) => {
      const next = segmentsRef.current.map((s) => (s.id === id ? { ...s, text } : s));
      segmentsRef.current = next;
      setSegments(next);
      markDirty([id]);
    },
    [markDirty],
  );

  const splitSegment = useCallback(
    (id: string, caret: number) => {
      const list = segmentsRef.current;
      const index = list.findIndex((s) => s.id === id);
      if (index < 0) return;
      const seg = list[index];
      const pos = caret > 0 && caret < seg.text.length ? caret : Math.floor(seg.text.length / 2);
      const head = seg.text.slice(0, pos).trim();
      const tail = seg.text.slice(pos).trim();
      if (!head || !tail) {
        showToast('光标位置拆不出两段文本', 'warning');
        return;
      }
      const span = seg.end_ms - seg.start_ms;
      const mid = seg.start_ms + Math.round((span * pos) / seg.text.length);
      const created: Segment = {
        ...seg,
        id: nextSegmentId(),
        start_ms: seg.start_ms,
        end_ms: mid,
        text: head,
        auto_modified: false,
        original_text: null,
        index: index,
      };
      const second: Segment = {
        ...seg,
        start_ms: mid,
        end_ms: seg.end_ms,
        text: tail,
        auto_modified: false,
        original_text: null,
      };
      const next = [...list.slice(0, index), created, second, ...list.slice(index + 1)].map((s, i) => ({
        ...s,
        index: i,
      }));
      segmentsRef.current = next;
      setSegments(next);
      markDirty([created.id, second.id]);
    },
    [markDirty, showToast],
  );

  const mergeWithNext = useCallback(
    (id: string) => {
      const list = segmentsRef.current;
      const index = list.findIndex((s) => s.id === id);
      if (index < 0) return;
      if (index >= list.length - 1) {
        showToast('已经是最后一段，没有可合并的下一段', 'warning');
        return;
      }
      const a = list[index];
      const b = list[index + 1];
      const merged: Segment = {
        ...a,
        end_ms: b.end_ms,
        text: a.text + b.text,
        auto_modified: false,
        original_text: null,
      };
      const next = [...list.slice(0, index), merged, ...list.slice(index + 2)].map((s, i) => ({
        ...s,
        index: i,
      }));
      segmentsRef.current = next;
      setSegments(next);
      markDirty([merged.id]);
    },
    [markDirty, showToast],
  );

  const updateSpeaker = useCallback(
    async (id: string, speakerId: string) => {
      const local = segmentsRef.current.map((s) => (s.id === id ? { ...s, speaker_id: speakerId } : s));
      segmentsRef.current = local;
      setSegments(local);
      try {
        const res = await gateway.updateSpeaker(projectId, id, speakerId);
        versionRef.current = res.version;
        setVersion(res.version);
        showToast('说话人已更新并全局生效', 'success');
      } catch (err) {
        if (err instanceof VersionConflictError) {
          setConflict({ currentVersion: err.currentVersion, dirtyCount: dirtyRef.current.size });
        } else {
          showToast('说话人更新失败', 'error');
        }
      }
    },
    [gateway, projectId, showToast],
  );

  const save = useCallback(async () => {
    if (savingRef.current) return;
    const target = segmentsRef.current;
    if (target.length === 0) return;
    if (dirtyRef.current.size === 0) {
      showToast('没有需要保存的修改', 'info');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await gateway.save(projectId, {
        base_version: versionRef.current,
        segments: segmentsToPayload(target),
      });
      versionRef.current = res.version;
      setVersion(res.version);
      setSegments(res.segments);
      segmentsRef.current = res.segments;
      dirtyRef.current = new Set();
      setDirtyIds(new Set());
      setLastSavedAt(res.updated_at);
      showToast('已保存 · v' + res.version, 'success');
    } catch (err) {
      if (err instanceof VersionConflictError) {
        setConflict({ currentVersion: err.currentVersion, dirtyCount: dirtyRef.current.size });
      } else {
        showToast(err instanceof Error ? '保存失败：' + err.message : '保存失败', 'error');
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [gateway, projectId, showToast]);

  const reload = useCallback(async () => {
    try {
      const next = await gateway.load(projectId);
      applyDoc(next);
      setConflict(null);
      showToast('已重新加载最新版本 v' + next.version, 'success');
    } catch {
      showToast('重新加载失败，请稍后重试', 'error');
    }
  }, [gateway, projectId, applyDoc, showToast]);

  const dismissConflict = useCallback(() => setConflict(null), []);

  const speakers: Speaker[] = doc ? doc.speakers : [];

  return {
    status,
    loadError,
    project: doc ? doc.project : null,
    speakers,
    segments,
    version,
    dirtyCount: dirtyIds.size,
    dirtyIds,
    saving,
    conflict,
    toast,
    lastSavedAt,
    updateText,
    splitSegment,
    mergeWithNext,
    updateSpeaker,
    save,
    reload,
    dismissConflict,
    showToast,
  };
}