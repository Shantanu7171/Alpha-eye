/**
 * Preprocessing Module Entry
 * Exports individual pipeline steps and the complete ImagePreprocessor orchestrator.
 */

import { ImagePreprocessor } from './imagePreprocessor.js';

export * from './imageDecoder.js';
export * from './colorConverter.js';
export * from './qualityChecker.js';
export * from './resizer.js';
export * from './tensorFormatter.js';
export * from './imagePreprocessor.js';

/**
 * Convenience entry point to run preprocessing on an image input.
 *
 * @param {any} image - Raw image from Camera or Gallery
 * @returns {Promise<import('./tensorFormatter.js').TFLiteInputTensor>}
 */
export async function preprocessImage(image) {
  return ImagePreprocessor.process(image);
}

export default {
  ImagePreprocessor,
  preprocessImage,
};
