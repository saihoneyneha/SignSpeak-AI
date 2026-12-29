# SignSpeak AI – Real-Time Sign Language to Speech Translator

SignSpeak AI is a modern, privacy-first, accessibility-focused web application that uses your laptop's webcam to track **American Sign Language (ASL)** gestures in real time, classify them using a genuine sequential **Conv1D + GRU** machine learning model, display English text and assembled phrases, and speak translations aloud using three selectable voices.

> **Important Note on Sign Vocabulary & Model Status**
>
> - All **10 ASL signs** listed in the specification are supported (expanded from the initial 5):
>   1. **Hello** (Dynamic · 1 Hand)
>   2. **Thank You** (Dynamic · 1 Hand)
>   3. **Yes** (Dynamic · 1 Hand)
>   4. **No** (Dynamic · 1 Hand)
>   5. **I Love You** (Static · 1 Hand)
>   6. **How Are You** (Dynamic · 2 Hands)
>   7. **I Am Fine** (Dynamic · 1 Hand)
>   8. **I Am Hungry** (Dynamic · 1 Hand)
>   9. **What Are You Doing** (Dynamic · 2 Hands)
>   10. **I Am Studying** (Dynamic · 2 Hands)
>   - Plus an optional **Neutral** class to reduce false positives during resting poses or hand transitions.
> - **No fake predictions or fabricated accuracy.** The repository intentionally does **not** ship with a pre-trained model claiming accuracy on nonexistent data. Until you record real webcam sequences and train a model (either right inside the browser **Dataset & Train Studio** or via the **Python TensorFlow pipeline**), the app honestly runs in **Tracking Only / Untrained** mode.

---

## Architecture

To achieve minimal latency and preserve user privacy (webcam video never leaves your device), real-time tracking, inference, and speech run entirely in the browser:

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (dark/light themes)
- **Hand Tracking:** `@mediapipe/tasks-vision` (`HandLandmarker`, up to 2 hands, GPU delegate with automatic CPU fallback)
- **Sequential Feature Vector (1:1 parity across browser & Python):**
  - `SEQUENCE_LENGTH = 30` frames (~1.0–1.5 seconds of motion for dynamic signs)
  - `FEATURE_DIM = 134` floats per frame (`2 hand slots × [21×3 wrist-centered & scale-normalized landmarks + wrist_xyz_centered + present_flag]`)
- **Machine Learning:**
  - **In-Browser Training & Inference:** `@tensorflow/tfjs` `Conv1D → Dropout → MaxPooling1D → Conv1D → Dropout → GRU → Dense → Softmax`
  - **Python Training Pipeline:** TensorFlow / Keras + OpenCV + MediaPipe + scikit-learn (`ml/`)
- **Speech Synthesis:** Web Speech API (`SpeechSynthesis`) with 3 persistent selectable voice profiles (`Clara`, `David`, `Aria`), preview buttons, speed & pitch sliders, custom OS voice mapping, mute/unmute, auto-speak toggle, and replay last sentence.
- **Optional Backend:** FastAPI (`backend/main.py`) to store web-exported datasets on disk or run server-side Keras inference.

---

## Project Structure

```text
signspeak-ai/
├── index.html
├── package.json
├── public/models/sign_model/   # Drop Python-exported TF.js model.json + weights + labels.json here
├── src/
│   ├── config/signs.ts         # Unified 10-sign + Neutral vocabulary & 134-dim feature constants
│   ├── types/index.ts          # TypeScript interfaces
│   ├── utils/
│   │   ├── landmarks.ts        # Feature extraction, skeleton overlay, clip preview renderer
│   │   ├── recognitionState.ts # Confidence gating, stabilization, cooldown, duplicate & hand-leave handling
│   │   └── storage.ts          # IndexedDB persistence for recorded sequences & model metadata
│   ├── services/
│   │   ├── handTracker.ts      # MediaPipe Tasks Vision wrapper
│   │   ├── modelEngine.ts      # TF.js train/eval/augment/predict/save/load/export engine
│   │   ├── speechEngine.ts     # Web Speech API manager with 3 smart voice profiles
│   │   └── backendClient.ts    # Optional FastAPI client
│   └── components/
│       ├── Header.tsx
│       ├── LiveCameraPanel.tsx
│       ├── TranslationPanel.tsx
│       ├── VoiceControlPanel.tsx
│       ├── RecognitionSettings.tsx
│       ├── SignGuidePanel.tsx
│       ├── SignIllustration.tsx
│       ├── TrainingStudio.tsx
│       └── TrainingChart.tsx
├── ml/
│   ├── signs_config.json       # Matches src/config/signs.ts 1:1
│   ├── requirements.txt
│   ├── collect_data.py         # OpenCV + MediaPipe webcam sequence collector
│   ├── train_model.py          # Keras training, stratified split, augmentation, metrics, export
│   └── export_to_tfjs.py       # Converts .keras model to public/models/sign_model/
└── backend/
    ├── requirements.txt
    └── main.py                 # Optional FastAPI backend
```

---

## Quick Start (Frontend)

### Prerequisites
- Node.js 18+ (tested with Node 26)
- A modern browser (Chrome, Edge, or Brave recommended for best WebGL + SpeechSynthesis voices)
- Laptop webcam

### Install & Run

```bash
cd signspeak-ai
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

> **PowerShell Note:** If Windows blocks `npm.ps1`, run `npm.cmd install` and `npm.cmd run dev`.

---

## Workflow: From First Launch to Live Translation

### Step 1 — Test Webcam & Hand Tracking
1. On **Live Translator**, click **Start Camera** and grant webcam permission.
2. First load downloads the MediaPipe `hand_landmarker.task` model (~7 MB).
3. Raise one or both hands—verify the 21-point skeleton overlay tracks smoothly and the FPS/Hands indicators update.

### Step 2 — Collect Real Samples (Option A: In-Browser Studio)
1. Switch to the **Dataset & Train** tab.
2. Select a sign class (e.g., **Hello**), click **Start Camera to Record** (if not already running), and click **Record Sample (30 frames)**.
3. After the short countdown, perform the sign naturally. Aim for **15+ varied samples per sign** (vary speed, hand distance, and slight angle).
4. Record **10–15 Neutral samples** (hands lowered, resting, or moving casually) so the classifier rejects non-signs cleanly.
5. Click any saved mini-card to replay its captured landmarks and delete bad clips.
6. Use **Export JSON** anytime to back up your dataset or share it with the Python pipeline.

### Step 3 — Train & Activate the Model
1. In **Dataset & Train**, verify at least 2 classes have 3+ samples (15+ per class recommended for accurate real-world recognition).
2. Adjust epochs, batch size, and training augmentation multiplier if desired.
3. Click **Train Model Now**.
4. Inspect live **Accuracy & Loss curves**, **Test Set Evaluation**, **Precision / Recall / F1 table**, and the **Confusion Matrix**.
5. Once complete, the model is automatically saved to **IndexedDB** and activated immediately!
6. Click **Export Model** to download `signspeak_model.json`, `signspeak_model.weights.bin`, and `labels.json`.

### Step 4 — Live Sign-to-Speech Translation
1. Return to **Live Translator**.
2. Perform a trained sign. The app buffers 30 sequential frames, stabilizes consecutive predictions, checks the confidence threshold, updates the phrase builder and history, and speaks using your selected voice (**Clara**, **David**, or **Aria**).
3. Tune **Confidence Threshold**, **Stabilization Window**, and **Speech Cooldown** anytime under **Recognition Tuning**.

---

## Option B: Python Dataset Collection & Training Pipeline

If you prefer training with Python, TensorFlow, and OpenCV:

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r ml/requirements.txt
```

### 1. Collect Webcam Landmark Sequences
```bash
# Single sign:
python ml/collect_data.py --sign hello --samples 20

# All 10 signs + Neutral sequentially:
python ml/collect_data.py --all --samples 15
```
Controls: `SPACE` starts each recording; `Q` quits/skips.

### 2. Train the Keras Sequential Model
```bash
# Using .npy sequences collected by collect_data.py:
python ml/train_model.py --epochs 60 --batch-size 16 --augment 3

# Or using a JSON dataset exported from the web Training Studio:
python ml/train_model.py --json path/to/signspeak-dataset.json --epochs 60
```
Outputs are saved to `ml/artifacts/`:
- `signspeak_model.keras`
- `labels.json`
- `training_report.json` (stratified split sizes, test accuracy/loss, confusion matrix, classification report)

### 3. Export to TensorFlow.js for Automatic Frontend Loading
```bash
python ml/export_to_tfjs.py
```
This exports `model.json`, weight shards, and `labels.json` straight into `public/models/sign_model/`. Restart or refresh the web app—it will automatically load the trained model on startup!

---

## Optional FastAPI Backend

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```

Endpoints:
- `GET  /api/health` — backend status, dataset count, model presence
- `GET  /api/signs` — shared vocabulary & feature spec
- `GET  /api/dataset/stats` — disk sample counts per sign
- `POST /api/dataset/import` — save browser-collected JSON samples to `ml/dataset/`
- `POST /api/predict` — server-side Keras inference when `ml/artifacts/signspeak_model.keras` exists

---

## Recognition Safeguards Implemented

- **Confidence Threshold** (default 72%): blocks low-confidence/unknown guesses.
- **Sliding Stabilization Window** (default 5 frames): requires consecutive matching predictions before emitting a sign.
- **Hold-Lock Duplicate Suppression**: prevents repeatedly speaking the same sign while you hold the gesture.
- **Speech Cooldown** (default 1.6s): enforces a brief pause between spoken outputs.
- **Neutral Class Support**: explicitly learns resting/transitional poses when Neutral samples are recorded.
- **Hand-Out-of-Frame Detection**: clears the hold lock after your hand leaves the frame so you can immediately sign the same gesture again.
- **Dynamic Temporal Window**: 30-frame buffer captures full motion trajectories for dynamic signs like *Hello*, *Thank You*, *How Are You*, *I Am Hungry*, and *What Are You Doing*.
