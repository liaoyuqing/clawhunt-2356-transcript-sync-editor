import { useEffect, useRef, useState } from 'react';
import { Button, Tooltip } from 'tdesign-react';
import type { Segment, Speaker } from '../api/types';
import { formatClock, formatConfidence } from '../lib/format';

export const ROW_HEIGHT = 108;

interface Props {
  segment: Segment;
  speakers: Speaker[];
  active: boolean;
  dirty: boolean;
  onSeek: (ms: number) => void;
  onActivate: (id: string) => void;
  onTextChange: (id: string, text: string) => void;
  onSplit: (id: string, caret: number) => void;
  onMerge: (id: string) => void;
  onSpeakerChange: (id: string, speakerId: string) => void;
}

export function SegmentRow(props: Props) {
  const { segment, speakers, active, dirty, onSeek, onActivate, onTextChange, onSplit, onMerge, onSpeakerChange } = props;
  const [editing, setEditing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef(0);
  const speaker = speakers.find((s) => s.id === segment.speaker_id);
  const lowConfidence = segment.confidence < 0.6;

  useEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (el) {
      el.focus();
      const pos = el.value.length;
      el.setSelectionRange(pos, pos);
      caretRef.current = pos;
    }
  }, [editing]);

  const diffTip = (
    <div className="diff-tip">
      <div className="diff-row">
        <span className="diff-label">修改前</span>
        <span className="diff-before">{segment.original_text}</span>
      </div>
      <div className="diff-row">
        <span className="diff-label">修改后</span>
        <span>{segment.text}</span>
      </div>
    </div>
  );

  return (
    <div
      className={'seg-row' + (active ? ' is-active' : '') + (dirty ? ' is-dirty' : '')}
      data-testid={'segment-row-' + segment.index}
      data-active={active ? 'true' : 'false'}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, select, textarea, .seg-text')) return;
        onActivate(segment.id);
        onSeek(segment.start_ms);
      }}
    >
      <button
        type="button"
        className="seg-time"
        title="跳转到该分段的开始时间"
        onClick={() => {
          onActivate(segment.id);
          onSeek(segment.start_ms);
        }}
        data-testid={'segment-time-' + segment.index}
      >
        {active && <span className="seg-playing-dot" aria-hidden="true" />}
        {formatClock(segment.start_ms)}
      </button>

      <div className="seg-body">
        <div className="seg-meta">
          <span className="seg-index">#{segment.index + 1}</span>
          <span className="spk-dot" style={{ background: speaker ? speaker.color : '#999' }} />
          <select
            className="seg-speaker"
            value={segment.speaker_id}
            aria-label={'第 ' + (segment.index + 1) + ' 段说话人'}
            data-testid={'segment-speaker-' + segment.index}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onSpeakerChange(segment.id, e.target.value)}
          >
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.short}
              </option>
            ))}
          </select>
          {segment.auto_modified && (
            <Tooltip content={diffTip} placement="top" theme="light">
              <span className="seg-flag" data-testid={'segment-auto-flag-' + segment.index}>
                已自动修改
              </span>
            </Tooltip>
          )}
          {lowConfidence && (
            <span className="seg-conf" title="转写置信度偏低，建议人工核对">
              置信 {formatConfidence(segment.confidence)}
            </span>
          )}
          {dirty && <span className="seg-dirty">未保存</span>}
        </div>

        {editing ? (
          <textarea
            ref={textareaRef}
            className="seg-textarea"
            value={segment.text}
            data-testid={'segment-textarea-' + segment.index}
            onChange={(e) => {
              caretRef.current = e.target.selectionStart;
              onTextChange(segment.id, e.target.value);
            }}
            onSelect={(e) => {
              caretRef.current = e.currentTarget.selectionStart;
            }}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <div
            className={'seg-text' + (lowConfidence ? ' low-confidence' : '')}
            data-testid={'segment-text-' + segment.index}
            title="点击编辑该分段"
            onClick={() => {
              onActivate(segment.id);
              setEditing(true);
            }}
          >
            {segment.text}
          </div>
        )}
      </div>

      <div className="seg-actions">
        <Button
          size="small"
          variant="text"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onSplit(segment.id, caretRef.current)}
          title="在光标处拆分（未进入编辑时取中点）"
          data-testid={'segment-split-' + segment.index}
        >
          拆分
        </Button>
        <Button
          size="small"
          variant="text"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onMerge(segment.id)}
          data-testid={'segment-merge-' + segment.index}
        >
          合并
        </Button>
      </div>
    </div>
  );
}
