"""
SignSpeak AI - TensorFlow/Keras Sequential Sign Classifier Trainer

Loads real collected sequences from:
  1) ml/dataset/<sign_id>/*.npy (recorded by ml/collect_data.py), AND/OR
  2) --json <exported_dataset.json> (exported from the web Training Studio)

Performs:
  - Stratified train / validation / test split (70% / 15% / 15%)
  - Landmark-safe data augmentation on the training split ONLY
  - Conv1D + MaxPooling1D + GRU sequential model training
  - Held-out test-set evaluation (accuracy, classification report, confusion matrix)
  - Model export (.keras + labels.json + training_report.json)

Usage:
    python ml/train_model.py
    python ml/train_model.py --json path/to/signspeak-dataset.json --epochs 50
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import tensorflow as tf
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent
CONFIG_PATH = ROOT / "signs_config.json"
DEFAULT_DATASET_DIR = ROOT / "dataset"
ARTIFACTS_DIR = ROOT / "artifacts"

with CONFIG_PATH.open("r", encoding="utf-8") as f:
    CONFIG = json.load(f)

SEQUENCE_LENGTH: int = CONFIG["sequenceLength"]
SHAPE_FEATURES_PER_HAND: int = CONFIG["shapeFeaturesPerHand"]
FEATURES_PER_HAND: int = CONFIG["featuresPerHand"]
FEATURE_DIM: int = CONFIG["featureDim"]
LABEL_BY_ID = {c["id"]: c["label"] for c in CONFIG["classes"]}


def load_npy_dataset(dataset_dir: Path) -> tuple[list[np.ndarray], list[str]]:
    X: list[np.ndarray] = []
    y: list[str] = []
    if not dataset_dir.exists():
        return X, y

    for sign_dir in sorted(dataset_dir.iterdir()):
        if not sign_dir.is_dir():
            continue
        sign_id = sign_dir.name
        label = LABEL_BY_ID.get(sign_id, sign_id)
        for npy_file in sorted(sign_dir.glob("*.npy")):
            arr = np.load(npy_file).astype(np.float32)
            if arr.shape == (SEQUENCE_LENGTH, FEATURE_DIM):
                X.append(arr)
                y.append(label)
    return X, y


def load_json_dataset(json_path: Path) -> tuple[list[np.ndarray], list[str]]:
    X: list[np.ndarray] = []
    y: list[str] = []
    with json_path.open("r", encoding="utf-8") as f:
        payload = json.load(f)

    for sample in payload.get("samples", []):
        arr = np.asarray(sample["frames"], dtype=np.float32)
        if arr.shape == (SEQUENCE_LENGTH, FEATURE_DIM):
            X.append(arr)
            y.append(sample["label"])
    return X, y


def augment_sequence(seq: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    shift = int(rng.integers(-2, 3))
    scale_jitter = float(rng.uniform(0.93, 1.07))
    pos_x = float(rng.uniform(-0.02, 0.02))
    pos_y = float(rng.uniform(-0.02, 0.02))

    out = np.zeros_like(seq, dtype=np.float32)
    for t in range(SEQUENCE_LENGTH):
        src_t = min(max(t - shift, 0), SEQUENCE_LENGTH - 1)
        src = seq[src_t]
        for hand in range(2):
            off = hand * FEATURES_PER_HAND
            g_off = off + SHAPE_FEATURES_PER_HAND
            if src[g_off + 3] <= 0.5:
                continue
            out[t, off:g_off] = (
                src[off:g_off] * scale_jitter
                + rng.normal(0.0, 0.012, size=SHAPE_FEATURES_PER_HAND)
            )
            out[t, g_off] = src[g_off] + pos_x + rng.normal(0.0, 0.004)
            out[t, g_off + 1] = src[g_off + 1] + pos_y + rng.normal(0.0, 0.004)
            out[t, g_off + 2] = src[g_off + 2] + rng.normal(0.0, 0.004)
            out[t, g_off + 3] = 1.0
    return out


def build_model(num_classes: int, learning_rate: float = 0.0012) -> tf.keras.Model:
    model = tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(SEQUENCE_LENGTH, FEATURE_DIM)),
            tf.keras.layers.Conv1D(
                48, 3, padding="same", activation="relu",
                kernel_regularizer=tf.keras.regularizers.l2(1e-4),
            ),
            tf.keras.layers.Dropout(0.2),
            tf.keras.layers.MaxPooling1D(pool_size=2),
            tf.keras.layers.Conv1D(
                64, 3, padding="same", activation="relu",
                kernel_regularizer=tf.keras.regularizers.l2(1e-4),
            ),
            tf.keras.layers.Dropout(0.25),
            tf.keras.layers.GRU(48, return_sequences=False, recurrent_dropout=0.1),
            tf.keras.layers.Dense(48, activation="relu"),
            tf.keras.layers.Dropout(0.3),
            tf.keras.layers.Dense(num_classes, activation="softmax"),
        ],
        name="signspeak_conv_gru",
    )
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignSpeak AI sequential ASL classifier")
    parser.add_argument("--dataset-dir", type=Path, default=DEFAULT_DATASET_DIR)
    parser.add_argument("--json", type=Path, default=None, help="Optional web-exported dataset JSON")
    parser.add_argument("--epochs", type=int, default=60)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--augment", type=int, default=3, help="Augmentation multiplier on train split")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    X_list, y_list = load_npy_dataset(args.dataset_dir)
    if args.json is not None:
        jx, jy = load_json_dataset(args.json)
        X_list.extend(jx)
        y_list.extend(jy)

    if len(X_list) == 0:
        raise SystemExit(
            "No real training samples found!\n"
            "Collect webcam data first with:\n"
            "  python ml/collect_data.py --sign hello --samples 15\n"
            "Or pass a JSON dataset exported from the SignSpeak AI web Training Studio:\n"
            "  python ml/train_model.py --json signspeak-dataset.json"
        )

    labels = sorted(set(y_list))
    if len(labels) < 2:
        raise SystemExit("Need at least 2 distinct sign classes to train.")

    label_to_idx = {label: i for i, label in enumerate(labels)}
    X = np.stack(X_list, axis=0)
    y = np.asarray([label_to_idx[lbl] for lbl in y_list], dtype=np.int32)

    print(f"Loaded {len(X)} real sequences across {len(labels)} classes:")
    for lbl in labels:
        print(f"  - {lbl:20s}: {int(np.sum(y == label_to_idx[lbl]))} samples")

    # Stratified 70 / 15 / 15 split
    X_train, X_temp, y_train, y_temp = train_test_split(
        X, y, test_size=0.30, stratify=y, random_state=args.seed
    )
    X_val, X_test, y_val, y_test = train_test_split(
        X_temp, y_temp, test_size=0.50, stratify=y_temp, random_state=args.seed
    )

    # Augment training split ONLY
    rng = np.random.default_rng(args.seed)
    aug_X = [X_train]
    aug_y = [y_train]
    for _ in range(args.augment):
        aug_X.append(np.stack([augment_sequence(s, rng) for s in X_train], axis=0))
        aug_y.append(y_train)
    X_train_aug = np.concatenate(aug_X, axis=0)
    y_train_aug = np.concatenate(aug_y, axis=0)

    print(f"Split -> train: {len(X_train)} (aug: {len(X_train_aug)}), val: {len(X_val)}, test: {len(X_test)}")

    model = build_model(len(labels))
    model.summary()

    callbacks = [
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss", patience=10, restore_best_weights=True
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss", factor=0.5, patience=5, min_lr=1e-5
        ),
    ]

    model.fit(
        X_train_aug,
        y_train_aug,
        validation_data=(X_val, y_val),
        epochs=args.epochs,
        batch_size=args.batch_size,
        callbacks=callbacks,
        verbose=1,
    )

    # Evaluate on held-out test set
    test_loss, test_acc = model.evaluate(X_test, y_test, verbose=0)
    y_pred = np.argmax(model.predict(X_test, verbose=0), axis=1)

    print(f"\n=== Test Set Results ===")
    print(f"Loss:     {test_loss:.4f}")
    print(f"Accuracy: {test_acc:.4%}\n")
    print(classification_report(y_test, y_pred, target_names=labels, zero_division=0))
    cm = confusion_matrix(y_test, y_pred)
    print("Confusion Matrix:\n", cm)

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    model_path = ARTIFACTS_DIR / "signspeak_model.keras"
    model.save(model_path)

    trained_at = datetime.now(timezone.utc).isoformat()
    labels_payload = {
        "labels": labels,
        "sequenceLength": SEQUENCE_LENGTH,
        "featureDim": FEATURE_DIM,
        "featureSpec": CONFIG["featureSpec"],
        "trainedAt": trained_at,
        "totalSamples": int(len(X)),
        "testAccuracy": float(test_acc),
        "testLoss": float(test_loss),
    }
    with (ARTIFACTS_DIR / "labels.json").open("w", encoding="utf-8") as f:
        json.dump(labels_payload, f, indent=2)

    report = {
        **labels_payload,
        "trainSize": int(len(X_train)),
        "valSize": int(len(X_val)),
        "testSize": int(len(X_test)),
        "confusionMatrix": cm.tolist(),
        "classificationReport": classification_report(
            y_test, y_pred, target_names=labels, output_dict=True, zero_division=0
        ),
    }
    with (ARTIFACTS_DIR / "training_report.json").open("w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(f"\nSaved Keras model to: {model_path}")
    print("To export for the browser frontend, run: python ml/export_to_tfjs.py")


if __name__ == "__main__":
    main()
