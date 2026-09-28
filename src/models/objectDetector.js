/**
 * Model 1: Object Detection Model Adapter
 *
 * Purpose:
 * Determines whether the input image contains the correct target object/region:
 * an external human eye.
 *
 * Contract:
 * - input: image
 * - output: { isValidObject: boolean, confidence: number }
 *
 * Framework-independent placeholder adapter. Model weights, runtime, and
 * inference logic will be integrated once model specifications are provided.
 */

export class ObjectDetector {
  constructor() {
    this.isLoaded = false;
  }

  /**
   * Initializes and loads the object detection model into memory.
   * @returns {Promise<void>}
   */
  async load() {
    // Model loading implementation will be added once model file is provided
    throw new Error('ObjectDetector.load() is not implemented yet.');
  }

  /**
   * Detects whether the input image contains an external human eye.
   *
   * @param {any} image - Raw image reference or input buffer
   * @returns {Promise<import('../types/model.js').ObjectDetectionOutput>}
   */
  async predict(image) {
    // Inference logic will be added once model file is provided
    throw new Error('ObjectDetector.predict() is not implemented yet.');
  }

  /**
   * Releases model resources from memory.
   * @returns {Promise<void>}
   */
  async unload() {
    this.isLoaded = false;
  }
}

export const objectDetector = new ObjectDetector();
export default objectDetector;
