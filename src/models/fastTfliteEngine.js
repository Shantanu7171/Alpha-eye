/**
 * FastTfliteEngine
 *
 * Android mobile runtime engine bridge wrapping react-native-fast-tflite@1.5.1
 * for use by on-device model adapters (DiseaseBinaryClassifier, DiseaseMultiClassifier).
 *
 * Conforms to the adapter engine contract:
 * - engine.load(modelSource)
 * - engine.run(inputTensor) -> Float32Array
 * - engine.unload()
 */

import { loadTensorflowModel } from 'react-native-fast-tflite';

export class FastTfliteEngine {
  /**
   * @param {Object} [options]
   * @param {number|Object|string} [options.source] - Metro asset require(..) or { url: string }
   * @param {'default'|'android-gpu'|'nnapi'} [options.delegate='default'] - TFLite delegate
   */
  constructor(options = {}) {
    this.source = options.source || null;
    this.delegate = options.delegate || 'default';
    this.model = null;
  }

  /**
   * Loads the model via react-native-fast-tflite.
   *
   * @param {number|Object|string} [source] - Optional source override
   * @returns {Promise<void>}
   */
  async load(source) {
    let targetSource = this.source;

    // If source passed explicitly is a valid require(..) number or { url } object, use it
    if (typeof source === 'number' || (typeof source === 'object' && source !== null && 'url' in source)) {
      targetSource = source;
    } else if (typeof source === 'string') {
      if (source.startsWith('http://') || source.startsWith('https://') || source.startsWith('file://')) {
        targetSource = { url: source };
      }
    }

    if (!targetSource) {
      throw new Error(
        '[FastTfliteEngine] No valid model asset source found. Expected require(..) asset number or { url: string }.'
      );
    }

    this.model = await loadTensorflowModel(targetSource, this.delegate);
    if (!this.model) {
      throw new Error('[FastTfliteEngine] Failed to load model through react-native-fast-tflite.');
    }
  }

  /**
   * Executes real model inference on the mobile device.
   *
   * 1. Converts input Float32Array (or tensor object { data: Float32Array }) into buffer format expected by fast-tflite.
   * 2. Calls model.run([inputBuffer]).
   * 3. Converts returned output buffer into Float32Array.
   *
   * Note: Does NOT perform disease thresholding or output parsing;
   * raw output is passed directly to the adapter for contract formatting.
   *
   * @param {Float32Array|ArrayBufferView|{data: Float32Array}} inputTensor - Validated input tensor [1, 224, 224, 3]
   * @returns {Promise<Float32Array>} Raw model output tensor as Float32Array
   */
  async run(inputTensor) {
    if (!this.model) {
      throw new Error('[FastTfliteEngine] Model is not loaded. Call load() before run().');
    }

    // Support both direct Float32Array and tensor descriptor object { data: Float32Array }
    const rawData = (inputTensor && inputTensor.data) ? inputTensor.data : inputTensor;

    // Convert input Float32Array into TypedArray / buffer format for fast-tflite
    let inputBuffer;
    if (rawData instanceof Float32Array) {
      inputBuffer = rawData;
    } else if (rawData?.buffer instanceof ArrayBuffer) {
      inputBuffer = new Float32Array(rawData.buffer, rawData.byteOffset, rawData.byteLength / 4);
    } else {
      inputBuffer = new Float32Array(rawData);
    }

    // Execute real TFLite model on device: model.run([inputBuffer])
    const outputs = await this.model.run([inputBuffer]);

    if (!outputs || outputs.length === 0) {
      throw new Error('[FastTfliteEngine] Model run produced no output buffers.');
    }

    // Convert returned output buffer to Float32Array
    const rawOutput = outputs[0];
    if (rawOutput instanceof Float32Array) {
      return rawOutput;
    } else if (rawOutput instanceof ArrayBuffer) {
      return new Float32Array(rawOutput);
    } else if (rawOutput?.buffer instanceof ArrayBuffer) {
      return new Float32Array(rawOutput.buffer, rawOutput.byteOffset, rawOutput.byteLength / 4);
    } else {
      return new Float32Array(rawOutput);
    }
  }

  /**
   * Unloads the model and releases native resources.
   * @returns {Promise<void>}
   */
  async unload() {
    this.model = null;
  }
}

export default FastTfliteEngine;
