"""
Converts the trained Keras model (ml/artifacts/signspeak_model.keras) into
TensorFlow.js Layers format directly inside public/models/sign_model/
so the React frontend loads it automatically on startup.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = ROOT.parent
ARTIFACTS_DIR = ROOT / "artifacts"
KERAS_MODEL_PATH = ARTIFACTS_DIR / "signspeak_model.keras"
LABELS_PATH = ARTIFACTS_DIR / "labels.json"
FRONTEND_MODEL_DIR = PROJECT_ROOT / "public" / "models" / "sign_model"


def main() -> None:
    if not KERAS_MODEL_PATH.exists():
        raise SystemExit(
            f"Keras model not found at {KERAS_MODEL_PATH}. Run `python ml/train_model.py` first."
        )

    FRONTEND_MODEL_DIR.mkdir(parents=True, exist_ok=True)
    cmd = [
        sys.executable,
        "-m",
        "tensorflowjs.converters.converter",
        "--input_format=keras",
        "--output_format=tfjs_layers_model",
        str(KERAS_MODEL_PATH),
        str(FRONTEND_MODEL_DIR),
    ]
    print("Running:", " ".join(cmd))
    subprocess.run(cmd, check=True)

    if LABELS_PATH.exists():
        shutil.copy2(LABELS_PATH, FRONTEND_MODEL_DIR / "labels.json")

    print(f"Exported TF.js model + labels.json to {FRONTEND_MODEL_DIR}")


if __name__ == "__main__":
    main()
