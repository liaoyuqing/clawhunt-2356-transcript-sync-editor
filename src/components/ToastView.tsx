import type { Toast as ToastData } from '../hooks/useTranscriptEditor';

export function ToastView({ toast }: { toast: ToastData | null }) {
  if (!toast) return null;
  return (
    <div className={'toast toast--' + toast.tone} role="status" data-testid="toast">
      {toast.text}
    </div>
  );
}
