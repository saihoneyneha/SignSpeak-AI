import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { DetectedHand } from '../types';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTrackerService {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private lastTimestampMs = -1;
  public activeDelegate: 'GPU' | 'CPU' | null = null;

  isReady(): boolean {
    return this.landmarker !== null;
  }

  async initialize(): Promise<void> {
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);

      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });
        this.activeDelegate = 'GPU';
      } catch (gpuError) {
        console.warn('GPU delegate unavailable, falling back to CPU for HandLandmarker:', gpuError);
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        });
        this.activeDelegate = 'CPU';
      }
    })();

    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): DetectedHand[] {
    if (!this.landmarker || video.readyState < 2) return [];

    // MediaPipe requires strictly increasing timestamps
    const ts = timestampMs <= this.lastTimestampMs ? this.lastTimestampMs + 1 : timestampMs;
    this.lastTimestampMs = ts;

    let result;
    try {
      result = this.landmarker.detectForVideo(video, ts);
    } catch (err) {
      console.warn('HandLandmarker frame error:', err);
      return [];
    }

    if (!result.landmarks || result.landmarks.length === 0) {
      return [];
    }

    const hands: DetectedHand[] = [];
    for (let i = 0; i < result.landmarks.length; i++) {
      const lmList = result.landmarks[i];
      const cat = result.handednesses?.[i]?.[0];
      const rawName = cat?.categoryName ?? (i === 0 ? 'Right' : 'Left');
      const handedness: 'Left' | 'Right' = rawName === 'Left' ? 'Left' : 'Right';

      hands.push({
        handedness,
        score: cat?.score ?? 0,
        landmarks: lmList.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
      });
    }

    return hands;
  }

  dispose(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.initPromise = null;
    this.activeDelegate = null;
    this.lastTimestampMs = -1;
  }
}

export const handTracker = new HandTrackerService();
