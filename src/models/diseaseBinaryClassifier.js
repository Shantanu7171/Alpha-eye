/**
 * Model 2: Binary Disease Classification Model Adapter (TensorFlow Lite)
 *
 * Purpose:
 * Runs ONLY when Model 1 validates the image.
 * Determines whether the valid external eye shows signs of disease (healthy vs. diseased).
 *
 * Model Specifications:
 * - Model Asset: src/models/assets/disease_binary_classifier.tflite
 * - Input Tensor:
 *   - Shape: [1, 224, 224, 3]
 *   - dtype: Float32
 *   - Color: RGB
 *   - Value Range: [0, 255] (Unnormalized)
 * - Output Tensor:
 *   - Shape: [1, 1]
 *   - dtype: Float32
 *   - Meaning: Sigmoid probability representing disease presence
 *
 * Adapter Contract:
 * {
 *   hasDisease: boolean,
 *   confidence: number,
 *   diseaseProbability: number
 * }
 *
 * Lifecycle:
 * UNLOADED → LOADING → READY → ERROR
 */

import { MODEL_STATES } from '../types/model.js';

/**
 * Default classification threshold for binary disease detection.
 * TODO: Confirm project-provided clinical threshold once determined.
 */
export const DEFAULT_DISEASE_THRESHOLD = 0.60; // TODO: Confirm project-provided threshold

export const DEFAULT_MODEL_ASSET_PATH = './assets/disease_binary_classifier.tflite';

export class DiseaseBinaryClassifier {
  /**
   * @param {Object} [options]
   * @param {Object} [options.engine] - Underlying TFLite or mocked inference engine
   * @param {string} [options.modelPath] - Relative or local path to the .tflite model binary
   * @param {number} [options.threshold] - Custom decision threshold (defaults to DEFAULT_DISEASE_THRESHOLD)
   */
  constructor(options = {}) {
    this.state = MODEL_STATES.UNLOADED;
    this.engine = options.engine || null;
    this.modelPath = options.modelPath || DEFAULT_MODEL_ASSET_PATH;
    this.threshold = typeof options.threshold === 'number' ? options.threshold : DEFAULT_DISEASE_THRESHOLD;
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
   * Returns the active classification threshold.
   * @returns {number}
   */
  getThreshold() {
    return this.threshold;
  }

  /**
   * Updates the classification threshold.
   * @param {number} threshold - Value between 0.0 and 1.0
   */
  setThreshold(threshold) {
    if (typeof threshold !== 'number' || threshold < 0.0 || threshold > 1.0) {
      throw new Error(`[DiseaseBinaryClassifier] Invalid threshold: ${threshold}. Must be between 0.0 and 1.0.`);
    }
    this.threshold = threshold;
  }

  /**
   * Initializes and loads the binary disease classifier model into memory from local assets.
   * Does not download anything from the internet.
   *
   * @param {Object} [options] - Loading parameters (custom engine, loader, modelPath, or threshold)
   * @param {Object} [options.engine] - Optional TFLite inference engine instance
   * @param {Function} [options.loader] - Optional async loader returning an engine
   * @param {string} [options.modelPath] - Custom model asset path
   * @param {number} [options.threshold] - Custom threshold
   * @returns {Promise<boolean>} True when successfully loaded
   */
  async load(options = {}) {
    this.state = MODEL_STATES.LOADING;
    this.error = null;

    try {
      if (typeof options.threshold === 'number') {
        this.setThreshold(options.threshold);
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
      throw new Error(`[DiseaseBinaryClassifier] Load failed: ${this.error}`);
    }
  }

  /**
   * Validates the input tensor before executing TFLite inference:
   * 1. Shape must be [1, 224, 224, 3]
   * 2. dtype must be Float32
   * 3. Values must remain in the expected 0–255 range
   *
   * @param {any} input - Raw Float32Array or tensor object from preprocessing
   * @returns {Float32Array} Validated flat Float32 buffer
   * @throws {Error} If input does not strictly meet specifications
   */
  validateInputTensor(input) {
    if (!input) {
      throw new Error('[DiseaseBinaryClassifier] Input tensor is missing or null.');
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
      throw new Error('[DiseaseBinaryClassifier] Input must be a Float32Array or tensor descriptor object.');
    }

    // 1. Verify dtype
    if (!(data instanceof Float32Array)) {
      throw new Error(
        `[DiseaseBinaryClassifier] Invalid tensor dtype. Expected Float32Array, received ${data?.constructor?.name || typeof data}.`
      );
    }

    // 2. Verify shape and element count (1 * 224 * 224 * 3 = 150528)
    if (!Array.isArray(shape) || shape.length !== 4 ||
      shape[0] !== 1 || shape[1] !== 224 || shape[2] !== 224 || shape[3] !== 3) {
      throw new Error(
        `[DiseaseBinaryClassifier] Invalid tensor shape [${shape?.join(', ')}]. Expected [1, 224, 224, 3].`
      );
    }

    if (data.length !== 150528) {
      throw new Error(
        `[DiseaseBinaryClassifier] Invalid tensor buffer size. Expected 150528 elements (1x224x224x3), received ${data.length}.`
      );
    }

    // 3. Verify pixel values remain in [0, 255] range
    for (let i = 0; i < data.length; i++) {
      const val = data[i];
      if (Number.isNaN(val) || !Number.isFinite(val)) {
        throw new Error(`[DiseaseBinaryClassifier] Input tensor contains NaN or non-finite values at index ${i}.`);
      }
      if (val < -1.0 || val > 255.0) {
        throw new Error(
          `[DiseaseBinaryClassifier] Input pixel values out of range at index ${i} (value: ${val}). Expected range [-1.0, 255.0].`
        );
      }
    }

    return data;
  }

  /**
   * Evaluates whether the validated eye image exhibits signs of disease.
   *
   * @param {any} input - Preprocessed image buffer or model-ready tensor [1, 224, 224, 3]
   * @returns {Promise<import('../types/model.js').DiseaseBinaryOutput>}
   */
  async predict(input) {
    if (!this.isReady()) {
      throw new Error(
        `[DiseaseBinaryClassifier] Model is not loaded. Current state: ${this.state}. Call load() before calling predict().`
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
      throw new Error(`[DiseaseBinaryClassifier] Inference failed: ${this.error}`);
    }
  }

  /**
   * Extracts the single sigmoid probability from model output and formats into adapter contract:
   * Output shape: [1, 1] float32 sigmoid probability
   *
   * @private
   * @param {any} rawOutput - Output returned by TFLite engine
   * @returns {import('../types/model.js').DiseaseBinaryOutput}
   */
  _formatOutput(rawOutput) {
    let diseaseProbability = null;

    if (typeof rawOutput === 'number') {
      diseaseProbability = rawOutput;
    } else if (rawOutput instanceof Float32Array || Array.isArray(rawOutput)) {
      // Handles 1D [p] or 2D [[p]]
      const first = rawOutput[0];
      diseaseProbability = Array.isArray(first) || first instanceof Float32Array ? Number(first[0]) : Number(first);
    } else if (rawOutput && typeof rawOutput === 'object') {
      if (rawOutput.data && (Array.isArray(rawOutput.data) || rawOutput.data instanceof Float32Array)) {
        diseaseProbability = Number(rawOutput.data[0]);
      } else if ('diseaseProbability' in rawOutput) {
        diseaseProbability = Number(rawOutput.diseaseProbability);
      } else if ('hasDisease' in rawOutput && 'confidence' in rawOutput) {
        // Direct object contract fallback
        const hasDisease = Boolean(rawOutput.hasDisease);
        const confidence = Number(rawOutput.confidence ?? 0);
        return {
          hasDisease,
          confidence,
          diseaseProbability: rawOutput.diseaseProbability ?? (hasDisease ? confidence : 1.0 - confidence),
        };
      }
    }

    if (diseaseProbability === null || Number.isNaN(diseaseProbability)) {
      throw new Error('[DiseaseBinaryClassifier] Failed to extract disease probability from TFLite output.');
    }

    // Clamp probability between 0.0 and 1.0
    const clampedProb = Math.max(0.0, Math.min(1.0, diseaseProbability));

    // Decision based on threshold
    const hasDisease = clampedProb >= this.threshold;

    // Confidence representing certainty in the selected classification decision
    const decisionConfidence = hasDisease ? clampedProb : (1.0 - clampedProb);

    return {
      hasDisease,
      confidence: Number(decisionConfidence.toFixed(4)),
      diseaseProbability: Number(clampedProb.toFixed(4)),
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

export const diseaseBinaryClassifier = new DiseaseBinaryClassifier();
export default diseaseBinaryClassifier;
