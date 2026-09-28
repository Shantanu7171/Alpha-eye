/**
 * Image Preprocessing Pipeline Orchestrator
 *
 * Implements the sequential image preprocessing pipeline:
 * Camera/Gallery Image
 * → Decode image
 * → Convert to RGB
 * → Basic quality checks
 * → Resize to 64×64
 * → Resize to 224×224
 * → Convert to Float32
 * → Keep pixel values in range 0–255
 * → Return model-ready input for TFLite inference
 */

import { decodeImage } from './imageDecoder.js';
import { convertToRGB } from './colorConverter.js';
import { validateImageQuality } from './qualityChecker.js';
import { performSequentialResize } from './resizer.js';
import { formatForTFLite } from './tensorFormatter.js';

export class ImagePreprocessor {
  /**
   * Executes the full image preprocessing workflow.
   *
   * @param {any} rawImageInput - Raw image object or buffer from Camera/Gallery
   * @returns {Promise<import('./tensorFormatter.js').TFLiteInputTensor>} Model-ready TFLite tensor
   */
  static async process(rawImageInput) {
    // 1. Decode image (validates that image can be decoded)
    const decoded = decodeImage(rawImageInput);

    // 2. Convert to standard 3-channel RGB
    const rgbImage = convertToRGB(decoded);

    // 3. Basic quality validation for unusable/blank images
    validateImageQuality(rgbImage);

    // 4 & 5. Sequential resize: 64x64 followed by 224x224
    const { final224 } = performSequentialResize(rgbImage);

    // 6 & 7. Convert to Float32, preserve 0-255 range, format for TFLite
    const tfliteTensor = formatForTFLite(final224);

    return tfliteTensor;
  }
}

export default ImagePreprocessor;
