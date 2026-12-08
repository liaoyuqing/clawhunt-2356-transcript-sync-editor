import seed from '../mocks/transcript-800.json';
import { ApiError, VersionConflictError, type TranscriptGateway } from './gateway';
import type { SaveResult, SaveSegment, Segment, SpeakerChangeResult, TranscriptDoc } from './types';

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function cloneDoc(source: TranscriptDoc): TranscriptDoc {
  return JSON.parse(JSON.stringify(source)) as TranscriptDoc;
}

function toDoc(projectId: string, base: TranscriptDoc): TranscriptDoc {
  const doc = cloneDoc(base);
  doc.project.id = projectId;
  doc.version = doc.project.transcript_version;
  if (projectId === 'p-1002') {
    doc.project.audio = {
      url: '',
      duration_ms: doc.project.duration_ms,
      retention_expired: true,
      deleted_at: '2026-12-02T00:00:00Z',
    };
  }
  return doc;
}

/**
 * 接口桩：完整实现与后端一致的契约（含 409 版本冲突），
 * 页面默认使用它即可脱离后端独立运行。
 */
export class MockGateway implements TranscriptGateway {
  private doc: TranscriptDoc;
  private latency: number;

  constructor(projectId = 'p-1001', latency = 40) {
    this.doc = toDoc(projectId, seed as unknown as TranscriptDoc);
    this.latency = latency;
  }

  get currentVersion(): number {
    return this.doc.version;
  }

  async load(projectId: string): Promise<TranscriptDoc> {
    await delay(this.latency);
    if (projectId !== 'p-1001' && projectId !== 'p-1002') {
      throw new ApiError('项目不存在', 404, 'not_found');
    }
    const doc = toDoc(projectId, this.doc);
    this.doc = doc;
    return cloneDoc(doc);
  }

  async save(_projectId: string, input: { base_version: number; segments: SaveSegment[] }): Promise<SaveResult> {
    await delay(this.latency);
    if (input.base_version !== this.doc.version) {
      throw new VersionConflictError(this.doc.version);
    }
    const byId = new Map(this.doc.segments.map((s) => [s.id, s]));
    const now = new Date().toISOString();
    this.doc.segments = input.segments.map((s, i) => {
      const stored = byId.get(s.id);
      return {
        id: s.id,
        index: i,
        start_ms: s.start_ms,
        end_ms: s.end_ms,
        text: s.text,
        speaker_id: s.speaker_id,
        confidence: stored ? stored.confidence : 0.99,
        auto_modified: stored ? stored.auto_modified : false,
        original_text: stored ? stored.original_text : null,
        updated_at: now,
      } satisfies Segment;
    });
    this.doc.version += 1;
    this.doc.project.transcript_version = this.doc.version;
    return {
      version: this.doc.version,
      updated_at: now,
      segments: cloneDoc(this.doc).segments,
    };
  }

  async updateSpeaker(_projectId: string, segmentId: string, speakerId: string): Promise<SpeakerChangeResult> {
    await delay(this.latency);
    const segment = this.doc.segments.find((s) => s.id === segmentId);
    if (!segment) throw new ApiError('分段不存在', 404, 'segment_not_found');
    segment.speaker_id = speakerId;
    segment.updated_at = new Date().toISOString();
    this.doc.version += 1;
    return { version: this.doc.version, segment: { ...segment } };
  }

  /** 测试/演示辅助：模拟另一位编辑者保存，使后续 base_version 过期。 */
  simulateExternalEdit(segmentIndex: number, text: string): number {
    const segment = this.doc.segments[segmentIndex];
    if (segment) {
      segment.text = text;
      segment.updated_at = new Date().toISOString();
    }
    this.doc.version += 1;
    this.doc.project.transcript_version = this.doc.version;
    return this.doc.version;
  }
}