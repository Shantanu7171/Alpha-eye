/**
 * Image Decoder Module
 *
 * Validates and decodes image input from Camera/Gallery into raw pixel representations.
 * Accepts image objects containing { width, height, data, channels } or binary buffers.
 */

/**
 * @typedef {Object} DecodedImage
 * @property {number} width - Image width in pixels
 * @property {number} height - Image height in pixels
 * @property {Uint8Array} data - Flat array of pixel values
 * @property {number} channels - Number of color channels (1 = Grayscale, 3 = RGB, 4 = RGBA)
 */

import { Buffer } from 'buffer';
import jpeg from 'jpeg-js';

/**
 * Validates and decodes an image input.
 *
 * @param {any} input - Raw image object or buffer representation
 * @returns {DecodedImage} Decoded image object
 * @throws {Error} If image is invalid or cannot be decoded
 */
export function decodeImage(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Image decoding failed: Invalid or missing image input.');
  }

  // Extract from base64 if provided by ImagePicker
  if (input.base64) {
    try {
      const buffer = Buffer.from(input.base64, 'base64');
      // Decode JPEG buffer to raw RGBA pixels
      const rawImageData = jpeg.decode(buffer, { useTArray: true });
      return {
        width: rawImageData.width,
        height: rawImageData.height,
        data: rawImageData.data,
        channels: 4, // jpeg-js returns RGBA (4 channels)
      };
    } catch (err) {
      throw new Error(`Image decoding failed (base64): ${err.message}`);
    }
  }

  const { width, height, data, channels = 3 } = input;

  if (typeof width !== 'number' || typeof height !== 'number' || width <= 0 || height <= 0) {
    throw new Error(`Image decoding failed: Invalid dimensions (${width}x${height}).`);
  }

  if (!data || (!Array.isArray(data) && !(data instanceof Uint8Array) && !(data instanceof Uint8ClampedArray))) {
    throw new Error('Image decoding failed: Missing or unreadable pixel buffer.');
  }

  const expectedLength = width * height * channels;
  if (data.length !== expectedLength) {
    throw new Error(
      `Image decoding failed: Buffer length mismatch. Expected ${expectedLength} bytes (${width}x${height}x${channels}), received ${data.length}.`
    );
  }

  return {
    width,
    height,
    data: data instanceof Uint8Array ? data : new Uint8Array(data),
    channels,
  };
}

export default {
  decodeImage,
};
