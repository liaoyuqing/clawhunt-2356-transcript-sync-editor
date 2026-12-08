import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { MockGateway } from '../src/api/mockGateway';
import { TranscriptWorkbench } from '../src/pages/TranscriptPage';

describe('AC4 原始录音已删除', () => {
  test('保留期到期后播放器置灰并显示说明文字，转写稿仍可编辑', async () => {
    render(<TranscriptWorkbench gateway={new MockGateway()} projectId="p-1002" />);
    await screen.findByText('会员空间三周年对谈（虚构样片）');

    expect(screen.getByTestId('player-expired')).toBeInTheDocument();
    expect(screen.getByText('原始录音已按保留期删除')).toBeInTheDocument();
    expect(screen.queryByTestId('waveform')).not.toBeInTheDocument();
    expect(screen.getByLabelText('播放（不可用）')).toBeDisabled();
    expect(screen.getByText('音频不可用')).toBeInTheDocument();

    expect(await screen.findByTestId('segment-text-0')).toBeInTheDocument();
  });
});
