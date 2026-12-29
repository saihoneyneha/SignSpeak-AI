import {
  FEATURE_DIM,
  FEATURES_PER_HAND,
  LANDMARKS_PER_HAND,
  SHAPE_FEATURES_PER_HAND,
} from '../config/signs';
import { DetectedHand, Point3D } from '../types';

/**
 * Standard MediaPipe 21-point hand skeleton connections.
 */
export const HAND_CONNECTIONS: Array<[number, number]> = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Middle
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Ring
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Pinky
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Palm arch
  [5, 9], [9, 13], [13, 17],
];

/**
 * Extracts a fixed-size 134-dimensional feature vector from up to 2 detected hands.
 * Slot 0 = Left hand, Slot 1 = Right hand.
 *
 * Per-hand layout (67 floats):
 *   [0..62]  = 21 landmarks × (dx, dy, dz) wrist-centered & max-distance scale-normalized
 *   [63..66] = [wrist.x - 0.5, wrist.y - 0.5, wrist.z, present(1 or 0)]
 *
 * MUST stay identical to ml/collect_data.py::extract_frame_features().
 */
export function extractFrameFeatures(hands: DetectedHand[]): number[] {
  const vector = new Array<number>(FEATURE_DIM).fill(0);

  let leftHand: DetectedHand | undefined;
  let rightHand: DetectedHand | undefined;

  for (const hand of hands) {
    if (hand.handedness === 'Left' && !leftHand) {
      leftHand = hand;
    } else if (hand.handedness === 'Right' && !rightHand) {
      rightHand = hand;
    } else if (!leftHand) {
      leftHand = hand;
    } else if (!rightHand) {
      rightHand = hand;
    }
  }

  if (leftHand && leftHand.landmarks.length === LANDMARKS_PER_HAND) {
    writeHandFeatures(vector, 0, leftHand.landmarks);
  }

  if (rightHand && rightHand.landmarks.length === LANDMARKS_PER_HAND) {
    writeHandFeatures(vector, FEATURES_PER_HAND, rightHand.landmarks);
  }

  return vector;
}

function writeHandFeatures(target: number[], offset: number, landmarks: Point3D[]): void {
  const wrist = landmarks[0];

  // Compute max Euclidean distance from wrist for scale invariance
  let maxDist = 0;
  for (let i = 1; i < LANDMARKS_PER_HAND; i++) {
    const dx = landmarks[i].x - wrist.x;
    const dy = landmarks[i].y - wrist.y;
    const dz = landmarks[i].z - wrist.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > maxDist) maxDist = dist;
  }
  const scale = maxDist > 1e-6 ? maxDist : 1.0;

  for (let i = 0; i < LANDMARKS_PER_HAND; i++) {
    const base = offset + i * 3;
    target[base] = (landmarks[i].x - wrist.x) / scale;
    target[base + 1] = (landmarks[i].y - wrist.y) / scale;
    target[base + 2] = (landmarks[i].z - wrist.z) / scale;
  }

  // Global wrist position relative to frame center + presence indicator
  const gOffset = offset + SHAPE_FEATURES_PER_HAND;
  target[gOffset] = wrist.x - 0.5;
  target[gOffset + 1] = wrist.y - 0.5;
  target[gOffset + 2] = wrist.z;
  target[gOffset + 3] = 1.0;
}

/**
 * Draws clean, accessible hand landmarks and skeleton connections on a canvas.
 */
export function drawHandLandmarks(
  ctx: CanvasRenderingContext2D,
  hands: DetectedHand[],
  width: number,
  height: number,
  options?: { highlightColor?: string; showLabels?: boolean }
): void {
  ctx.clearRect(0, 0, width, height);

  if (hands.length === 0) return;

  for (const hand of hands) {
    const isLeft = hand.handedness === 'Left';
    const strokeColor = options?.highlightColor ?? (isLeft ? '#38bdf8' : '#10b981');
    const jointGlow = isLeft ? 'rgba(56, 189, 248, 0.35)' : 'rgba(16, 185, 129, 0.35)';

    // Draw skeleton bones
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, width / 260);
    ctx.strokeStyle = strokeColor;
    ctx.shadowColor = jointGlow;
    ctx.shadowBlur = 8;

    ctx.beginPath();
    for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
      const a = hand.landmarks[startIdx];
      const b = hand.landmarks[endIdx];
      if (!a || !b) continue;
      ctx.moveTo(a.x * width, a.y * height);
      ctx.lineTo(b.x * width, b.y * height);
    }
    ctx.stroke();
    ctx.restore();

    // Draw landmark joints
    for (let i = 0; i < hand.landmarks.length; i++) {
      const pt = hand.landmarks[i];
      const x = pt.x * width;
      const y = pt.y * height;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const isWrist = i === 0;
      const radius = isWrist ? 5.5 : isTip ? 4.8 : 3.2;

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#ffffff' : strokeColor;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = isTip ? strokeColor : 'rgba(15, 23, 42, 0.85)';
      ctx.stroke();
    }
  }
}

/**
 * Computes the fraction of frames in a sequence that have at least one hand present.
 */
export function computeHandsPresentRatio(frames: number[][]): number {
  if (frames.length === 0) return 0;
  let presentCount = 0;
  for (const frame of frames) {
    const leftPresent = frame[SHAPE_FEATURES_PER_HAND + 3] > 0.5;
    const rightPresent = frame[FEATURES_PER_HAND + SHAPE_FEATURES_PER_HAND + 3] > 0.5;
    if (leftPresent || rightPresent) presentCount++;
  }
  return presentCount / frames.length;
}

/**
 * Draws a replay preview of a recorded 134-dim landmark sequence onto a mini canvas.
 */
export function drawFeatureFramePreview(
  ctx: CanvasRenderingContext2D,
  frame: number[],
  width: number,
  height: number
): void {
  ctx.clearRect(0, 0, width, height);

  // Subtle background grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width / 2, 0);
  ctx.lineTo(width / 2, height);
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  const drawSlot = (offset: number, color: string) => {
    const gOffset = offset + SHAPE_FEATURES_PER_HAND;
    const present = frame[gOffset + 3] > 0.5;
    if (!present) return;

    const wristX = (frame[gOffset] + 0.5) * width;
    const wristY = (frame[gOffset + 1] + 0.5) * height;
    const scale = Math.min(width, height) * 0.24;

    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < LANDMARKS_PER_HAND; i++) {
      points.push({
        x: wristX + frame[offset + i * 3] * scale,
        y: wristY + frame[offset + i * 3 + 1] * scale,
      });
    }

    // Mirror horizontally to match mirrored webcam preview
    const mx = (x: number) => width - x;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(mx(points[a].x), points[a].y);
      ctx.lineTo(mx(points[b].x), points[b].y);
    }
    ctx.stroke();

    for (let i = 0; i < points.length; i++) {
      ctx.beginPath();
      ctx.arc(mx(points[i].x), points[i].y, i % 4 === 0 ? 2.6 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle = i % 4 === 0 ? '#ffffff' : color;
      ctx.fill();
    }
  };

  drawSlot(0, '#38bdf8');
  drawSlot(FEATURES_PER_HAND, '#10b981');
}
