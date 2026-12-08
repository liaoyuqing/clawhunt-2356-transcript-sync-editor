import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { SegmentRow } from '../src/components/SegmentRow';
import type { Segment, Speaker } from '../src/api/types';

const speakers: Speaker[] = [
  { id: 'spk-a', label: '林澈（主持人）', short: '林澈', color: '#0052d9' },
  { id: 'spk-b', label: '周岚（嘉宾）', short: '周岚', color: '#0594fa' },
];

function makeSegment(overrides: Partial<Segment> = {}): Segment {
  return {
    id: 'seg-1',
    index: 0,
    start_ms: 0,
    end_ms: 5000,
    text: '我们最开始其实没想清楚，场地只是入口。',
    speaker_id: 'spk-a',
    confidence: 0.92,
    auto_modified: false,
    original_text: null,
    updated_at: '2026-12-05T10:00:00Z',
    ...overrides,
  };
}

function renderRow(segment: Segment) {
  const handlers = {
    onSeek: vi.fn(),
    onActivate: vi.fn(),
    onTextChange: vi.fn(),
    onSplit: vi.fn(),
    onMerge: vi.fn(),
    onSpeakerChange: vi.fn(),
  };
  render(<SegmentRow segment={segment} speakers={speakers} active={false} dirty={false} {...handlers} />);
  return handlers;
}

describe('分段行', () => {
  test('confidence < 0.6 时文本带波浪下划线样式类', () => {
    renderRow(makeSegment({ confidence: 0.42 }));
    expect(screen.getByTestId('segment-text-0')).toHaveClass('low-confidence');
    expect(screen.getByText('置信 0.42')).toBeInTheDocument();
  });

  test('confidence >= 0.6 时无波浪下划线', () => {
    renderRow(makeSegment({ confidence: 0.86 }));
    expect(screen.getByTestId('segment-text-0')).not.toHaveClass('low-confidence');
  });

  test('auto_modified 显示「已自动修改」并在悬停时给出前后文本', async () => {
    renderRow(
      makeSegment({
        auto_modified: true,
        text: '我们最开始没想清楚，场地只是入口。',
        original_text: '呃，我们最开始其实没想清楚，场地只是入口。',
      }),
    );
    expect(screen.getByTestId('segment-auto-flag-0')).toHaveTextContent('已自动修改');
    fireEvent.mouseEnter(screen.getByTestId('segment-auto-flag-0'));
    expect(await screen.findByText('修改前')).toBeInTheDocument();
    expect(await screen.findByText(/呃，我们最开始其实没想清楚/)).toBeInTheDocument();
  });

  test('点击文本进入编辑，拆分按钮回传光标位置', async () => {
    const handlers = renderRow(makeSegment());
    fireEvent.click(screen.getByTestId('segment-text-0'));
    const textarea = (await screen.findByTestId('segment-textarea-0')) as HTMLTextAreaElement;
    textarea.setSelectionRange(6, 6);
    fireEvent.select(textarea);
    fireEvent.click(screen.getByTestId('segment-split-0'));
    expect(handlers.onSplit).toHaveBeenCalledWith('seg-1', 6);
  });
});
