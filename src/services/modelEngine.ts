import * as tf from '@tensorflow/tfjs';
import {
  FEATURE_DIM,
  FEATURES_PER_HAND,
  SEQUENCE_LENGTH,
  SHAPE_FEATURES_PER_HAND,
  getSignByLabel,
} from '../config/signs';
import {
  ClassMetrics,
  EpochLog,
  ModelEvaluation,
  PredictionResult,
  TrainedModelMetadata,
  TrainingSample,
} from '../types';
import { clearModelMetadata, loadModelMetadata, saveModelMetadata } from '../utils/storage';

const INDEXEDDB_MODEL_URL = 'indexeddb://signspeak-ai-model';
const SERVER_MODEL_URL = '/models/sign_model/model.json';
const SERVER_LABELS_URL = '/models/sign_model/labels.json';

export interface TrainOptions {
  epochs: number;
  batchSize: number;
  learningRate: number;
  augmentMultiplier: number;
  onEpochEnd?: (log: EpochLog, totalEpochs: number) => void;
}

export interface TrainResult {
  metadata: TrainedModelMetadata;
  evaluation: ModelEvaluation;
  history: EpochLog[];
}

function seededShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function gaussianNoise(std = 0.014): number {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2) * std;
}

/**
 * Augments a single [SEQUENCE_LENGTH][FEATURE_DIM] sequence with:
 * - slight random temporal shift (-2..+2 frames, edge-padded)
 * - slight scale jitter on normalized hand shape
 * - slight Gaussian landmark noise (never corrupting presence flags)
 */
function augmentSequence(frames: number[][]): number[][] {
  const shift = Math.floor(Math.random() * 5) - 2; // -2..2
  const scaleJitter = 0.94 + Math.random() * 0.12; // 0.94..1.06
  const posJitterX = (Math.random() - 0.5) * 0.03;
  const posJitterY = (Math.random() - 0.5) * 0.03;

  const out: number[][] = new Array(SEQUENCE_LENGTH);
  for (let t = 0; t < SEQUENCE_LENGTH; t++) {
    const srcIdx = Math.max(0, Math.min(SEQUENCE_LENGTH - 1, t - shift));
    const src = frames[srcIdx];
    const dst = new Array<number>(FEATURE_DIM);

    for (let hand = 0; hand < 2; hand++) {
      const offset = hand * FEATURES_PER_HAND;
      const gOffset = offset + SHAPE_FEATURES_PER_HAND;
      const present = src[gOffset + 3] > 0.5;

      if (!present) {
        for (let k = 0; k < FEATURES_PER_HAND; k++) dst[offset + k] = 0;
        continue;
      }

      for (let k = 0; k < SHAPE_FEATURES_PER_HAND; k++) {
        dst[offset + k] = src[offset + k] * scaleJitter + gaussianNoise(0.012);
      }

      dst[gOffset] = src[gOffset] + posJitterX + gaussianNoise(0.004);
      dst[gOffset + 1] = src[gOffset + 1] + posJitterY + gaussianNoise(0.004);
      dst[gOffset + 2] = src[gOffset + 2] + gaussianNoise(0.004);
      dst[gOffset + 3] = 1.0;
    }

    out[t] = dst;
  }
  return out;
}

function buildConfusionAndMetrics(
  yTrue: number[],
  yPred: number[],
  labels: string[],
  accuracy: number,
  loss: number,
  trainSize: number,
  valSize: number,
  splitNote: string
): ModelEvaluation {
  const n = labels.length;
  const confusionMatrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

  for (let i = 0; i < yTrue.length; i++) {
    const t = yTrue[i];
    const p = yPred[i];
    if (t >= 0 && t < n && p >= 0 && p < n) {
      confusionMatrix[t][p] += 1;
    }
  }

  const classMetrics: ClassMetrics[] = labels.map((label, c) => {
    const tp = confusionMatrix[c][c];
    let fp = 0;
    let fn = 0;
    let support = 0;
    for (let i = 0; i < n; i++) {
      support += confusionMatrix[c][i];
      if (i !== c) {
        fp += confusionMatrix[i][c];
        fn += confusionMatrix[c][i];
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return { label, support, precision, recall, f1 };
  });

  return {
    accuracy,
    loss,
    testSize: yTrue.length,
    trainSize,
    valSize,
    labels,
    confusionMatrix,
    classMetrics,
    splitNote,
  };
}

export class SignModelEngine {
  private model: tf.LayersModel | null = null;
  private labels: string[] = [];
  private metadata: TrainedModelMetadata | null = null;
  private stopRequested = false;

  isReady(): boolean {
    return this.model !== null && this.labels.length > 0;
  }

  getLabels(): string[] {
    return [...this.labels];
  }

  getMetadata(): TrainedModelMetadata | null {
    return this.metadata;
  }

  requestStopTraining(): void {
    this.stopRequested = true;
  }

  /**
   * Attempts to restore a previously trained model from IndexedDB,
   * then falls back to checking /models/sign_model/model.json (Python export).
   */
  async tryAutoLoad(): Promise<TrainedModelMetadata | null> {
    try {
      const meta = await loadModelMetadata();
      if (meta && meta.labels.length >= 2) {
        const loaded = await tf.loadLayersModel(INDEXEDDB_MODEL_URL);
        this.disposeModel();
        this.model = loaded;
        this.labels = meta.labels;
        this.metadata = meta;
        this.warmup();
        return meta;
      }
    } catch {
      // No saved IndexedDB model yet — totally expected on first run
    }

    try {
      const labelsRes = await fetch(SERVER_LABELS_URL);
      if (!labelsRes.ok) return null;
      const labelsJson = (await labelsRes.json()) as {
        labels: string[];
        sequenceLength?: number;
        featureDim?: number;
        trainedAt?: string;
        accuracy?: number;
        totalSamples?: number;
      };
      if (!Array.isArray(labelsJson.labels) || labelsJson.labels.length < 2) return null;

      const loaded = await tf.loadLayersModel(SERVER_MODEL_URL);
      this.disposeModel();
      this.model = loaded;
      this.labels = labelsJson.labels;
      this.metadata = {
        modelId: `server-${Date.now()}`,
        name: 'Pre-exported Sign Model',
        source: 'server-tfjs',
        trainedAt: labelsJson.trainedAt ?? new Date().toISOString(),
        labels: labelsJson.labels,
        sequenceLength: labelsJson.sequenceLength ?? SEQUENCE_LENGTH,
        featureDim: labelsJson.featureDim ?? FEATURE_DIM,
        totalSamples: labelsJson.totalSamples ?? 0,
        epochs: 0,
      };
      this.warmup();
      return this.metadata;
    } catch {
      return null;
    }
  }

  private warmup(): void {
    if (!this.model) return;
    tf.tidy(() => {
      const dummy = tf.zeros([1, SEQUENCE_LENGTH, FEATURE_DIM]);
      this.model!.predict(dummy);
    });
  }

  private buildModel(numClasses: number, learningRate: number): tf.LayersModel {
    const model = tf.sequential({ name: 'signspeak_conv_gru' });

    model.add(
      tf.layers.conv1d({
        inputShape: [SEQUENCE_LENGTH, FEATURE_DIM],
        filters: 48,
        kernelSize: 3,
        padding: 'same',
        activation: 'relu',
        kernelRegularizer: tf.regularizers.l2({ l2: 1e-4 }),
      })
    );
    model.add(tf.layers.dropout({ rate: 0.2 }));
    model.add(tf.layers.maxPooling1d({ poolSize: 2 }));

    model.add(
      tf.layers.conv1d({
        filters: 64,
        kernelSize: 3,
        padding: 'same',
        activation: 'relu',
        kernelRegularizer: tf.regularizers.l2({ l2: 1e-4 }),
      })
    );
    model.add(tf.layers.dropout({ rate: 0.25 }));

    model.add(
      tf.layers.gru({
        units: 48,
        returnSequences: false,
        recurrentDropout: 0.1,
      })
    );

    model.add(tf.layers.dense({ units: 48, activation: 'relu' }));
    model.add(tf.layers.dropout({ rate: 0.3 }));
    model.add(tf.layers.dense({ units: numClasses, activation: 'softmax' }));

    model.compile({
      optimizer: tf.train.adam(learningRate),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });

    return model;
  }

  /**
   * Trains a real sequential Conv1D+GRU classifier on genuine collected landmark sequences.
   */
  async train(samples: TrainingSample[], options: TrainOptions): Promise<TrainResult> {
    this.stopRequested = false;

    // Group samples by label
    const byLabel = new Map<string, TrainingSample[]>();
    for (const s of samples) {
      if (s.frames.length !== SEQUENCE_LENGTH || s.frames[0]?.length !== FEATURE_DIM) continue;
      const list = byLabel.get(s.label) ?? [];
      list.push(s);
      byLabel.set(s.label, list);
    }

    const labels = Array.from(byLabel.keys()).sort();
    if (labels.length < 2) {
      throw new Error('Collect samples for at least 2 distinct sign classes before training.');
    }

    const counts = labels.map((l) => byLabel.get(l)!.length);
    const minCount = Math.min(...counts);
    if (minCount < 3) {
      throw new Error('Each included sign class needs at least 3 recorded sequences to split and train.');
    }

    // Stratified train / validation / test split
    const trainItems: Array<{ frames: number[][]; classIdx: number }> = [];
    const valItems: Array<{ frames: number[][]; classIdx: number }> = [];
    const testItems: Array<{ frames: number[][]; classIdx: number }> = [];

    let usedTestFallback = false;
    labels.forEach((label, classIdx) => {
      const group = seededShuffle(byLabel.get(label)!);
      const n = group.length;
      if (n >= 5) {
        const testCount = Math.max(1, Math.round(n * 0.15));
        const valCount = Math.max(1, Math.round(n * 0.15));
        const trainEnd = n - valCount - testCount;

        group.slice(0, trainEnd).forEach((s) => trainItems.push({ frames: s.frames, classIdx }));
        group.slice(trainEnd, trainEnd + valCount).forEach((s) => valItems.push({ frames: s.frames, classIdx }));
        group.slice(trainEnd + valCount).forEach((s) => testItems.push({ frames: s.frames, classIdx }));
      } else {
        usedTestFallback = true;
        // With 3-4 samples per class: hold out 1 for validation/test evaluation
        group.slice(0, n - 1).forEach((s) => trainItems.push({ frames: s.frames, classIdx }));
        const heldOut = group[n - 1];
        valItems.push({ frames: heldOut.frames, classIdx });
        testItems.push({ frames: heldOut.frames, classIdx });
      }
    });

    const splitNote = usedTestFallback
      ? 'Small dataset detected (3–4 samples for at least one class): validation sample reused for test estimate. Collect 10–15+ samples per sign for an independent test split.'
      : 'Stratified split: ~70% train / ~15% validation / ~15% held-out test per class.';

    // Augment ONLY the training split
    const augTrain: Array<{ frames: number[][]; classIdx: number }> = [];
    for (const item of trainItems) {
      augTrain.push(item);
      for (let a = 0; a < options.augmentMultiplier; a++) {
        augTrain.push({
          frames: augmentSequence(item.frames),
          classIdx: item.classIdx,
        });
      }
    }

    const shuffledTrain = seededShuffle(augTrain);
    const numClasses = labels.length;

    const toTensors = (items: Array<{ frames: number[][]; classIdx: number }>) => {
      const xs = tf.tensor3d(
        items.map((it) => it.frames),
        [items.length, SEQUENCE_LENGTH, FEATURE_DIM],
        'float32'
      );
      const idxTensor = tf.tensor1d(
        items.map((it) => it.classIdx),
        'int32'
      );
      const ys = tf.oneHot(idxTensor, numClasses).toFloat();
      idxTensor.dispose();
      return { xs, ys };
    };

    const { xs: xTrain, ys: yTrain } = toTensors(shuffledTrain);
    const { xs: xVal, ys: yVal } = toTensors(valItems);
    const { xs: xTest, ys: yTest } = toTensors(testItems);

    const model = this.buildModel(numClasses, options.learningRate);
    const history: EpochLog[] = [];

    try {
      await model.fit(xTrain, yTrain, {
        epochs: options.epochs,
        batchSize: Math.min(options.batchSize, shuffledTrain.length),
        validationData: [xVal, yVal],
        shuffle: true,
        callbacks: {
          onEpochEnd: async (epoch, logs) => {
            const entry: EpochLog = {
              epoch: epoch + 1,
              loss: Number((logs?.loss ?? 0).toFixed(4)),
              acc: Number((logs?.acc ?? logs?.accuracy ?? 0).toFixed(4)),
              valLoss: Number((logs?.val_loss ?? 0).toFixed(4)),
              valAcc: Number((logs?.val_acc ?? logs?.val_accuracy ?? 0).toFixed(4)),
            };
            history.push(entry);
            options.onEpochEnd?.(entry, options.epochs);
            if (this.stopRequested) {
              model.stopTraining = true;
            }
            await tf.nextFrame();
          },
        },
      });

      // Evaluate on test split
      const evalOutputs = model.evaluate(xTest, yTest) as tf.Scalar[];
      const testLoss = (await evalOutputs[0].data())[0];
      const testAcc = (await evalOutputs[1].data())[0];
      evalOutputs.forEach((t) => t.dispose());

      const predTensor = model.predict(xTest) as tf.Tensor;
      const predArgMax = predTensor.argMax(-1);
      const predIndices = Array.from(await predArgMax.data());
      predTensor.dispose();
      predArgMax.dispose();

      const trueIndices = testItems.map((it) => it.classIdx);
      const evaluation = buildConfusionAndMetrics(
        trueIndices,
        predIndices,
        labels,
        Number(testAcc.toFixed(4)),
        Number(testLoss.toFixed(4)),
        trainItems.length,
        valItems.length,
        splitNote
      );

      // Save model into IndexedDB & activate
      await model.save(INDEXEDDB_MODEL_URL);

      const metadata: TrainedModelMetadata = {
        modelId: `signspeak-${Date.now()}`,
        name: `SignSpeak Model (${labels.length} classes)`,
        source: 'browser-trained',
        trainedAt: new Date().toISOString(),
        labels,
        sequenceLength: SEQUENCE_LENGTH,
        featureDim: FEATURE_DIM,
        totalSamples: samples.length,
        epochs: history.length,
        evaluation,
        history,
      };

      await saveModelMetadata(metadata);

      this.disposeModel();
      this.model = model;
      this.labels = labels;
      this.metadata = metadata;
      this.warmup();

      return { metadata, evaluation, history };
    } catch (err) {
      model.dispose();
      throw err;
    } finally {
      xTrain.dispose();
      yTrain.dispose();
      xVal.dispose();
      yVal.dispose();
      xTest.dispose();
      yTest.dispose();
    }
  }

  /**
   * Runs a real forward pass on a [SEQUENCE_LENGTH][FEATURE_DIM] sliding window.
   * Returns null if no trained model is loaded.
   */
  predict(sequence: number[][]): PredictionResult | null {
    if (!this.model || this.labels.length === 0 || sequence.length !== SEQUENCE_LENGTH) {
      return null;
    }

    const probsArray = tf.tidy(() => {
      const input = tf.tensor3d([sequence], [1, SEQUENCE_LENGTH, FEATURE_DIM], 'float32');
      const output = this.model!.predict(input) as tf.Tensor;
      return Array.from(output.dataSync());
    });

    const probabilities: Record<string, number> = {};
    let bestIdx = 0;
    let bestProb = -1;

    for (let i = 0; i < this.labels.length; i++) {
      const p = probsArray[i] ?? 0;
      probabilities[this.labels[i]] = p;
      if (p > bestProb) {
        bestProb = p;
        bestIdx = i;
      }
    }

    const bestLabel = this.labels[bestIdx];
    const signDef = getSignByLabel(bestLabel);

    return {
      label: bestLabel,
      signId: signDef?.id ?? bestLabel.toLowerCase().replace(/\s+/g, '_'),
      confidence: bestProb,
      probabilities,
      timestamp: Date.now(),
    };
  }

  async exportModelFiles(): Promise<void> {
    if (!this.model || !this.metadata) {
      throw new Error('No trained model available to export.');
    }
    await this.model.save('downloads://signspeak_model');

    const labelsBlob = new Blob(
      [
        JSON.stringify(
          {
            labels: this.metadata.labels,
            sequenceLength: this.metadata.sequenceLength,
            featureDim: this.metadata.featureDim,
            trainedAt: this.metadata.trainedAt,
            totalSamples: this.metadata.totalSamples,
            evaluation: this.metadata.evaluation,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(labelsBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'labels.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async importModelFiles(modelJson: File, weightsFiles: File[], labelsJsonFile: File): Promise<TrainedModelMetadata> {
    const labelsText = await labelsJsonFile.text();
    const parsed = JSON.parse(labelsText) as {
      labels: string[];
      sequenceLength?: number;
      featureDim?: number;
      trainedAt?: string;
      totalSamples?: number;
      evaluation?: ModelEvaluation;
    };

    if (!Array.isArray(parsed.labels) || parsed.labels.length < 2) {
      throw new Error('labels.json must contain a "labels" array with at least 2 classes.');
    }

    const loaded = await tf.loadLayersModel(tf.io.browserFiles([modelJson, ...weightsFiles]));
    await loaded.save(INDEXEDDB_MODEL_URL);

    const metadata: TrainedModelMetadata = {
      modelId: `uploaded-${Date.now()}`,
      name: `Imported Model (${parsed.labels.length} classes)`,
      source: 'uploaded-tfjs',
      trainedAt: parsed.trainedAt ?? new Date().toISOString(),
      labels: parsed.labels,
      sequenceLength: parsed.sequenceLength ?? SEQUENCE_LENGTH,
      featureDim: parsed.featureDim ?? FEATURE_DIM,
      totalSamples: parsed.totalSamples ?? 0,
      epochs: 0,
      evaluation: parsed.evaluation,
    };

    await saveModelMetadata(metadata);

    this.disposeModel();
    this.model = loaded;
    this.labels = metadata.labels;
    this.metadata = metadata;
    this.warmup();

    return metadata;
  }

  async clearSavedModel(): Promise<void> {
    this.disposeModel();
    this.labels = [];
    this.metadata = null;
    await clearModelMetadata();
    try {
      await tf.io.removeModel(INDEXEDDB_MODEL_URL);
    } catch {
      // Ignore if absent
    }
  }

  private disposeModel(): void {
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
}

export const modelEngine = new SignModelEngine();
