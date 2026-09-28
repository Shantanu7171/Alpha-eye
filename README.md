# Eye Disease Prediction (Offline-First On-Device AI Architecture)

Offline-first React Native architecture and contract specifications for 3 sequential on-device models, image preprocessing, and prediction history storage.

---

## 📁 Directory Structure

```text
src/
├── models/
│   ├── objectDetector.js              # Model 1: Object detection (external human eye)
│   ├── diseaseBinaryClassifier.js     # Model 2: Binary disease classification (healthy vs diseased)
│   ├── diseaseMultiClassifier.js      # Model 3: Multiclass disease classification (specific pathology)
│   └── index.js                       # Models exports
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
│   │   └── predictionRepository.js    # Prediction history repository abstraction
│   └── index.js                       # Storage exports
├── services/
│   ├── predictionService.js           # Application service (coordinates pipeline + persistence)
│   └── index.js                       # Services exports
├── types/
│   ├── prediction.js                  # PredictionResult & IPredictionRepository JSDoc contracts
│   ├── model.js                       # Model interface & output JSDoc contracts
│   └── index.js                       # Types exports
└── utils/
    └── index.js                       # Utilities entry point
```

---

## 💾 Offline Storage & Service Architecture

### 1. PredictionRepository ([src/storage/repositories/predictionRepository.js](src/storage/repositories/predictionRepository.js))
Provides an offline repository abstraction for managing prediction history:
* `savePrediction(prediction)`: Persists a prediction record.
* `getPredictions()`: Retrieves all stored prediction records (newest first).
* `getPredictionById(id)`: Retrieves a prediction record by its ID.
* `deletePrediction(id)`: Deletes a prediction record by ID.
* `clearPredictions()`: Clears all history.

### 2. PredictionService ([src/services/predictionService.js](src/services/predictionService.js))
Coordinates between the inference pipeline and local storage:
* Exposes `analyzeImage(image, options)`.
* Runs the image through `InferencePipeline.run(image, options)`.
* **Saves only successful/completed predictions** (`COMPLETED_DISEASE_DETECTED` and `COMPLETED_NO_DISEASE`).
* **Never saves failed predictions** (`status === 'FAILED'`).
* Returns the full `PredictionResult` to the caller.
* Exposes history accessors: `getHistory()`, `getPredictionById(id)`, `deletePrediction(id)`, `clearHistory()`.

---

## 🖼️ Image Preprocessing Pipeline

```text
Camera/Gallery Image
       │
       ▼
1. Decode image (validate dimensions & readable buffer)
       │
       ▼
2. Convert to RGB (strip Alpha from RGBA or replicate Grayscale)
       │
       ▼
3. Basic quality checks (filter out low-res or completely blank/solid images)
       │
       ▼
4. Resize to 64×64 (bilinear downscale)
       │
       ▼
5. Resize to 224×224 (bilinear upscale)
       │
       ▼
6. Convert to Float32 & preserve raw pixel values in range 0–255 (NO [0,1] or [-1,1] normalization)
       │
       ▼
Return model-ready TFLite tensor descriptor: shape [1, 224, 224, 3], Float32Array
```

---

## 📋 The Three Sequential Models

### 1. Model 1 — Object Detection ([src/models/objectDetector.js](src/models/objectDetector.js))
* **Purpose**: Determine whether the input image contains the correct target object/region: an external human eye.
* **Input**: `image`
* **Output**:
  ```javascript
  {
    isValidObject: boolean,
    confidence: number
  }
  ```

### 2. Model 2 — Binary Disease Classification ([src/models/diseaseBinaryClassifier.js](src/models/diseaseBinaryClassifier.js))
* **Purpose**: Runs **ONLY** when Model 1 validates the image. Determines whether the valid external eye shows disease.
* **Input**: `validatedImage`
* **Output**:
  ```javascript
  {
    hasDisease: boolean,
    confidence: number
  }
  ```

### 3. Model 3 — Multiclass Disease Classification ([src/models/diseaseMultiClassifier.js](src/models/diseaseMultiClassifier.js))
* **Purpose**: Runs **ONLY** when Model 1 passes **AND** Model 2 detects disease. Classifies the disease into one of the project's 4–5 disease classes.
* **Input**: `diseasedImage`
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
             [ Model 1: Object Detector ]
             (Detects External Human Eye)
                         │
                 isValidObject === true?
                /                      \
              NO                        YES
              /                          \
             ▼                            ▼
  [ Short-Circuit: Exit ]     [ Model 2: Binary Classifier ]
  ('OBJECT_NOT_FOUND',         (Detects Disease vs Healthy)
   skips Models 2 & 3)                    │
                                   hasDisease === true?
                                  /                    \
                                NO                      YES
                                /                        \
                               ▼                          ▼
                   [ Short-Circuit: Exit ]     [ Model 3: Multiclass Classifier ]
                   ('COMPLETED_NO_DISEASE',     (Classifies Specific Disease)
                    skips Model 3)                        │
                                                          ▼
                                              [ Final Diagnosis Output ]
                                            ('COMPLETED_DISEASE_DETECTED')
```
