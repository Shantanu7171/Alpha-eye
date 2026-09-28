/**
 * Color Space Converter Module
 *
 * Ensures all incoming image buffers are converted to standard 3-channel RGB.
 * Handles RGBA (4-channel) by stripping alpha, and Grayscale (1-channel) by replication.
 */

/**
 * Converts a decoded image buffer to standard 3-channel RGB.
 *
 * @param {import('./imageDecoder.js').DecodedImage} image - Decoded image
 * @returns {import('./imageDecoder.js').DecodedImage} 3-channel RGB image
 */
export function convertToRGB(image) {
  const { width, height, data, channels } = image;
  const numPixels = width * height;

  if (channels === 3) {
    // Already RGB
    return {
      width,
      height,
      data: new Uint8Array(data),
      channels: 3,
    };
  }

  if (channels === 4) {
    // RGBA -> RGB (strip Alpha channel)
    const rgbData = new Uint8Array(numPixels * 3);
    for (let i = 0; i < numPixels; i++) {
      const srcIdx = i * 4;
      const dstIdx = i * 3;
      rgbData[dstIdx] = data[srcIdx];         // Red
      rgbData[dstIdx + 1] = data[srcIdx + 1]; // Green
      rgbData[dstIdx + 2] = data[srcIdx + 2]; // Blue
    }
    return {
      width,
      height,
      data: rgbData,
      channels: 3,
    };
  }

  if (channels === 1) {
    // Grayscale -> RGB (replicate single channel to R, G, B)
    const rgbData = new Uint8Array(numPixels * 3);
    for (let i = 0; i < numPixels; i++) {
      const val = data[i];
      const dstIdx = i * 3;
      rgbData[dstIdx] = val;     // Red
      rgbData[dstIdx + 1] = val; // Green
      rgbData[dstIdx + 2] = val; // Blue
    }
    return {
      width,
      height,
      data: rgbData,
      channels: 3,
    };
  }

  throw new Error(`Color conversion failed: Unsupported channel count (${channels}). Expected 1, 3, or 4.`);
}

export default {
  convertToRGB,
};
