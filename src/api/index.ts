import type { TranscriptGateway } from './gateway';
import { HttpGateway } from './httpGateway';
import { MockGateway } from './mockGateway';

export * from './gateway';
export * from './types';

/** 默认走接口桩；VITE_DATA_MODE=api 时走 FastAPI 后端。 */
export function createGateway(): TranscriptGateway {
  const mode = import.meta.env.VITE_DATA_MODE ?? 'mock';
  if (mode === 'api') {
    return new HttpGateway(import.meta.env.VITE_API_BASE ?? '');
  }
  return new MockGateway();
}
