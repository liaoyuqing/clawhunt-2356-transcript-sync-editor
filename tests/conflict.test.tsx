import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { MockGateway } from '../src/api/mockGateway';
import { TranscriptWorkbench } from '../src/pages/TranscriptPage';

describe('AC3 409 版本冲突', () => {
  test('保存时 mock 返回 409：弹出「他人已修改」，重新加载后显示他人内容', async () => {
    const gateway = new MockGateway();
    render(<TranscriptWorkbench gateway={gateway} projectId="p-1001" />);
    await screen.findByText('会员空间三周年对谈（虚构样片）');

    fireEvent.click(await screen.findByTestId('segment-text-0'));
    fireEvent.change(screen.getByTestId('segment-textarea-0'), {
      target: { value: '我这边校对的第一段。' },
    });
    expect(screen.getByText('1 处未保存')).toBeInTheDocument();

    // 模拟另一位编辑者先保存：服务端版本从 v7 变为 v8
    const serverVersion = gateway.simulateExternalEdit(1, '另一位编辑者改写过的第二段。');
    expect(serverVersion).toBe(8);

    fireEvent.click(screen.getByTestId('save-button'));

    await screen.findByText('他人已修改');
    expect(screen.getByTestId('conflict-dialog')).toBeInTheDocument();
    expect(screen.getByText(/服务端当前为/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('conflict-reload'));

    await waitFor(() => {
      expect(screen.queryByText('他人已修改')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('另一位编辑者改写过的第二段。')).toBeInTheDocument();
    expect(screen.getByText('v8')).toBeInTheDocument();
    expect(screen.getByText('已保存')).toBeInTheDocument();
  });
});
