export interface Speaker {
  id: string;
  label: string;
  short: string;
  color: string;
}

export interface AudioAsset {
  url: string;
  duration_ms: number;
  /** 原始录音是否已过保留期被删除 */
  retention_expired: boolean;
  deleted_at: string | null;
}

export interface ProjectMeta {
  id: string;
  org_id: string;
  site_id: string;
  title: string;
  duration_ms: number;
  recorded_at: string;
  transcript_version: number;
  audio: AudioAsset;
}

export interface Segment {
  id: string;
  index: number;
  start_ms: number;
  end_ms: number;
  text: string;
  speaker_id: string;
  confidence: number;
  auto_modified: boolean;
  original_text: string | null;
  updated_at: string;
}

export interface TranscriptDoc {
  project: ProjectMeta;
  speakers: Speaker[];
  segments: Segment[];
  version: number;
}

export interface SaveSegment {
  id: string;
  index: number;
  start_ms: number;
  end_ms: number;
  text: string;
  speaker_id: string;
}

export interface SaveResult {
  version: number;
  updated_at: string;
  segments: Segment[];
}

export interface SpeakerChangeResult {
  version: number;
  segment: Segment;
}
