/**
 * Model 3: Multiclass Disease Classification Model Adapter
 *
 * Purpose:
 * Runs ONLY when Model 1 passes AND Model 2 detects disease.
 * Classifies the disease into one of the project's disease classes.
 *
 * Contract:
 * - input: diseased image / preprocessed tensor
 * - output: { predictedClass: string, confidence: number, probabilities: object }
 *
 * Lifecycle:
 * UNLOADED → LOADING → READY → ERROR
 */

import { MODEL_STATES } from '../types/model.js';

export class DiseaseMultiClassifier {
  /**
   * @param {Object} [options]
   * @param {Object} [options.engine] - Optional underlying inference engine
   */
  constructor(options = {}) {
    this.state = MODEL_STATES.UNLOADED;
    this.engine = options.engine || null;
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
   * Initializes and loads the multiclass disease classifier model into memory.
   *
   * @param {Object} [options] - Loading parameters (custom engine, loader, or config)
   * @param {Object} [options.engine] - Optional inference engine instance
   * @param {Function} [options.loader] - Optional async loader function returning an engine
   * @returns {Promise<boolean>} True when successfully loaded
   */
  async load(options = {}) {
    this.state = MODEL_STATES.LOADING;
    this.error = null;

    try {
      if (options.engine) {
        this.engine = options.engine;
      } else if (typeof options.loader === 'function') {
        this.engine = await options.loader();
      }

      // If engine has its own load lifecycle, invoke it
      if (this.engine && typeof this.engine.load === 'function') {
        await this.engine.load();
      }

      // Ensure an engine is available
      if (!this.engine) {
        throw new Error('No inference engine or model file provided for DiseaseMultiClassifier.');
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
   * Classifies the specific disease type from the input.
   *
   * @param {any} input - Preprocessed image buffer or model-ready tensor
   * @returns {Promise<import('../types/model.js').DiseaseMultiClassOutput>}
   */
  async predict(input) {
    if (!this.isReady()) {
      throw new Error(
        `[DiseaseMultiClassifier] Model is not loaded. Current state: ${this.state}. Call load() before calling predict().`
      );
    }

    try {
      const runner = typeof this.engine.run === 'function' ? this.engine.run : this.engine.predict;
      if (typeof runner !== 'function') {
        throw new Error('Configured inference engine does not implement run() or predict().');
      }

      const rawOutput = await runner.call(this.engine, input);
      return this._formatOutput(rawOutput);
    } catch (err) {
      this.state = MODEL_STATES.ERROR;
      this.error = err.message || String(err);
      throw new Error(`[DiseaseMultiClassifier] Inference failed: ${this.error}`);
    }
  }

  /**
   * Formats raw engine output into the strict DiseaseMultiClassOutput contract.
   * @private
   */
  _formatOutput(rawOutput) {
    if (rawOutput && typeof rawOutput === 'object' && 'predictedClass' in rawOutput) {
      return {
        predictedClass: String(rawOutput.predictedClass),
        confidence: Number(rawOutput.confidence ?? 0),
        probabilities: rawOutput.probabilities && typeof rawOutput.probabilities === 'object'
          ? rawOutput.probabilities
          : {},
      };
    }

    throw new Error('[DiseaseMultiClassifier] Inference engine returned unrecognized output format.');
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
        // Suppress unload errors to ensure state reset
      }
    }
    this.engine = null;
    this.error = null;
    this.state = MODEL_STATES.UNLOADED;
  }
}

export const diseaseMultiClassifier = new DiseaseMultiClassifier();
export default diseaseMultiClassifier;
