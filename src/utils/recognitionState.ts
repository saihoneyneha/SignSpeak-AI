import { isNeutralLabel } from '../config/signs';
import { PredictionResult, RecognitionConfig, RecognitionStatus } from '../types';

export interface StabilizerOutput {
  status: RecognitionStatus;
  activeLabel: string | null;
  confidence: number;
  acceptedNewSign: PredictionResult | null;
  shouldSpeak: boolean;
  stabilityProgress: number; // 0..1
  cooldownRemainingMs: number;
}

/**
 * Stateful real-time recognition stabilizer implementing:
 *  - Confidence gating
 *  - Sliding majority-vote gesture stabilization
 *  - Duplicate suppression while the user holds the same gesture
 *  - Cooldown between spoken outputs
 *  - Neutral / Unknown gesture handling
 *  - Hand-out-of-frame detection & hold-lock reset
 */
export class RecognitionStabilizer {
  private windowLabels: string[] = [];
  private missingHandFrames = 0;
  private lastAcceptedLabel: string | null = null;
  private lastAcceptedAt = 0;
  private lastSpokenAt = 0;
  private holdLockedLabel: string | null = null;

  reset(): void {
    this.windowLabels = [];
    this.missingHandFrames = 0;
    this.holdLockedLabel = null;
  }

  hardReset(): void {
    this.reset();
    this.lastAcceptedLabel = null;
    this.lastAcceptedAt = 0;
    this.lastSpokenAt = 0;
  }

  onNoHand(config: RecognitionConfig): StabilizerOutput {
    this.missingHandFrames += 1;
    if (config.autoResetOnHandLeave && this.missingHandFrames >= config.handLeaveFrames) {
      // Allow the user to perform the same sign again after dropping their hand
      this.holdLockedLabel = null;
      this.windowLabels = [];
    }
    return {
      status: 'no_hand',
      activeLabel: null,
      confidence: 0,
      acceptedNewSign: null,
      shouldSpeak: false,
      stabilityProgress: 0,
      cooldownRemainingMs: Math.max(0, config.speechCooldownMs - (Date.now() - this.lastSpokenAt)),
    };
  }

  onPrediction(
    prediction: PredictionResult,
    config: RecognitionConfig,
    now: number = Date.now()
  ): StabilizerOutput {
    this.missingHandFrames = 0;
    const cooldownRemainingMs = Math.max(0, config.speechCooldownMs - (now - this.lastSpokenAt));

    // Reject low-confidence predictions
    if (prediction.confidence < config.confidenceThreshold) {
      this.windowLabels = [];
      return {
        status: 'uncertain',
        activeLabel: prediction.label,
        confidence: prediction.confidence,
        acceptedNewSign: null,
        shouldSpeak: false,
        stabilityProgress: 0,
        cooldownRemainingMs,
      };
    }

    // Handle Neutral class explicitly
    if (isNeutralLabel(prediction.label)) {
      this.windowLabels.push('__NEUTRAL__');
      if (this.windowLabels.length > config.stabilityFrames) {
        this.windowLabels.shift();
      }
      const neutralCount = this.windowLabels.filter((l) => l === '__NEUTRAL__').length;
      if (neutralCount >= Math.max(2, Math.floor(config.stabilityFrames * 0.6))) {
        this.holdLockedLabel = null;
      }
      return {
        status: 'neutral',
        activeLabel: 'Neutral',
        confidence: prediction.confidence,
        acceptedNewSign: null,
        shouldSpeak: false,
        stabilityProgress: 0,
        cooldownRemainingMs,
      };
    }

    // Add label to sliding window
    this.windowLabels.push(prediction.label);
    if (this.windowLabels.length > config.stabilityFrames) {
      this.windowLabels.shift();
    }

    const matchingCount = this.windowLabels.filter((l) => l === prediction.label).length;
    const stabilityProgress = Math.min(1, matchingCount / config.stabilityFrames);

    // Not yet stable enough
    if (matchingCount < config.stabilityFrames) {
      return {
        status: 'analyzing',
        activeLabel: prediction.label,
        confidence: prediction.confidence,
        acceptedNewSign: null,
        shouldSpeak: false,
        stabilityProgress,
        cooldownRemainingMs,
      };
    }

    // Already locked to this exact held gesture — suppress duplicates
    if (this.holdLockedLabel === prediction.label) {
      return {
        status: 'recognized',
        activeLabel: prediction.label,
        confidence: prediction.confidence,
        acceptedNewSign: null,
        shouldSpeak: false,
        stabilityProgress: 1,
        cooldownRemainingMs,
      };
    }

    // Check short cooldown between distinct emissions
    if (cooldownRemainingMs > 0) {
      return {
        status: 'cooldown',
        activeLabel: prediction.label,
        confidence: prediction.confidence,
        acceptedNewSign: null,
        shouldSpeak: false,
        stabilityProgress: 1,
        cooldownRemainingMs,
      };
    }

    // Emit stabilized new sign!
    const isDuplicateTooSoon =
      this.lastAcceptedLabel === prediction.label && now - this.lastAcceptedAt < config.speechCooldownMs * 1.5;

    this.holdLockedLabel = prediction.label;
    this.lastAcceptedLabel = prediction.label;
    this.lastAcceptedAt = now;
    this.lastSpokenAt = now;

    return {
      status: 'recognized',
      activeLabel: prediction.label,
      confidence: prediction.confidence,
      acceptedNewSign: isDuplicateTooSoon ? null : prediction,
      shouldSpeak: !isDuplicateTooSoon,
      stabilityProgress: 1,
      cooldownRemainingMs: config.speechCooldownMs,
    };
  }
}
