import type { SaveResult, SpeakerChangeResult, Segment, SaveSegment, TranscriptDoc } from './types';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** 409: 提交的 base_version 落后于服务端当前版本 */
export class VersionConflictError extends ApiError {
  currentVersion: number;

  constructor(currentVersion: number, message = '他人已修改') {
    super(message, 409, 'version_conflict');
    this.name = 'VersionConflictError';
    this.currentVersion = currentVersion;
  }
}

export interface TranscriptGateway {
  load(projectId: string): Promise<TranscriptDoc>;
  save(projectId: string, input: { base_version: number; segments: SaveSegment[] }): Promise<SaveResult>;
  updateSpeaker(projectId: string, segmentId: string, speakerId: string): Promise<SpeakerChangeResult>;
}

export function segmentsToPayload(segments: Segment[]): SaveSegment[] {
  return segments.map((s, i) => ({
    id: s.id,
    index: i,
    start_ms: s.start_ms,
    end_ms: s.end_ms,
    text: s.text,
    speaker_id: s.speaker_id,
  }));
}
