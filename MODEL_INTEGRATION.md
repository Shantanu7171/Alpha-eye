# Model Integration Specification

This document defines the exact technical requirements, tensor specifications, and integration flow needed to plug in the three trained on-device models into the application.

> **Note for ML Engineers:**  
> The React Native application core and inference pipeline are already structured to support this three-stage sequential workflow. Fill in all `[TODO]` placeholders with the exact specifications of the exported model files.

---

## 🔄 End-to-End Integration Flow

```text
[ Camera / Gallery Image ]
           │
           ▼
[ Image Preprocessing ] (src/preprocessing/)
   • Decode & RGB conversion
   • Basic quality check (dimensions ≥ 32×32, non-blank)
   • Sequential resize: 64×64 → 224×224
   • Float32Array conversion, range [0, 255]
           │
           ▼
[ Model 1: Object Detection ] (src/models/objectDetector.js)
   • Evaluates if image contains an external human eye
           │
     isValidObject === true?
    /                      \
  NO                        YES
  /                          \
 ▼                            ▼
[ Short-Circuit Exit ]     [ Model 2: Binary Disease Classification ] (src/models/diseaseBinaryClassifier.js)
('OBJECT_NOT_FOUND',        • Evaluates whether pathology is present
 skips Models 2 & 3)                  │
                               hasDisease === true?
                              /                    \
                            NO                      YES
                            /                        \
                           ▼                          ▼
               [ Short-Circuit Exit ]     [ Model 3: Multiclass Disease Classification ] (src/models/diseaseMultiClassifier.js)
               ('COMPLETED_NO_DISEASE',    • Classifies specific eye disease category
                skips Model 3)                        │
                                                      ▼
                                          [ Generate PredictionResult ]
                                          ('COMPLETED_DISEASE_DETECTED')
                                                      │
                                                      ▼
                                          [ Save to Local History ] (src/storage/repositories/predictionRepository.js)
```

---

## ⚙️ Application Preprocessing Baseline

The current preprocessing pipeline in [src/preprocessing/](src/preprocessing/) outputs a standardized tensor format by default:
* **Tensor Shape:** `[1, 224, 224, 3]` (Batch, Height, Width, Channels)
* **Data Type:** `Float32Array`
* **Pixel Value Range:** `[0, 255]` (Unnormalized)
* **Color Order:** RGB
* **Resampling:** Bilinear interpolation (64×64 intermediate downscale → 224×224 final upscale)

*If any model requires a different input specification (e.g. normalization to `[0, 1]` or `[-1, 1]`, INT8 quantization, or BGR order), document it in the respective "Required Preprocessing" section below.*

---

## 📦 Model 1 — Object Detection (External Eye Validation)

**Purpose:** Determine whether the input image contains the correct target object/region: an external human eye.

| Specification Property | Detail / Value |
| :--- | :--- |
| **Model File Format** | `[TODO: e.g., TensorFlow Lite (.tflite), ONNX (.onnx)]` |
| **Model File Name** | `[TODO: e.g., eye_detector_v1.tflite]` |
| **Input Tensor Shape** | `[TODO: e.g., [1, 224, 224, 3]]` |
| **Input Tensor Data Type** | `[TODO: e.g., Float32 / Uint8 / Int8]` |
| **Input Pixel Range** | `[TODO: e.g., [0, 255], [0.0, 1.0], or [-1.0, 1.0]]` |
| **Input Color Format** | `[TODO: e.g., RGB / BGR / Grayscale]` |
| **Output Tensor Shape** | `[TODO: e.g., [1, 2] (classification logits/probabilities) or [1, N, 4] (bounding boxes)]` |
| **Output Tensor Data Type** | `[TODO: e.g., Float32]` |
| **Meaning of Each Output** | `[TODO: Describe output tensor indices, e.g., Index 0: Not-Eye, Index 1: Eye]` |
| **Confidence Interpretation** | `[TODO: e.g., Sigmoid output / Softmax probability for the eye class]` |
| **Validation Threshold** | `[TODO: e.g., Confidence >= 0.70 required to consider isValidObject = true]` |
| **Required Preprocessing** | `[TODO: Specify any additional operations beyond default (e.g., mean subtraction, std normalization)]` |

---

## 📦 Model 2 — Binary Disease Classification

**Purpose:** Runs **ONLY** when Model 1 validates the image. Determines whether the valid external eye shows signs of disease (healthy vs. diseased).

| Specification Property | Detail / Value |
| :--- | :--- |
| **Model File Format** | `[TODO: e.g., TensorFlow Lite (.tflite), ONNX (.onnx)]` |
| **Model File Name** | `[TODO: e.g., eye_disease_binary_v1.tflite]` |
| **Input Tensor Shape** | `[TODO: e.g., [1, 224, 224, 3]]` |
| **Input Tensor Data Type** | `[TODO: e.g., Float32 / Uint8 / Int8]` |
| **Input Pixel Range** | `[TODO: e.g., [0, 255], [0.0, 1.0], or [-1.0, 1.0]]` |
| **Input Color Format** | `[TODO: e.g., RGB / BGR]` |
| **Output Tensor Shape** | `[TODO: e.g., [1, 1] (sigmoid logit) or [1, 2] (softmax logits)]` |
| **Output Tensor Data Type** | `[TODO: e.g., Float32]` |
| **Healthy/Diseased Output Mapping** | `[TODO: e.g., Output <= threshold: Healthy (hasDisease = false); Output > threshold: Diseased (hasDisease = true)]` |
| **Confidence Interpretation** | `[TODO: e.g., Probability of pathology presence (0.0 to 1.0)]` |
| **Classification Threshold** | `[TODO: e.g., 0.50]` |
| **Required Preprocessing** | `[TODO: Specify any custom normalization, aspect-ratio handling, or channel formatting]` |

---

## 📦 Model 3 — Multiclass Disease Classification

**Purpose:** Runs **ONLY** when Model 1 passes **AND** Model 2 detects disease. Classifies the disease into one of the project's 4–5 disease classes.

| Specification Property | Detail / Value |
| :--- | :--- |
| **Model File Format** | `[TODO: e.g., TensorFlow Lite (.tflite), ONNX (.onnx)]` |
| **Model File Name** | `[TODO: e.g., eye_disease_multiclass_v1.tflite]` |
| **Input Tensor Shape** | `[TODO: e.g., [1, 224, 224, 3]]` |
| **Input Tensor Data Type** | `[TODO: e.g., Float32 / Uint8 / Int8]` |
| **Input Pixel Range** | `[TODO: e.g., [0, 255], [0.0, 1.0], or [-1.0, 1.0]]` |
| **Input Color Format** | `[TODO: e.g., RGB / BGR]` |
| **Output Tensor Shape** | `[TODO: e.g., [1, 4] or [1, 5]]` |
| **Output Tensor Data Type** | `[TODO: e.g., Float32]` |
| **Confidence Interpretation** | `[TODO: e.g., Softmax probability distribution across disease classes]` |
| **Required Preprocessing** | `[TODO: Specify any model-specific normalization parameters]` |

### Disease Class Labels & Exact Index Mapping
Fill in the exact index-to-class mapping output by the model's final classification layer:

| Output Tensor Index | Disease Class Label | Description |
| :---: | :--- | :--- |
| **0** | `[TODO: e.g., Cataract]` | `[TODO: Brief clinical description]` |
| **1** | `[TODO: e.g., Diabetic Retinopathy]` | `[TODO: Brief clinical description]` |
| **2** | `[TODO: e.g., Glaucoma]` | `[TODO: Brief clinical description]` |
| **3** | `[TODO: e.g., Conjunctivitis]` | `[TODO: Brief clinical description]` |
| **4** | `[TODO: e.g., Other / Normal]` | `[TODO: Optional 5th class]` |

---

## 🛠️ Code Integration Target Files

Once the model files and the above specifications are provided, integration will touch only these designated adapter files:

1. **Model Binaries Placement:**
   * Place compiled model files in `src/models/assets/` or native asset folders (`android/app/src/main/assets/`).
2. **Model 1 Adapter Update:**
   * Update `load()` and `predict()` in [src/models/objectDetector.js](src/models/objectDetector.js).
3. **Model 2 Adapter Update:**
   * Update `load()` and `predict()` in [src/models/diseaseBinaryClassifier.js](src/models/diseaseBinaryClassifier.js).
4. **Model 3 Adapter Update:**
   * Update `load()` and `predict()` in [src/models/diseaseMultiClassifier.js](src/models/diseaseMultiClassifier.js).
5. **Preprocessing Adjustments (if needed):**
   * Update [src/preprocessing/tensorFormatter.js](src/preprocessing/tensorFormatter.js) only if any model requires non-default normalization or shape configurations.
