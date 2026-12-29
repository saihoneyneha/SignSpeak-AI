import { DatasetExportPayload } from '../types';

export interface BackendHealth {
  online: boolean;
  kerasModelAvailable: boolean;
  tfjsModelAvailable: boolean;
  datasetSampleCount: number;
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(1500) });
    if (!res.ok) {
      return { online: false, kerasModelAvailable: false, tfjsModelAvailable: false, datasetSampleCount: 0 };
    }
    const data = await res.json();
    return {
      online: true,
      kerasModelAvailable: Boolean(data.keras_model_available),
      tfjsModelAvailable: Boolean(data.tfjs_model_available),
      datasetSampleCount: Number(data.dataset_sample_count ?? 0),
    };
  } catch {
    return { online: false, kerasModelAvailable: false, tfjsModelAvailable: false, datasetSampleCount: 0 };
  }
}

export async function syncDatasetToBackend(payload: DatasetExportPayload): Promise<{ saved: number; path: string }> {
  const res = await fetch('/api/dataset/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Backend rejected dataset (${res.status}).`);
  }
  return res.json();
}
