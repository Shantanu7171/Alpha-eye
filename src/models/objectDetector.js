/**
 * Model 1: Object Detection Model Adapter
 *
 * Purpose:
 * Determines whether the input image contains the correct target object/region:
 * an external human eye.
 *
 * Contract:
 * - input: image / preprocessed tensor
 * - output: { isValidObject: boolean, confidence: number }
 *
 * Lifecycle:
 * UNLOADED → LOADING → READY → ERROR
 */

import { MODEL_STATES } from '../types/model.js';

export class ObjectDetector {
  /**
   * @param {Object} [options]
   * @param {Object} [options.engine] - Optional underlying inference engine (e.g. mocked or native TFLite runner)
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
   * Initializes and loads the object detector model into memory.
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
        throw new Error('No inference engine or model file provided for ObjectDetector.');
      }

      this.state = MODEL_STATES.READY;
      return true;
    } catch (err) {
      this.state = MODEL_STATES.ERROR;
      this.error = err.message || String(err);
      throw new Error(`[ObjectDetector] Load failed: ${this.error}`);
    }
  }

  /**
   * Detects whether the input image contains an external human eye.
   *
   * @param {any} input - Preprocessed image buffer or model-ready tensor
   * @returns {Promise<import('../types/model.js').ObjectDetectionOutput>}
   */
  async predict(input) {
    if (!this.isReady()) {
      throw new Error(
        `[ObjectDetector] Model is not loaded. Current state: ${this.state}. Call load() before calling predict().`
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
      throw new Error(`[ObjectDetector] Inference failed: ${this.error}`);
    }
  }

  /**
   * Formats raw engine output into the strict ObjectDetectionOutput contract.
   * @private
   */
  _formatOutput(rawOutput) {
    if (rawOutput && typeof rawOutput === 'object' && 'isValidObject' in rawOutput) {
      return {
        isValidObject: Boolean(rawOutput.isValidObject),
        confidence: Number(rawOutput.confidence ?? 0),
      };
    }

    if (typeof rawOutput === 'number') {
      return {
        isValidObject: rawOutput > 0.5,
        confidence: rawOutput,
      };
    }

    throw new Error('[ObjectDetector] Inference engine returned unrecognized output format.');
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

export const objectDetector = new ObjectDetector();
export default objectDetector;
