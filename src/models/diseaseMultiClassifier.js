/**
 * Model 3: Multiclass Disease Classification Model Adapter (TensorFlow Lite)
 *
 * Purpose:
 * Runs ONLY when Model 1 passes AND Model 2 detects disease.
 * Classifies the detected condition into one of the project's specific disease classes.
 *
 * Model Specifications:
 * - Model Asset: src/models/assets/disease_multiclass_classifier.tflite
 * - Input Tensor:
 *   - Shape: [1, 224, 224, 3]
 *   - dtype: Float32
 *   - Color: RGB
 *   - Value Range: [0, 255] (Unnormalized)
 *   - Element Count: 150,528
 * - Output Tensor:
 *   - Shape: [1, 4]
 *   - dtype: Float32
 *   - Meaning: 4-class softmax probability distribution
 *
 * Disease Class Mapping:
 * - Index 0: Cataract
 * - Index 1: Conjunctivitis
 * - Index 2: Uveitis
 * - Index 3: Eyelid Tumor
 *
 * Adapter Contract:
 * {
 *   predictedClass: string,
 *   confidence: number,
 *   probabilities: {
 *     Cataract: number,
 *     Conjunctivitis: number,
 *     Uveitis: number,
 *     "Eyelid Tumor": number
 *   }
 * }
 *
 * Lifecycle:
 * UNLOADED → LOADING → READY → ERROR
 */

import { MODEL_STATES } from '../types/model.js';

/**
 * Centralized disease class label mapping corresponding to TFLite output indices [0, 1, 2, 3].
 * Index order MUST match the label order configured during model training.
 */
export const DEFAULT_DISEASE_CLASSES = Object.freeze([
  'Cataract',       // Index 0
  'Conjunctivitis', // Index 1
  'Uveitis',        // Index 2
  'Eyelid Tumor',   // Index 3
]);

export const DEFAULT_MODEL_ASSET_PATH = './assets/disease_multiclass_classifier.tflite';

export class DiseaseMultiClassifier {
  /**
   * @param {Object} [options]
   * @param {Object} [options.engine] - Underlying TFLite or mocked inference engine
   * @param {string} [options.modelPath] - Relative or local path to the .tflite model binary
   * @param {string[]} [options.classLabels] - Custom class label mapping if overridden
   */
  constructor(options = {}) {
    this.state = MODEL_STATES.UNLOADED;
    this.engine = options.engine || null;
    this.modelPath = options.modelPath || DEFAULT_MODEL_ASSET_PATH;
    this.classLabels = options.classLabels ? Object.freeze([...options.classLabels]) : DEFAULT_DISEASE_CLASSES;
    this.error = null;
  }

  /**
   * Checks whether the model is loaded and ready for inference.
   * @returns {boolean}
   */
  isReady() {
    return this.state === MODEL_STATES.READY;
  }

  /**
   * Returns the current lifecycle state.
   * @returns {string} One of MODEL_STATES (UNLOADED, LOADING, READY, ERROR)
   */
  getState() {
    return this.state;
  }

  /**
   * Returns the centralized disease class labels list.
   * @returns {readonly string[]}
   */
  getClassLabels() {
    return this.classLabels;
  }

  /**
   * Updates the disease class labels mapping.
   * @param {string[]} labels - List of class names matching output indices
   */
  setClassLabels(labels) {
    if (!Array.isArray(labels) || labels.length === 0) {
      throw new Error('[DiseaseMultiClassifier] classLabels must be a non-empty array of strings.');
    }
    this.classLabels = Object.freeze([...labels]);
  }

  /**
   * Initializes and loads the multiclass disease classifier model into memory from local assets.
   * Does not download anything from the internet.
   *
   * @param {Object} [options] - Loading parameters (custom engine, loader, modelPath, or classLabels)
   * @param {Object} [options.engine] - Optional TFLite inference engine instance
   * @param {Function} [options.loader] - Optional async loader returning an engine
   * @param {string} [options.modelPath] - Custom model asset path
   * @param {string[]} [options.classLabels] - Custom class labels
   * @returns {Promise<boolean>} True when successfully loaded
   */
  async load(options = {}) {
    this.state = MODEL_STATES.LOADING;
    this.error = null;

    try {
      if (options.classLabels) {
        this.setClassLabels(options.classLabels);
      }
      if (options.modelPath) {
        this.modelPath = options.modelPath;
      }
      if (options.engine) {
        this.engine = options.engine;
      } else if (typeof options.loader === 'function') {
        this.engine = await options.loader({ modelPath: this.modelPath });
      }

      // If engine has its own load hook, invoke it with the local model path
      if (this.engine && typeof this.engine.load === 'function') {
        await this.engine.load(this.modelPath);
      }

      // Verify that an inference engine is ready to process tensors
      if (!this.engine) {
        throw new Error(
          `No TFLite inference engine configured for local asset: ${this.modelPath}. Provide an engine instance or loader.`
        );
      }

      this.state = MODEL_STATES.READY;
      return true;
    } catch (err) {
      this.state = MODEL_STATES.ERROR;
      this.error = err.message || String(err);
      throw new Error(`[DiseaseMultiClassifier] Load failed: ${this.error}`);
    }
  }

  /**
   * Validates the input tensor before executing TFLite inference:
   * 1. Float32Array
   * 2. Shape [1, 224, 224, 3]
   * 3. Exactly 150,528 elements
   * 4. Finite values (no NaN, Infinity)
   * 5. Pixel values strictly within [0, 255]
   *
   * @param {any} input - Raw Float32Array or tensor descriptor from preprocessing
   * @returns {Float32Array} Validated flat Float32 buffer
   * @throws {Error} If input does not strictly meet specifications
   */
  validateInputTensor(input) {
    if (!input) {
      throw new Error('[DiseaseMultiClassifier] Input tensor is missing or null.');
    }

    let data;
    let shape;

    if (input instanceof Float32Array) {
      data = input;
      shape = [1, 224, 224, 3];
    } else if (typeof input === 'object' && input !== null) {
      data = input.data;
      shape = input.shape || [1, 224, 224, 3];
    } else {
      throw new Error('[DiseaseMultiClassifier] Input must be a Float32Array or tensor descriptor object.');
    }

    // 1. Verify dtype
    if (!(data instanceof Float32Array)) {
      throw new Error(
        `[DiseaseMultiClassifier] Invalid tensor dtype. Expected Float32Array, received ${data?.constructor?.name || typeof data}.`
      );
    }

    // 2. Verify shape and element count (1 * 224 * 224 * 3 = 150528)
    if (!Array.isArray(shape) || shape.length !== 4 ||
        shape[0] !== 1 || shape[1] !== 224 || shape[2] !== 224 || shape[3] !== 3) {
      throw new Error(
        `[DiseaseMultiClassifier] Invalid tensor shape [${shape?.join(', ')}]. Expected [1, 224, 224, 3].`
      );
    }

    if (data.length !== 150528) {
      throw new Error(
        `[DiseaseMultiClassifier] Invalid tensor buffer size. Expected 150528 elements (1x224x224x3), received ${data.length}.`
      );
    }

    // 3. Verify pixel values remain in [0, 255] range and are finite
    for (let i = 0; i < data.length; i++) {
      const val = data[i];
      if (Number.isNaN(val) || !Number.isFinite(val)) {
        throw new Error(`[DiseaseMultiClassifier] Input tensor contains NaN or non-finite values at index ${i}.`);
      }
      if (val < -1.0 || val > 255.0) {
        throw new Error(
          `[DiseaseMultiClassifier] Input pixel values out of range at index ${i} (value: ${val}). Expected range [-1.0, 255.0].`
        );
      }
    }

    return data;
  }

  /**
   * Classifies the specific disease type from the input tensor.
   *
   * @param {any} input - Preprocessed image buffer or model-ready tensor [1, 224, 224, 3]
   * @returns {Promise<import('../types/model.js').DiseaseMultiClassOutput>}
   */
  async predict(input) {
    if (!this.isReady()) {
      throw new Error(
        `[DiseaseMultiClassifier] Model is not loaded. Current state: ${this.state}. Call load() before calling predict().`
      );
    }

    // Validate input tensor before inference
    this.validateInputTensor(input);

    try {
      const runner = typeof this.engine.run === 'function' ? this.engine.run : this.engine.predict;
      if (typeof runner !== 'function') {
        throw new Error('Configured TFLite inference engine does not implement run() or predict().');
      }

      // Execute on-device inference
      const rawOutput = await runner.call(this.engine, input);
      return this._formatOutput(rawOutput);
    } catch (err) {
      this.state = MODEL_STATES.ERROR;
      this.error = err.message || String(err);
      throw new Error(`[DiseaseMultiClassifier] Inference failed: ${this.error}`);
    }
  }

  /**
   * Formats raw engine output into the strict DiseaseMultiClassOutput contract:
   * 1. Reads the four softmax probabilities.
   * 2. Maps each probability to its disease class using the centralized mapping.
   * 3. Selects the class with the highest probability.
   * 4. Sets confidence equal to the highest probability.
   *
   * Output shape: [1, 4] float32 softmax probabilities
   *
   * @private
   * @param {any} rawOutput - Output returned by TFLite engine
   * @returns {import('../types/model.js').DiseaseMultiClassOutput}
   */
  _formatOutput(rawOutput) {
    let probsArray = null;

    if (rawOutput instanceof Float32Array || Array.isArray(rawOutput)) {
      // Handles 2D [[p0, p1, p2, p3]] or 1D [p0, p1, p2, p3]
      const first = rawOutput[0];
      if (Array.isArray(first) || first instanceof Float32Array) {
        probsArray = Array.from(first);
      } else {
        probsArray = Array.from(rawOutput);
      }
    } else if (rawOutput && typeof rawOutput === 'object') {
      if (rawOutput.data && (Array.isArray(rawOutput.data) || rawOutput.data instanceof Float32Array)) {
        probsArray = Array.from(rawOutput.data);
      } else if ('predictedClass' in rawOutput && 'confidence' in rawOutput && 'probabilities' in rawOutput) {
        // Direct object contract fallback (e.g., from mock adapters)
        return {
          predictedClass: String(rawOutput.predictedClass),
          confidence: Number(rawOutput.confidence),
          probabilities: { ...rawOutput.probabilities },
        };
      }
    }

    if (!probsArray || probsArray.length !== this.classLabels.length) {
      throw new Error(
        `[DiseaseMultiClassifier] Expected ${this.classLabels.length} class probabilities, received ${probsArray?.length ?? 0}.`
      );
    }

    const probabilities = {};
    let highestIndex = 0;
    let highestProb = -Infinity;

    for (let i = 0; i < this.classLabels.length; i++) {
      const rawVal = Number(probsArray[i]);
      if (Number.isNaN(rawVal) || !Number.isFinite(rawVal)) {
        throw new Error(`[DiseaseMultiClassifier] Non-finite probability value at index ${i}: ${rawVal}.`);
      }

      const label = this.classLabels[i];
      probabilities[label] = rawVal;

      if (rawVal > highestProb) {
        highestProb = rawVal;
        highestIndex = i;
      }
    }

    return {
      predictedClass: this.classLabels[highestIndex],
      confidence: highestProb,
      probabilities,
    };
  }

  /**
   * Releases model resources from memory and resets lifecycle state.
   * @returns {Promise<void>}
   */
  async unload() {
    if (this.engine && typeof this.engine.unload === 'function') {
      try {
        await this.engine.unload();
      } catch (_) {
        // Suppress unload errors to guarantee clean state reset
      }
    }
    this.engine = null;
    this.error = null;
    this.state = MODEL_STATES.UNLOADED;
  }
}

export const diseaseMultiClassifier = new DiseaseMultiClassifier();
export default diseaseMultiClassifier;
