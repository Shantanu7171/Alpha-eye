/**
 * Preprocessing Pipeline Unit Tests
 *
 * Verifies all 6 requirements for the image preprocessing pipeline:
 * 1. Valid image.
 * 2. Invalid/unreadable image.
 * 3. RGB conversion (RGBA and Grayscale to RGB).
 * 4. Correct final dimensions of 224×224.
 * 5. Float32 output.
 * 6. Pixel values remain in 0–255 (no [0,1] or [-1,1] normalization).
 */

import assert from 'node:assert';
import {
  ImagePreprocessor,
  preprocessImage,
  decodeImage,
  convertToRGB,
  validateImageQuality,
  performSequentialResize,
  formatForTFLite,
} from './src/preprocessing/index.js';

/**
 * Creates a synthetic test image with varying pixel patterns.
 */
function createSyntheticImage(width, height, channels = 3, valueFn = null) {
  const numElements = width * height * channels;
  const data = new Uint8Array(numElements);

  for (let i = 0; i < numElements; i++) {
    if (valueFn) {
      data[i] = valueFn(i, width, height, channels);
    } else {
      // Default gradient pattern with non-zero contrast
      data[i] = (i * 17 + 31) % 256;
    }
  }

  return { width, height, data, channels };
}

async function runPreprocessingTests() {
  console.log('🧪 Starting Preprocessing Pipeline Unit Tests...\n');

  // -----------------------------------------------------------------
  // Test 1: Valid image processing
  // -----------------------------------------------------------------
  {
    console.log('Test 1: Valid image processing through full pipeline');
    const input = createSyntheticImage(120, 120, 3);
    const tensor = await preprocessImage(input);

    assert(tensor, 'Pipeline must return a tensor descriptor');
    assert.strictEqual(tensor.dtype, 'float32', 'dtype must be float32');
    assert.deepStrictEqual(tensor.shape, [1, 224, 224, 3], 'shape must be [1, 224, 224, 3]');
    console.log('  ✓ Passed: Valid image processed successfully through all stages\n');
  }

  // -----------------------------------------------------------------
  // Test 2: Invalid / unreadable image rejection
  // -----------------------------------------------------------------
  {
    console.log('Test 2: Invalid/unreadable image rejection');

    // Case A: null/undefined input
    assert.throws(() => decodeImage(null), /Invalid or missing image input/);

    // Case B: invalid dimensions
    assert.throws(() => decodeImage({ width: 0, height: 100, data: [] }), /Invalid dimensions/);

    // Case C: buffer length mismatch
    assert.throws(
      () => decodeImage({ width: 50, height: 50, channels: 3, data: new Uint8Array(10) }),
      /Buffer length mismatch/
    );

    // Case D: image too small
    const tinyImage = { width: 10, height: 10, channels: 3, data: new Uint8Array(300).fill(128) };
    assert.throws(() => validateImageQuality(tinyImage), /Resolution too low/);

    // Case E: completely blank image (zero contrast)
    const blankImage = { width: 64, height: 64, channels: 3, data: new Uint8Array(64 * 64 * 3).fill(0) };
    assert.throws(() => validateImageQuality(blankImage), /completely blank or solid color/);

    console.log('  ✓ Passed: All invalid/unusable image variants correctly rejected with errors\n');
  }

  // -----------------------------------------------------------------
  // Test 3: RGB conversion (from RGBA and Grayscale)
  // -----------------------------------------------------------------
  {
    console.log('Test 3: RGB conversion from RGBA and Grayscale');

    // 4-channel RGBA: [R=200, G=150, B=100, A=255]
    const rgbaData = new Uint8Array([
      200, 150, 100, 255, // Pixel 0
      50, 75, 120, 255,   // Pixel 1
    ]);
    const rgbaImage = { width: 2, height: 1, data: rgbaData, channels: 4 };
    const convertedRGB = convertToRGB(rgbaImage);

    assert.strictEqual(convertedRGB.channels, 3, 'Output must have 3 channels');
    assert.strictEqual(convertedRGB.data.length, 6, 'Data length must be 2 * 3 = 6');
    assert.strictEqual(convertedRGB.data[0], 200, 'R preserved');
    assert.strictEqual(convertedRGB.data[1], 150, 'G preserved');
    assert.strictEqual(convertedRGB.data[2], 100, 'B preserved');
    assert.strictEqual(convertedRGB.data[3], 50, 'Pixel 1 R preserved');

    // 1-channel Grayscale: [Gray=180, Gray=90]
    const grayData = new Uint8Array([180, 90]);
    const grayImage = { width: 2, height: 1, data: grayData, channels: 1 };
    const grayToRGB = convertToRGB(grayImage);

    assert.strictEqual(grayToRGB.channels, 3, 'Output must have 3 channels');
    assert.strictEqual(grayToRGB.data[0], 180, 'R is replicated gray');
    assert.strictEqual(grayToRGB.data[1], 180, 'G is replicated gray');
    assert.strictEqual(grayToRGB.data[2], 180, 'B is replicated gray');
    assert.strictEqual(grayToRGB.data[3], 90, 'Pixel 1 R replicated');

    console.log('  ✓ Passed: RGBA and Grayscale properly converted to standard 3-channel RGB\n');
  }

  // -----------------------------------------------------------------
  // Test 4: Correct final dimensions of 224x224 and intermediate 64x64
  // -----------------------------------------------------------------
  {
    console.log('Test 4: Correct dimensions (64x64 intermediate followed by 224x224 final)');

    const input = createSyntheticImage(128, 128, 3);
    const { intermediate64, final224 } = performSequentialResize(input);

    assert.strictEqual(intermediate64.width, 64, 'Intermediate width must be 64');
    assert.strictEqual(intermediate64.height, 64, 'Intermediate height must be 64');
    assert.strictEqual(intermediate64.data.length, 64 * 64 * 3, 'Intermediate length must be 64x64x3');

    assert.strictEqual(final224.width, 224, 'Final width must be 224');
    assert.strictEqual(final224.height, 224, 'Final height must be 224');
    assert.strictEqual(final224.data.length, 224 * 224 * 3, 'Final length must be 224x224x3 = 150528');

    // Test through full pipeline
    const tensor = await preprocessImage(input);
    assert.strictEqual(tensor.width, 224);
    assert.strictEqual(tensor.height, 224);
    assert.strictEqual(tensor.channels, 3);
    assert.strictEqual(tensor.length, 224 * 224 * 3);
    assert.deepStrictEqual(tensor.shape, [1, 224, 224, 3]);

    console.log('  ✓ Passed: 64x64 intermediate and 224x224 final dimensions verified\n');
  }

  // -----------------------------------------------------------------
  // Test 5: Float32 output
  // -----------------------------------------------------------------
  {
    console.log('Test 5: Float32 output format');

    const input = createSyntheticImage(80, 80, 3);
    const tensor = await preprocessImage(input);

    assert(tensor.data instanceof Float32Array, 'Tensor data must be an instance of Float32Array');
    assert.strictEqual(tensor.dtype, 'float32', 'dtype descriptor must be "float32"');
    assert.strictEqual(tensor.byteLength, 150528 * 4, 'Byte length must be 150528 * 4 = 602112 bytes');

    console.log('  ✓ Passed: Output buffer is Float32Array with 150,528 float32 elements\n');
  }

  // -----------------------------------------------------------------
  // Test 6: Pixel values remain in 0–255 (NO [0, 1] or [-1, 1] normalization)
  // -----------------------------------------------------------------
  {
    console.log('Test 6: Pixel values strictly remain in range 0–255');

    // Create an image with high pixel intensities (e.g., 180 to 255)
    const input = createSyntheticImage(90, 90, 3, (idx) => 150 + (idx % 106));
    const tensor = await preprocessImage(input);

    let hasValuesAboveOne = false;
    let minObserved = Infinity;
    let maxObserved = -Infinity;

    for (let i = 0; i < tensor.data.length; i++) {
      const val = tensor.data[i];
      if (val < minObserved) minObserved = val;
      if (val > maxObserved) maxObserved = val;
      if (val > 1.0) hasValuesAboveOne = true;

      assert(val >= 0.0 && val <= 255.0, `Value ${val} is outside [0, 255] range at index ${i}`);
    }

    assert(hasValuesAboveOne, 'Values must NOT be normalized to [0, 1] or [-1, 1]; values > 1.0 must be preserved');
    assert(maxObserved > 200, `Expected preserved high-intensity pixels (> 200), observed max: ${maxObserved}`);
    assert.deepStrictEqual(tensor.valueRange, [0, 255], 'valueRange must indicate [0, 255]');

    console.log(`  ✓ Passed: Range verified (min: ${minObserved}, max: ${maxObserved}), 0–255 preserved without normalization\n`);
  }

  console.log('🎉 ALL 6 PREPROCESSING UNIT TESTS PASSED SUCCESSFULLY!');
}

runPreprocessingTests().catch((err) => {
  console.error('❌ Preprocessing test failed with error:', err);
  process.exit(1);
});
