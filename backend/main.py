"""
SignSpeak AI - Optional FastAPI Backend Server

The React frontend performs real-time MediaPipe tracking and TensorFlow.js inference
entirely on-device in the browser for minimal latency and privacy.

This optional backend bridges the web app with the Python training pipeline:
  - GET  /api/health          -> backend & model availability status
  - GET  /api/signs           -> shared 10-sign + Neutral vocabulary & feature config
  - POST /api/dataset/import  -> persists web-exported JSON sequences into ml/dataset/<sign_id>/*.npy
  - GET  /api/dataset/stats   -> counts collected samples per sign on disk
  - POST /api/predict         -> optional server-side inference using ml/artifacts/signspeak_model.keras

Run:
    uvicorn backend.main:app --reload --port 8000
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
ML_DIR = ROOT / "ml"
CONFIG_PATH = ML_DIR / "signs_config.json"
DATASET_DIR = ML_DIR / "dataset"
ARTIFACTS_DIR = ML_DIR / "artifacts"
KERAS_MODEL_PATH = ARTIFACTS_DIR / "signspeak_model.keras"
LABELS_PATH = ARTIFACTS_DIR / "labels.json"
TFJS_MODEL_PATH = ROOT / "public" / "models" / "sign_model" / "model.json"

with CONFIG_PATH.open("r", encoding="utf-8") as f:
    SIGNS_CONFIG = json.load(f)

SEQUENCE_LENGTH: int = SIGNS_CONFIG["sequenceLength"]
FEATURE_DIM: int = SIGNS_CONFIG["featureDim"]

app = FastAPI(title="SignSpeak AI Backend", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_keras_model: Any = None
_keras_labels: list[str] = []


class SampleItem(BaseModel):
    id: str
    signId: str
    label: str
    frames: list[list[float]]


class DatasetImportPayload(BaseModel):
    samples: list[SampleItem]


class PredictPayload(BaseModel):
    frames: list[list[float]]


def _count_disk_samples() -> dict[str, int]:
    counts: dict[str, int] = {}
    if not DATASET_DIR.exists():
        return counts
    for d in sorted(DATASET_DIR.iterdir()):
        if d.is_dir():
            counts[d.name] = len(list(d.glob("*.npy")))
    return counts


@app.get("/api/health")
def health() -> dict[str, Any]:
    counts = _count_disk_samples()
    return {
        "status": "ok",
        "keras_model_available": KERAS_MODEL_PATH.exists(),
        "tfjs_model_available": TFJS_MODEL_PATH.exists(),
        "dataset_sample_count": sum(counts.values()),
        "sequence_length": SEQUENCE_LENGTH,
        "feature_dim": FEATURE_DIM,
    }


@app.get("/api/signs")
def get_signs() -> dict[str, Any]:
    return SIGNS_CONFIG


@app.get("/api/dataset/stats")
def dataset_stats() -> dict[str, Any]:
    counts = _count_disk_samples()
    return {"total": sum(counts.values()), "counts": counts}


@app.post("/api/dataset/import")
def import_dataset(payload: DatasetImportPayload) -> dict[str, Any]:
    saved = 0
    for sample in payload.samples:
        arr = np.asarray(sample.frames, dtype=np.float32)
        if arr.shape != (SEQUENCE_LENGTH, FEATURE_DIM):
            continue
        safe_sign_id = "".join(c for c in sample.signId if c.isalnum() or c == "_")
        if not safe_sign_id:
            continue
        target_dir = DATASET_DIR / safe_sign_id
        target_dir.mkdir(parents=True, exist_ok=True)
        safe_id = "".join(c for c in sample.id if c.isalnum() or c in ("_", "-"))
        np.save(target_dir / f"{safe_id}.npy", arr)
        saved += 1

    return {"saved": saved, "path": str(DATASET_DIR)}


@app.post("/api/predict")
def predict(payload: PredictPayload) -> dict[str, Any]:
    global _keras_model, _keras_labels

    if not KERAS_MODEL_PATH.exists() or not LABELS_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="No trained Keras model found. Train first using `python ml/train_model.py`.",
        )

    arr = np.asarray(payload.frames, dtype=np.float32)
    if arr.shape != (SEQUENCE_LENGTH, FEATURE_DIM):
        raise HTTPException(
            status_code=400,
            detail=f"Expected sequence shape [{SEQUENCE_LENGTH}, {FEATURE_DIM}], got {list(arr.shape)}.",
        )

    if _keras_model is None:
        import tensorflow as tf

        _keras_model = tf.keras.models.load_model(KERAS_MODEL_PATH)
        with LABELS_PATH.open("r", encoding="utf-8") as f:
            _keras_labels = json.load(f)["labels"]

    probs = _keras_model.predict(np.expand_dims(arr, axis=0), verbose=0)[0]
    best_idx = int(np.argmax(probs))
    return {
        "label": _keras_labels[best_idx],
        "confidence": float(probs[best_idx]),
        "probabilities": {lbl: float(probs[i]) for i, lbl in enumerate(_keras_labels)},
    }
