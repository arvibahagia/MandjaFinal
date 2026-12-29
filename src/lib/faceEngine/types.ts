export type FaceEngineId = 'onnx-arcface' | 'human-v1';

export type FaceLivenessChallengeId = 'blink' | 'turn_left' | 'turn_right' | 'smile';

export interface FaceLivenessChallengeMeta {
  id: FaceLivenessChallengeId;
  label: string;
  instruction: string;
}

export const FACE_LIVENESS_CHALLENGES: Record<
  FaceLivenessChallengeId,
  FaceLivenessChallengeMeta
> = {
  blink: {
    id: 'blink',
    label: 'Kedip Mata',
    instruction: 'Kedipkan kedua mata secara alami',
  },
  turn_left: {
    id: 'turn_left',
    label: 'Tengok Kiri',
    instruction: 'Tengok sedikit wajah ke arah kiri',
  },
  turn_right: {
    id: 'turn_right',
    label: 'Tengok Kanan',
    instruction: 'Tengok sedikit wajah ke arah kanan',
  },
  smile: {
    id: 'smile',
    label: 'Senyum',
    instruction: 'Tersenyum sebentar menghadap kamera',
  },
};

export interface OnnxEngineStatus {
  available: boolean;
  arcfaceReady: boolean;
  antispoofReady: boolean;
  provider: 'webgpu' | 'wasm' | 'none';
  reason?: string;
}
