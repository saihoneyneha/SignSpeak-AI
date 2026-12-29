"""
SignSpeak AI - OpenCV + MediaPipe Webcam Landmark Sequence Collector

Captures 30-frame sequences of 2-hand MediaPipe landmarks normalized into the exact
134-dimensional feature representation used by the React / TensorFlow.js frontend.

Usage:
    python ml/collect_data.py --sign hello --samples 15
    python ml/collect_data.py --all --samples 15
"""

from __future__ import annotations

import argparse
import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import cv2
import mediapipe as mp
import numpy as np

ROOT = Path(__file__).resolve().parent
CONFIG_PATH = ROOT / "signs_config.json"
DATASET_DIR = ROOT / "dataset"

with CONFIG_PATH.open("r", encoding="utf-8") as f:
    CONFIG = json.load(f)

SEQUENCE_LENGTH: int = CONFIG["sequenceLength"]
LANDMARKS_PER_HAND: int = CONFIG["landmarksPerHand"]
SHAPE_FEATURES_PER_HAND: int = CONFIG["shapeFeaturesPerHand"]
FEATURES_PER_HAND: int = CONFIG["featuresPerHand"]
FEATURE_DIM: int = CONFIG["featureDim"]


def _write_hand_features(target: np.ndarray, offset: int, landmarks: list[Any]) -> None:
    wrist = landmarks[0]
    max_dist = 0.0
    for i in range(1, LANDMARKS_PER_HAND):
        dx = landmarks[i].x - wrist.x
        dy = landmarks[i].y - wrist.y
        dz = landmarks[i].z - wrist.z
        dist = math.sqrt(dx * dx + dy * dy + dz * dz)
        if dist > max_dist:
            max_dist = dist
    scale = max_dist if max_dist > 1e-6 else 1.0

    for i in range(LANDMARKS_PER_HAND):
        base = offset + i * 3
        target[base] = (landmarks[i].x - wrist.x) / scale
        target[base + 1] = (landmarks[i].y - wrist.y) / scale
        target[base + 2] = (landmarks[i].z - wrist.z) / scale

    g_offset = offset + SHAPE_FEATURES_PER_HAND
    target[g_offset] = wrist.x - 0.5
    target[g_offset + 1] = wrist.y - 0.5
    target[g_offset + 2] = wrist.z
    target[g_offset + 3] = 1.0


def extract_frame_features(results: Any) -> tuple[np.ndarray, int]:
    """Extracts 134-dim feature vector matching src/utils/landmarks.ts exactly."""
    vector = np.zeros(FEATURE_DIM, dtype=np.float32)

    if not results.multi_hand_landmarks:
        return vector, 0

    left_lm = None
    right_lm = None
    num_hands = len(results.multi_hand_landmarks)

    for idx, hand_lm in enumerate(results.multi_hand_landmarks):
        label = "Right"
        if results.multi_handedness and idx < len(results.multi_handedness):
            label = results.multi_handedness[idx].classification[0].label

        if label == "Left" and left_lm is None:
            left_lm = hand_lm.landmark
        elif label == "Right" and right_lm is None:
            right_lm = hand_lm.landmark
        elif left_lm is None:
            left_lm = hand_lm.landmark
        elif right_lm is None:
            right_lm = hand_lm.landmark

    if left_lm is not None and len(left_lm) == LANDMARKS_PER_HAND:
        _write_hand_features(vector, 0, left_lm)

    if right_lm is not None and len(right_lm) == LANDMARKS_PER_HAND:
        _write_hand_features(vector, FEATURES_PER_HAND, right_lm)

    return vector, num_hands


def compute_hands_present_ratio(sequence: np.ndarray) -> float:
    left_present = sequence[:, SHAPE_FEATURES_PER_HAND + 3] > 0.5
    right_present = sequence[:, FEATURES_PER_HAND + SHAPE_FEATURES_PER_HAND + 3] > 0.5
    return float(np.mean(left_present | right_present))


def collect_for_class(
    sign_id: str,
    sign_label: str,
    num_samples: int,
    camera_index: int = 0,
    countdown_seconds: float = 1.5,
) -> None:
    out_dir = DATASET_DIR / sign_id
    out_dir.mkdir(parents=True, exist_ok=True)
    existing = len(list(out_dir.glob("*.npy")))

    cap = cv2.VideoCapture(camera_index)
    if not cap.isOpened():
        raise RuntimeError(f"Could not open webcam index {camera_index}.")

    mp_hands = mp.solutions.hands
    mp_draw = mp.solutions.drawing_utils

    print(f"\n=== Collecting '{sign_label}' ({num_samples} new sequences; {existing} existing) ===")
    print("Press SPACE to start a sample, 'q' to skip/quit.")

    collected = 0
    with mp_hands.Hands(
        static_image_mode=False,
        max_num_hands=2,
        min_detection_confidence=0.55,
        min_tracking_confidence=0.5,
    ) as hands:
        while collected < num_samples:
            ret, frame = cap.read()
            if not ret:
                continue

            # Process UNMIRRORED frame for exact parity with browser MediaPipe
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            results = hands.process(rgb)

            preview = cv2.flip(frame, 1)
            cv2.putText(
                preview,
                f"Sign: {sign_label} | Sample {collected + 1}/{num_samples}",
                (20, 38),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.85,
                (16, 185, 129),
                2,
            )
            cv2.putText(
                preview,
                "Press SPACE to record (Q to quit)",
                (20, 72),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (255, 255, 255),
                2,
            )
            cv2.imshow("SignSpeak AI Collector", preview)
            key = cv2.waitKey(1) & 0xFF
            if key == ord("q"):
                break
            if key != ord(" "):
                continue

            # Short countdown
            t_end = time.time() + countdown_seconds
            while time.time() < t_end:
                ret, frame = cap.read()
                if not ret:
                    continue
                preview = cv2.flip(frame, 1)
                rem = max(0.0, t_end - time.time())
                cv2.putText(
                    preview,
                    f"Get ready... {rem:.1f}s",
                    (20, 48),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1.0,
                    (56, 189, 248),
                    3,
                )
                cv2.imshow("SignSpeak AI Collector", preview)
                cv2.waitKey(1)

            # Capture SEQUENCE_LENGTH frames
            frames_vec: list[np.ndarray] = []
            while len(frames_vec) < SEQUENCE_LENGTH:
                ret, frame = cap.read()
                if not ret:
                    continue
                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                results = hands.process(rgb)
                vec, num_hands = extract_frame_features(results)
                frames_vec.append(vec)

                # Annotate display copy
                if results.multi_hand_landmarks:
                    for hand_lm in results.multi_hand_landmarks:
                        mp_draw.draw_landmarks(frame, hand_lm, mp_hands.HAND_CONNECTIONS)
                preview = cv2.flip(frame, 1)
                cv2.putText(
                    preview,
                    f"REC {len(frames_vec)}/{SEQUENCE_LENGTH} | Hands: {num_hands}",
                    (20, 44),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.9,
                    (0, 0, 255),
                    3,
                )
                cv2.imshow("SignSpeak AI Collector", preview)
                cv2.waitKey(1)

            seq = np.stack(frames_vec, axis=0).astype(np.float32)
            present_ratio = compute_hands_present_ratio(seq)
            if sign_id != "neutral" and present_ratio < 0.35:
                print(f"  [!] Rejected clip (only {present_ratio:.0%} hand frames). Please retry.")
                continue

            ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S_%f")
            save_path = out_dir / f"{sign_id}_{ts}.npy"
            np.save(save_path, seq)
            collected += 1
            print(f"  [+] Saved {save_path.name} ({present_ratio:.0%} hand frames)")

    cap.release()
    cv2.destroyAllWindows()


def main() -> None:
    parser = argparse.ArgumentParser(description="SignSpeak AI Webcam Landmark Collector")
    parser.add_argument("--sign", type=str, help="Sign ID from ml/signs_config.json (e.g. hello)")
    parser.add_argument("--all", action="store_true", help="Collect for all classes sequentially")
    parser.add_argument("--samples", type=int, default=15, help="Number of sequences per sign")
    parser.add_argument("--camera", type=int, default=0, help="OpenCV camera index")
    args = parser.parse_args()

    classes_by_id = {c["id"]: c["label"] for c in CONFIG["classes"]}

    if args.all:
        for c in CONFIG["classes"]:
            collect_for_class(c["id"], c["label"], args.samples, args.camera)
    elif args.sign:
        if args.sign not in classes_by_id:
            valid = ", ".join(classes_by_id.keys())
            raise SystemExit(f"Unknown sign '{args.sign}'. Valid options: {valid}")
        collect_for_class(args.sign, classes_by_id[args.sign], args.samples, args.camera)
    else:
        print("Specify --sign <id> or --all. Available sign IDs:")
        for c in CONFIG["classes"]:
            print(f"  - {c['id']:20s} ({c['label']})")


if __name__ == "__main__":
    main()
