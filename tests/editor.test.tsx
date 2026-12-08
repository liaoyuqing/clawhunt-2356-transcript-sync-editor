import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { MockGateway } from '../src/api/mockGateway';
import { TranscriptWorkbench } from '../src/pages/TranscriptPage';

function renderEditor(projectId = 'p-1001') {
  const gateway = new MockGateway();
  render(<TranscriptWorkbench gateway={gateway} projectId={projectId} />);
  return gateway;
}

describe('转写稿校对页', () => {
  test('渲染 800 段虚构对谈，编辑后带 base_version 保存并递增版本', async () => {
    const gateway = renderEditor();
    await screen.findByText('会员空间三周年对谈（虚构样片）');
    expect(screen.getByText('800 个分段')).toBeInTheDocument();

    fireEvent.click(await screen.findByTestId('segment-text-0'));
    const textarea = await screen.findByTestId('segment-textarea-0');
    fireEvent.change(textarea, { target: { value: '这是人工校对后的第一段文本。' } });
    expect(screen.getByText('1 处未保存')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('save-button'));
    await screen.findByText('已保存 · v8');
    expect(gateway.currentVersion).toBe(8);
    expect(screen.getByText('已保存')).toBeInTheDocument();
  });

  test('Ctrl+Enter 保存，Alt+↓ 切换分段并定位播放时间', async () => {
    renderEditor();
    await screen.findByText('会员空间三周年对谈（虚构样片）');

    fireEvent.click(await screen.findByTestId('segment-text-0'));
    fireEvent.change(screen.getByTestId('segment-textarea-0'), {
      target: { value: '快捷键保存的内容。' },
    });
    fireEvent.keyDown(window, { key: 'Enter', code: 'Enter', ctrlKey: true });
    await screen.findByText('已保存 · v8');

    fireEvent.keyDown(window, { key: 'ArrowDown', code: 'ArrowDown', altKey: true });
    await waitFor(() => {
      expect(screen.getByTestId('segment-row-1')).toHaveAttribute('data-active', 'true');
    });
    fireEvent.keyDown(window, { key: 'ArrowUp', code: 'ArrowUp', altKey: true });
    await waitFor(() => {
      expect(screen.getByTestId('segment-row-0')).toHaveAttribute('data-active', 'true');
    });
  });

  test('拆分与合并：段数 800 → 801 → 800，文本可还原', async () => {
    renderEditor();
    await screen.findByText('会员空间三周年对谈（虚构样片）');
    const row0 = await screen.findByTestId('segment-text-0');
    const original = row0.textContent ?? '';

    fireEvent.click(screen.getByTestId('segment-split-0'));
    await screen.findByText('801 个分段');

    fireEvent.click(screen.getByTestId('segment-merge-0'));
    await screen.findByText('800 个分段');
    expect(screen.getByTestId('segment-text-0').textContent).toBe(original);
  });

  test('切换说话人调用接口并全局生效（版本递增）', async () => {
    const gateway = renderEditor();
    await screen.findByText('会员空间三周年对谈（虚构样片）');
    const select = await screen.findByTestId('segment-speaker-0');
    fireEvent.change(select, { target: { value: 'spk-zheng' } });
    await screen.findByText('说话人已更新并全局生效');
    expect(gateway.currentVersion).toBe(8);
    expect((select as HTMLSelectElement).value).toBe('spk-zheng');
  });
});
