import type { FaceResult } from '@vladmandic/human';
import { computeEyeAspectRatio, extractHeadPoseAngles } from '../faceVerification';
import type { FaceLivenessChallengeId } from './types';

function dist2D(
  a: [number, number, number?],
  b: [number, number, number?]
): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return Math.hypot(dx, dy);
}

/**
 * Estimates mouth width normalized by inter-ocular distance for smile challenge detection.
 */
export function computeSmileRatio(face: FaceResult): number | null {
  const mesh = face.mesh;
  if (!Array.isArray(mesh) || mesh.length < 300) return null;
  // FaceMesh landmarks: 61 = left mouth corner, 291 = right mouth corner, 33 = left eye outer, 263 = right eye outer
  const leftMouth = mesh[61];
  const rightMouth = mesh[291];
  const leftEye = mesh[33];
  const rightEye = mesh[263];
  if (!leftMouth || !rightMouth || !leftEye || !rightEye) return null;
  const eyeDist = dist2D(leftEye, rightEye);
  if (eyeDist <= 1e-4) return null;
  return dist2D(leftMouth, rightMouth) / eyeDist;
}

export interface ChallengeTrackerState {
  blinkArmed: boolean;
  blinkCompleted: boolean;
  baselineYaw: number | null;
  baselineSmile: number | null;
}

export function createChallengeTracker(): ChallengeTrackerState {
  return {
    blinkArmed: false,
    blinkCompleted: false,
    baselineYaw: null,
    baselineSmile: null,
  };
}

/**
 * Evaluates whether the current face frame satisfies the given active liveness challenge.
 */
export function checkActiveLivenessChallenge(
  challenge: FaceLivenessChallengeId,
  face: FaceResult,
  tracker: ChallengeTrackerState
): boolean {
  const ear = computeEyeAspectRatio(face);
  const pose = extractHeadPoseAngles(face);
  const smile = computeSmileRatio(face);

  if (pose && tracker.baselineYaw === null) {
    tracker.baselineYaw = pose.yaw;
  }
  if (smile !== null && tracker.baselineSmile === null) {
    tracker.baselineSmile = smile;
  }

  switch (challenge) {
    case 'blink': {
      if (ear === null) return false;
      if (ear < 0.21) {
        tracker.blinkArmed = true;
        return false;
      }
      if (tracker.blinkArmed && ear > 0.24) {
        tracker.blinkCompleted = true;
        return true;
      }
      return tracker.blinkCompleted;
    }
    case 'turn_left': {
      if (!pose || tracker.baselineYaw === null) return false;
      // Mirrored front camera: yaw delta >= 0.14 rad (~8 deg) in either left direction
      return pose.yaw - tracker.baselineYaw >= 0.12 || tracker.baselineYaw - pose.yaw >= 0.12;
    }
    case 'turn_right': {
      if (!pose || tracker.baselineYaw === null) return false;
      return tracker.baselineYaw - pose.yaw >= 0.12 || pose.yaw - tracker.baselineYaw >= 0.12;
    }
    case 'smile': {
      if (smile === null || tracker.baselineSmile === null) return false;
      return smile - tracker.baselineSmile >= 0.055;
    }
    default:
      return false;
  }
}
