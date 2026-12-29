# Pre-exported Model Directory

Place a trained TensorFlow.js model exported from Python (`ml/export_to_tfjs.py`) in:

```
public/models/sign_model/
├── model.json
├── group1-shard1of1.bin
└── labels.json
```

When present, **SignSpeak AI** automatically detects and loads it on startup.
Without a trained model here (or in browser IndexedDB), the app honestly reports
**Untrained / Tracking Only** rather than producing fake predictions.
