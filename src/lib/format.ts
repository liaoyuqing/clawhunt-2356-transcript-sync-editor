export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60000));
  return total + ' 分钟';
}

export function formatConfidence(value: number): string {
  return value.toFixed(2);
}
