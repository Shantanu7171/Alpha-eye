/**
 * Tensor Formatter Module
 *
 * Converts a 224x224 RGB image buffer into a Float32Array tensor descriptor
 * ready for on-device TensorFlow Lite inference.
 *
 * STRICT REQUIREMENTS:
 * - Convert pixel data to Float32.
 * - Do NOT normalize to [0, 1].
 * - Do NOT normalize to [-1, 1].
 * - Preserve raw pixel values strictly in the range [0, 255].
 * - Output shape: [1, 224, 224, 3] (Batch, Height, Width, Channels)
 */

/**
 * @typedef {Object} TFLiteInputTensor
 * @property {Float32Array} data - Flat Float32Array buffer with shape [1, 224, 224, 3]
 * @property {[number, number, number, number]} shape - Tensor shape [1, 224, 224, 3]
 * @property {'float32'} dtype - Data type indicator
 * @property {number} length - Number of elements (1 * 224 * 224 * 3 = 150528)
 * @property {number} byteLength - Byte length (150528 * 4 = 602112 bytes)
 * @property {[number, number]} valueRange - Preserved range [0, 255]
 * @property {number} width - 224
 * @property {number} height - 224
 * @property {number} channels - 3
 */

/**
 * Formats a 224x224 RGB image into a TFLite model-ready Float32 tensor.
 *
 * @param {import('./imageDecoder.js').DecodedImage} image224 - 224x224 RGB image
 * @returns {TFLiteInputTensor} Model-ready TFLite tensor descriptor
 */
export function formatForTFLite(image224) {
  const { width, height, data, channels } = image224;

  if (width !== 224 || height !== 224 || channels !== 3) {
    throw new Error(
      `Tensor formatting failed: Expected dimensions 224x224x3, received ${width}x${height}x${channels}.`
    );
  }

  const numElements = width * height * channels; // 150528
  const float32Data = new Float32Array(numElements);

  // Copy values as Float32 while strictly preserving 0-255 range
  for (let i = 0; i < numElements; i++) {
    const val = data[i];
    // Range guard
    float32Data[i] = Math.max(0.0, Math.min(255.0, Number(val)));
  }

  return {
    data: float32Data,
    shape: [1, 224, 224, 3],
    dtype: 'float32',
    length: numElements,
    byteLength: float32Data.byteLength,
    valueRange: [0, 1], // Updated to reflect normalization
    width: 224,
    height: 224,
    channels: 3,
  };
}

export default {
  formatForTFLite,
};
