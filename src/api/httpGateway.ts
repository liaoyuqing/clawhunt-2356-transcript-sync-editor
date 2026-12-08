import { ApiError, VersionConflictError, type TranscriptGateway } from './gateway';
import type { SaveResult, SaveSegment, SpeakerChangeResult, TranscriptDoc } from './types';

/** 真实后端（server/ 下的 FastAPI 服务）网关，契约与 MockGateway 一致。 */
export class HttpGateway implements TranscriptGateway {
  private baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.baseUrl + path, {
      ...init,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (res.status === 409) {
      const body = (await res.json()) as { detail?: { current_version?: number } };
      throw new VersionConflictError(body.detail?.current_version ?? -1);
    }
    if (!res.ok) {
      throw new ApiError('请求失败: ' + res.status, res.status);
    }
    return (await res.json()) as T;
  }

  load(projectId: string): Promise<TranscriptDoc> {
    return this.request<TranscriptDoc>('/api/v1/ip/projects/' + projectId + '/transcript');
  }

  save(projectId: string, input: { base_version: number; segments: SaveSegment[] }): Promise<SaveResult> {
    return this.request<SaveResult>('/api/v1/ip/projects/' + projectId + '/transcript', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  updateSpeaker(projectId: string, segmentId: string, speakerId: string): Promise<SpeakerChangeResult> {
    return this.request<SpeakerChangeResult>(
      '/api/v1/ip/projects/' + projectId + '/segments/' + segmentId + '/speaker',
      { method: 'PATCH', body: JSON.stringify({ speaker_id: speakerId }) },
    );
  }
}
