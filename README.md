# Eye Disease Prediction (Offline-First On-Device AI Architecture)

Offline-first React Native architecture and contract specifications for 3 sequential on-device models, image preprocessing, prediction history storage, and full adapter lifecycle management.

---

## 📁 Directory Structure

```text
src/
├── models/
│   ├── objectDetector.js              # Model 1: Object detection adapter (lifecycle + readiness)
│   ├── diseaseBinaryClassifier.js     # Model 2: Binary disease classification adapter
│   ├── diseaseMultiClassifier.js      # Model 3: Multiclass disease classification adapter
│   └── index.js                       # Model adapters and MODEL_STATES exports
├── pipeline/
│   ├── inferencePipeline.js           # 3-stage sequential orchestration with early exits & preprocessing
│   └── index.js                       # Pipeline exports
├── preprocessing/
│   ├── imageDecoder.js                # Image validation and buffer decoding
│   ├── colorConverter.js              # RGB conversion (RGBA / Grayscale -> 3-channel RGB)
│   ├── qualityChecker.js              # Basic quality validation (resolution, zero-contrast / blank checks)
│   ├── resizer.js                     # Bilinear resampling (64x64 intermediate -> 224x224 final)
│   ├── tensorFormatter.js             # Formats Float32Array tensor [1, 224, 224, 3] in range [0, 255]
│   ├── imagePreprocessor.js           # Complete preprocessing orchestrator
│   └── index.js                       # Preprocessing module exports
├── storage/
│   ├── repositories/
│   │   └── predictionRepository.js    # Prediction history repository abstraction (in-memory)
│   └── index.js                       # Storage exports
├── services/
│   ├── predictionService.js           # Application service (coordinates pipeline + persistence)
│   └── index.js                       # Services exports
├── types/
│   ├── prediction.js                  # PredictionResult & IPredictionRepository JSDoc contracts
│   ├── model.js                       # Model interface, MODEL_STATES & output JSDoc contracts
│   └── index.js                       # Types exports
└── utils/
    └── index.js                       # Utilities entry point
```

---

## 🔄 Model Adapter Lifecycle & Architecture

Each on-device model adapter operates independently and follows a strict four-state lifecycle:

```text
                  ┌──────────────────────┐
                  │       UNLOADED       │◄───────────────────────┐
                  └──────────┬───────────┘                        │
                             │ load()                             │
                             ▼                                    │
                  ┌──────────────────────┐                        │
                  │       LOADING        │                        │
                  └─────┬──────────┬─────┘                        │
        Load Succeeded  │          │ Load Failed                  │ unload()
                        ▼          ▼                              │
             ┌──────────────┐   ┌─────────────┐                   │
             │    READY     │   │    ERROR    │───────────────────┘
             └──────┬───────┘   └─────────────┘
                    │ predict()        ▲
                    │                  │
                    └─(Inference Error)┘
```

### Standard Adapter API
All three adapters ([objectDetector.js](src/models/objectDetector.js), [diseaseBinaryClassifier.js](src/models/diseaseBinaryClassifier.js), and [diseaseMultiClassifier.js](src/models/diseaseMultiClassifier.js)) expose:
* `load(options)`: Initializes the underlying inference engine; transitions `UNLOADED` → `LOADING` → `READY` (or `ERROR`).
* `predict(input)`: Executes inference; throws a descriptive error if the model is not in the `READY` state.
* `unload()`: Releases underlying engine resources and transitions back to `UNLOADED`.
* `isReady()`: Returns `true` only when the model is in the `READY` state.
* `getState()`: Returns current state (`UNLOADED`, `LOADING`, `READY`, `ERROR`).

---

## 📋 The Three Sequential Models

### 1. Model 1 — Object Detection ([src/models/objectDetector.js](src/models/objectDetector.js))
* **Purpose**: Determines whether the input image contains an external human eye.
* **Input**: Preprocessed Float32 tensor `[1, 224, 224, 3]`.
* **Output**:
  ```javascript
  {
    isValidObject: boolean,
    confidence: number
  }
  ```

### 2. Model 2 — Binary Disease Classification ([src/models/diseaseBinaryClassifier.js](src/models/diseaseBinaryClassifier.js))
* **Purpose**: Runs **ONLY** when Model 1 validates the eye. Determines whether pathology is present.
* **Input**: Preprocessed Float32 tensor `[1, 224, 224, 3]`.
* **Output**:
  ```javascript
  {
    hasDisease: boolean,
    confidence: number
  }
  ```

### 3. Model 3 — Multiclass Disease Classification ([src/models/diseaseMultiClassifier.js](src/models/diseaseMultiClassifier.js))
* **Purpose**: Runs **ONLY** when Model 1 passes **AND** Model 2 detects disease. Classifies into specific disease categories.
* **Input**: Preprocessed Float32 tensor `[1, 224, 224, 3]`.
* **Output**:
  ```javascript
  {
    predictedClass: string,
    confidence: number,
    probabilities: object
  }
  ```

---

## ⚡ Execution Pipeline Flow

```text
                     [ Input Image ]
                            │
                            ▼
               [ preprocessImage(image) ]
               (Runs exactly ONCE before Model 1)
                            │
                   Did preprocessing succeed?
                   /                      \
                 NO                        YES (model-ready Float32 tensor)
                 /                          \
                ▼                            ▼
      [ Return: 'FAILED' ]       [ Model 1: Object Detector ]
   ('Preprocessing failed: ...'   (Receives preprocessed tensor)
    skips all 3 models)                      │
                                     isValidObject === true?
                                    /                      \
                                  NO                        YES
                                  /                          \
                                 ▼                            ▼
                      [ Short-Circuit: Exit ]     [ Model 2: Binary Classifier ]
                      ('OBJECT_NOT_FOUND',         (Receives preprocessed tensor)
                       skips Models 2 & 3)                    │
                                                       hasDisease === true?
                                                      /                    \
                                                    NO                      YES
                                                    /                        \
                                                   ▼                          ▼
                                       [ Short-Circuit: Exit ]     [ Model 3: Multiclass Classifier ]
                                       ('COMPLETED_NO_DISEASE',     (Receives preprocessed tensor)
                                        skips Model 3)                        │
                                                                              ▼
                                                                  [ Final Diagnosis Output ]
                                                                ('COMPLETED_DISEASE_DETECTED')
```

---

## 🖼️ Image Preprocessing Pipeline

1. **Decode Image** ([imageDecoder.js](src/preprocessing/imageDecoder.js)): Validates buffer integrity and dimensions.
2. **Convert to RGB** ([colorConverter.js](src/preprocessing/colorConverter.js)): Strips alpha from RGBA or replicates Grayscale into 3 channels.
3. **Quality Validation** ([qualityChecker.js](src/preprocessing/qualityChecker.js)): Rejects images with resolution < 32x32 or zero contrast (blank/covered lens).
4. **Sequential Resize** ([resizer.js](src/preprocessing/resizer.js)): Downscales to 64×64 then upscales to 224×224 via bilinear interpolation.
5. **Tensor Formatting** ([tensorFormatter.js](src/preprocessing/tensorFormatter.js)): Converts to `Float32Array` in `[0, 255]` range (**no [0, 1] or [-1, 1] normalization**) with NHWC shape `[1, 224, 224, 3]`.

---

## 💾 Offline Storage & Service Architecture

* **PredictionRepository** ([predictionRepository.js](src/storage/repositories/predictionRepository.js)): In-memory repository abstraction with methods `savePrediction()`, `getPredictions()`, `getPredictionById()`, `deletePrediction()`, and `clearPredictions()`.
* **PredictionService** ([predictionService.js](src/services/predictionService.js)): Coordinates the pipeline and saves completed predictions (`COMPLETED_DISEASE_DETECTED`, `COMPLETED_NO_DISEASE`) while ignoring failed runs (`FAILED`).

---

## 🧪 Running Unit Tests

The test suite covers all architectural layers without external dependencies:

```powershell
# Run all unit test suites
npm test

# Run individual test suites
npm run test:pipeline        # Pipeline integration and gating logic
npm run test:preprocessing   # Image decoding, color conversion, resizing, and float32 formatting
npm run test:storage         # Storage persistence and service conditional saving
npm run test:models          # Model adapter lifecycles, states, and error propagation
```
