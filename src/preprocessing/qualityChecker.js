/**
 * Image Quality Checker Module
 *
 * Performs essential sanity checks on decoded RGB images to filter out unusable,
 * corrupted, completely blank, or severely degraded images before heavy inference.
 */

const MIN_ACCEPTABLE_DIMENSION = 32;

/**
 * Validates image quality to ensure it is usable for diagnostic screening.
 *
 * @param {import('./imageDecoder.js').DecodedImage} rgbImage - 3-channel RGB image
 * @returns {{ isAcceptable: boolean, metadata: Object }}
 * @throws {Error} If image fails basic quality criteria
 */
export function validateImageQuality(rgbImage) {
  const { width, height, data } = rgbImage;

  // 1. Minimum dimension check
  if (width < MIN_ACCEPTABLE_DIMENSION || height < MIN_ACCEPTABLE_DIMENSION) {
    throw new Error(
      `Image quality check failed: Resolution too low (${width}x${height}). Minimum required is ${MIN_ACCEPTABLE_DIMENSION}x${MIN_ACCEPTABLE_DIMENSION}px.`
    );
  }

  // 2. Blank / Zero-contrast validation (e.g. covered lens, pure black or pure white)
  let minVal = 255;
  let maxVal = 0;
  let sum = 0;
  const numElements = data.length;

  for (let i = 0; i < numElements; i++) {
    const val = data[i];
    if (val < minVal) minVal = val;
    if (val > maxVal) maxVal = val;
    sum += val;
  }

  const range = maxVal - minVal;
  // If all pixels are identical or dynamic range is zero, the image is unusable
  if (range === 0) {
    throw new Error('Image quality check failed: Unusable image (completely blank or solid color).');
  }

  // Calculate variance to detect near-zero contrast images (e.g., sensor noise on pitch black)
  const mean = sum / numElements;
  let varianceSum = 0;
  for (let i = 0; i < numElements; i++) {
    const diff = data[i] - mean;
    varianceSum += diff * diff;
  }
  const variance = varianceSum / numElements;

  if (variance < 0.5) {
    throw new Error('Image quality check failed: Insufficient contrast or detail to perform analysis.');
  }

  return {
    isAcceptable: true,
    metadata: {
      minVal,
      maxVal,
      range,
      mean: Number(mean.toFixed(2)),
      variance: Number(variance.toFixed(2)),
    },
  };
}

export default {
  validateImageQuality,
};
