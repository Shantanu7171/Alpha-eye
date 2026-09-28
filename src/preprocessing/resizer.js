/**
 * Image Resizer Module
 *
 * Implements bilinear interpolation resampling in pure JavaScript.
 * Supports the required two-stage sequential resize:
 * 1. Downscale/resize to 64x64
 * 2. Upscale/resize to 224x224
 */

/**
 * Resamples an RGB image to target dimensions using bilinear interpolation.
 *
 * @param {import('./imageDecoder.js').DecodedImage} src - Source RGB image
 * @param {number} dstWidth - Destination width in pixels
 * @param {number} dstHeight - Destination height in pixels
 * @returns {import('./imageDecoder.js').DecodedImage} Resized RGB image
 */
export function resizeImage(src, dstWidth, dstHeight) {
  const { width: srcW, height: srcH, data: srcData, channels = 3 } = src;
  const dstData = new Uint8Array(dstWidth * dstHeight * channels);

  const xRatio = srcW / dstWidth;
  const yRatio = srcH / dstHeight;

  for (let y = 0; y < dstHeight; y++) {
    // Map to continuous coordinates in source image
    const srcY = (y + 0.5) * yRatio - 0.5;
    const yFloor = Math.floor(srcY);
    const yTop = Math.max(0, Math.min(srcH - 1, yFloor));
    const yBottom = Math.max(0, Math.min(srcH - 1, yFloor + 1));
    const yWeight = Math.max(0, Math.min(1, srcY - yFloor));

    for (let x = 0; x < dstWidth; x++) {
      const srcX = (x + 0.5) * xRatio - 0.5;
      const xFloor = Math.floor(srcX);
      const xLeft = Math.max(0, Math.min(srcW - 1, xFloor));
      const xRight = Math.max(0, Math.min(srcW - 1, xFloor + 1));
      const xWeight = Math.max(0, Math.min(1, srcX - xFloor));

      const dstIndex = (y * dstWidth + x) * channels;

      for (let c = 0; c < channels; c++) {
        // Sample the 4 surrounding pixels
        const topLeft = srcData[(yTop * srcW + xLeft) * channels + c];
        const topRight = srcData[(yTop * srcW + xRight) * channels + c];
        const bottomLeft = srcData[(yBottom * srcW + xLeft) * channels + c];
        const bottomRight = srcData[(yBottom * srcW + xRight) * channels + c];

        // Bilinear interpolation
        const top = topLeft + (topRight - topLeft) * xWeight;
        const bottom = bottomLeft + (bottomRight - bottomLeft) * xWeight;
        const interpolated = top + (bottom - top) * yWeight;

        dstData[dstIndex + c] = Math.round(Math.max(0, Math.min(255, interpolated)));
      }
    }
  }

  return {
    width: dstWidth,
    height: dstHeight,
    data: dstData,
    channels,
  };
}

/**
 * Performs the mandatory two-stage resize pipeline:
 * Step 1: Resize to 64x64
 * Step 2: Resize from 64x64 to 224x224
 *
 * @param {import('./imageDecoder.js').DecodedImage} rgbImage - Input RGB image
 * @returns {{ intermediate64: import('./imageDecoder.js').DecodedImage, final224: import('./imageDecoder.js').DecodedImage }}
 */
export function performSequentialResize(rgbImage) {
  // Step 1: Resize to 64x64
  const intermediate64 = resizeImage(rgbImage, 64, 64);

  // Step 2: Resize to 224x224
  const final224 = resizeImage(intermediate64, 224, 224);

  return {
    intermediate64,
    final224,
  };
}

export default {
  resizeImage,
  performSequentialResize,
};
