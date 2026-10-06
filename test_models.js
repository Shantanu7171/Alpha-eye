/**
 * Model Adapter Lifecycle & Engine Unit Tests
 *
 * Verifies for all three model adapters:
 * 1. Model loads successfully.
 * 2. Model reports ready (isReady === true, state === 'READY').
 * 3. Prediction works when ready (strictly conforming to output contracts).
 * 4. Prediction fails when not loaded.
 * 5. Unload works (state resets to 'UNLOADED', isReady === false).
 * 6. Model errors are propagated clearly (load errors and inference errors).
 * 7. TFLite-specific Model 2 tests:
 *    - successful model loading from local asset
 *    - correct input tensor validation (Float32Array, [1, 224, 224, 3], 0-255 range)
 *    - disease probability extraction (sigmoid float [1, 1])
 *    - healthy prediction (p < threshold)
 *    - diseased prediction (p >= threshold)
 *    - invalid input rejection (null, wrong dtype, wrong shape, out of bounds values)
 *    - inference failure
 *    - unload/reset
 */

import assert from 'node:assert';
import {
  ObjectDetector,
  DiseaseBinaryClassifier,
  DiseaseMultiClassifier,
  MODEL_STATES,
  DEFAULT_DISEASE_THRESHOLD,
  DEFAULT_DISEASE_CLASSES,
} from './src/models/index.js';

async function runModelAdapterTests() {
  console.log('🧪 Starting Model Adapter Lifecycle Unit Tests...\n');

  // Standard valid input tensor matching pipeline output: [1, 224, 224, 3], Float32Array, [0, 255]
  const validTensor = {
    data: new Float32Array(150528).fill(128.0),
    shape: [1, 224, 224, 3],
  };

  // =================================================================
  // SUITE 1: ObjectDetector (Model 1)
  // =================================================================
  console.log('--- Testing ObjectDetector (Model 1) ---');
  {
    const detector = new ObjectDetector();

    // 1. Initial State
    assert.strictEqual(detector.getState(), MODEL_STATES.UNLOADED, 'Initial state must be UNLOADED');
    assert.strictEqual(detector.isReady(), false, 'Initially isReady must be false');

    // 2. Prediction fails when not loaded
    await assert.rejects(
      () => detector.predict(validTensor),
      /Model is not loaded.*UNLOADED/i,
      'Must reject predict when UNLOADED'
    );

    // 3. Load with mock engine
    const mockEngine = {
      isLoaded: false,
      load: async () => {
        mockEngine.isLoaded = true;
      },
      run: async () => ({
        isValidObject: true,
        confidence: 0.96,
      }),
      unload: async () => {
        mockEngine.isLoaded = false;
      },
    };

    await detector.load({ engine: mockEngine });
    assert.strictEqual(detector.getState(), MODEL_STATES.READY, 'State must be READY after load');
    assert.strictEqual(detector.isReady(), true, 'isReady() must return true');
    assert.strictEqual(mockEngine.isLoaded, true, 'Mock engine load hook must have been called');

    // 4. Prediction works when ready
    const output = await detector.predict(validTensor);
    assert.strictEqual(output.isValidObject, true, 'Output must conform to ObjectDetectionOutput');
    assert.strictEqual(output.confidence, 0.96, 'Confidence must match mock engine value');

    // 5. Unload works
    await detector.unload();
    assert.strictEqual(detector.getState(), MODEL_STATES.UNLOADED, 'State must be UNLOADED after unload()');
    assert.strictEqual(detector.isReady(), false, 'isReady() must be false after unload()');
    assert.strictEqual(mockEngine.isLoaded, false, 'Mock engine unload hook must have been called');
    await assert.rejects(
      () => detector.predict(validTensor),
      /Model is not loaded/i,
      'Prediction must fail after unload'
    );

    // 6. Error propagation: Load failure
    const failingLoadEngine = {
      load: async () => {
        throw new Error('Corrupted model buffer');
      },
    };
    await assert.rejects(
      () => detector.load({ engine: failingLoadEngine }),
      /Corrupted model buffer/,
      'Load errors must propagate clearly'
    );
    assert.strictEqual(detector.getState(), MODEL_STATES.ERROR, 'State must be ERROR on load failure');

    // 7. Error propagation: Inference failure
    const failingRunEngine = {
      run: async () => {
        throw new Error('GPU execution timeout');
      },
    };
    await detector.load({ engine: failingRunEngine });
    assert.strictEqual(detector.isReady(), true);
    await assert.rejects(
      () => detector.predict(validTensor),
      /GPU execution timeout/,
      'Inference errors must propagate clearly'
    );
    assert.strictEqual(detector.getState(), MODEL_STATES.ERROR, 'State must be ERROR after inference failure');

    console.log('  ✓ Passed: ObjectDetector lifecycle and error handling verified\n');
  }

  // =================================================================
  // SUITE 2: DiseaseBinaryClassifier (Model 2 TFLite Integration)
  // =================================================================
  console.log('--- Testing DiseaseBinaryClassifier (Model 2 TFLite Integration) ---');
  {
    const classifier = new DiseaseBinaryClassifier();

    // 1. Initial State & Unloaded Check
    assert.strictEqual(classifier.getState(), MODEL_STATES.UNLOADED);
    assert.strictEqual(classifier.isReady(), false);
    await assert.rejects(
      () => classifier.predict(validTensor),
      /Model is not loaded.*UNLOADED/i,
      'Must reject predict when UNLOADED'
    );

    // 2. Successful model loading with mock TFLite engine
    let loadedModelPath = null;
    const mockTFLiteEngine = {
      isUnloaded: false,
      load: async (modelPath) => {
        loadedModelPath = modelPath;
      },
      run: async (input) => {
        // Returns TFLite output shape [1, 1] with sigmoid disease probability
        return new Float32Array([0.85]);
      },
      unload: async () => {
        mockTFLiteEngine.isUnloaded = true;
      },
    };

    await classifier.load({ engine: mockTFLiteEngine });
    assert.strictEqual(classifier.getState(), MODEL_STATES.READY, 'State must be READY after load');
    assert.strictEqual(classifier.isReady(), true, 'isReady() must be true');
    assert.match(loadedModelPath, /disease_binary_classifier\.tflite$/, 'Model path must point to local TFLite asset');

    // 3. Correct input tensor validation (Valid input succeeds)
    const validRawBuffer = new Float32Array(150528).fill(200.0);
    const validPrediction = await classifier.predict(validRawBuffer);
    assert.strictEqual(validPrediction.hasDisease, true);
    assert.strictEqual(validPrediction.diseaseProbability, 0.85);

    // 4. Disease probability extraction & Diseased prediction (p >= threshold)
    mockTFLiteEngine.run = async () => [0.92]; // 92% disease probability
    classifier.setThreshold(0.50);
    const diseasedOutput = await classifier.predict(validTensor);
    assert.strictEqual(diseasedOutput.hasDisease, true, 'hasDisease must be true when p >= threshold');
    assert.strictEqual(diseasedOutput.diseaseProbability, 0.92, 'diseaseProbability must match raw sigmoid output');
    assert.strictEqual(diseasedOutput.confidence, 0.92, 'confidence must reflect disease certainty');

    // 5. Healthy prediction (p < threshold)
    mockTFLiteEngine.run = async () => [0.15]; // 15% disease probability
    const healthyOutput = await classifier.predict(validTensor);
    assert.strictEqual(healthyOutput.hasDisease, false, 'hasDisease must be false when p < threshold');
    assert.strictEqual(healthyOutput.diseaseProbability, 0.15, 'diseaseProbability must be 0.15');
    assert.strictEqual(healthyOutput.confidence, 0.85, 'confidence must be 1.0 - 0.15 = 0.85 for healthy');

    // 6. Invalid input rejection:
    // Subcase A: Missing input
    await assert.rejects(
      () => classifier.predict(null),
      /Input tensor is missing or null/,
      'Must reject null input'
    );

    // Subcase B: Wrong dtype (Uint8Array instead of Float32Array)
    await assert.rejects(
      () => classifier.predict({ data: new Uint8Array(150528), shape: [1, 224, 224, 3] }),
      /Expected Float32Array/,
      'Must reject non-Float32Array input'
    );

    // Subcase C: Wrong shape
    await assert.rejects(
      () => classifier.predict({ data: new Float32Array(100), shape: [1, 64, 64, 3] }),
      /Invalid tensor shape.*Expected \[1, 224, 224, 3\]/,
      'Must reject incorrect tensor shape'
    );

    // Subcase D: Buffer size mismatch
    await assert.rejects(
      () => classifier.predict({ data: new Float32Array(500), shape: [1, 224, 224, 3] }),
      /Invalid tensor buffer size/,
      'Must reject buffer size mismatch'
    );

    // Subcase E: Pixel values out of [0, 255] range
    const outOfBoundsTensor = {
      data: new Float32Array(150528).fill(100.0),
      shape: [1, 224, 224, 3],
    };
    outOfBoundsTensor.data[10] = 300.0; // Exceeds 255
    await assert.rejects(
      () => classifier.predict(outOfBoundsTensor),
      /Input pixel values out of range/,
      'Must reject values > 255'
    );

    outOfBoundsTensor.data[10] = -5.0; // Negative value
    await assert.rejects(
      () => classifier.predict(outOfBoundsTensor),
      /Input pixel values out of range/,
      'Must reject negative values'
    );

    outOfBoundsTensor.data[10] = NaN; // Corrupted NaN
    await assert.rejects(
      () => classifier.predict(outOfBoundsTensor),
      /contains NaN or non-finite values/,
      'Must reject NaN values'
    );

    // 7. Inference failure handling
    let engineUnloadCalled = false;
    const failingEngine = {
      run: async () => {
        throw new Error('TFLite interpreter execution failed: out of memory');
      },
      unload: async () => {
        engineUnloadCalled = true;
      },
    };
    await classifier.load({ engine: failingEngine });
    await assert.rejects(
      () => classifier.predict(validTensor),
      /TFLite interpreter execution failed/,
      'Inference errors must propagate clearly'
    );
    assert.strictEqual(classifier.getState(), MODEL_STATES.ERROR, 'State must transition to ERROR on inference failure');

    // 8. Unload / reset
    await classifier.unload();
    assert.strictEqual(classifier.getState(), MODEL_STATES.UNLOADED, 'State must reset to UNLOADED after unload()');
    assert.strictEqual(classifier.isReady(), false, 'isReady() must be false');
    assert.strictEqual(engineUnloadCalled, true, 'Engine unload hook must be called');
    await assert.rejects(
      () => classifier.predict(validTensor),
      /Model is not loaded.*UNLOADED/i,
      'Prediction must fail when unloaded'
    );

    console.log('  ✓ Passed: DiseaseBinaryClassifier TFLite specifications and tests verified\n');
  }

  // =================================================================
  // SUITE 3: DiseaseMultiClassifier (Model 3 TFLite Integration)
  // =================================================================
  console.log('--- Testing DiseaseMultiClassifier (Model 3 TFLite Integration) ---');
  {
    const multiClassifier = new DiseaseMultiClassifier();

    // 1. Initial State & Unloaded Check
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.UNLOADED, 'Initial state must be UNLOADED');
    assert.strictEqual(multiClassifier.isReady(), false, 'Initially isReady must be false');
    await assert.rejects(
      () => multiClassifier.predict(validTensor),
      /Model is not loaded.*UNLOADED/i,
      'Must reject predict when UNLOADED'
    );

    // 2. Centralized class mapping verification
    assert.deepStrictEqual(
      DEFAULT_DISEASE_CLASSES,
      ['Cataract', 'Conjunctivitis', 'Uveitis', 'Eyelid Tumor'],
      'Centralized DEFAULT_DISEASE_CLASSES must match exact specification'
    );
    assert.deepStrictEqual(
      multiClassifier.getClassLabels(),
      ['Cataract', 'Conjunctivitis', 'Uveitis', 'Eyelid Tumor'],
      'Classifier must default to centralized disease class labels'
    );

    // 3. Successful model loading with mock TFLite engine & local asset path
    let loadedModelPath = null;
    let engineUnloadCalled = false;
    let mockOutput = new Float32Array([0.85, 0.05, 0.05, 0.05]);

    const mockTFLiteEngine = {
      load: async (modelPath) => {
        loadedModelPath = modelPath;
      },
      run: async (input) => {
        return mockOutput;
      },
      unload: async () => {
        engineUnloadCalled = true;
      },
    };

    await multiClassifier.load({ engine: mockTFLiteEngine });
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.READY, 'State must be READY after load');
    assert.strictEqual(multiClassifier.isReady(), true, 'isReady() must be true');
    assert.match(
      loadedModelPath,
      /disease_multiclass_classifier\.tflite$/,
      'Model path must point to local multiclass TFLite asset'
    );

    // 4. Input validation:
    // Subcase A: Valid raw Float32Array (150,528 elements)
    const validRawBuffer = new Float32Array(150528).fill(128.0);
    const validRawResult = await multiClassifier.predict(validRawBuffer);
    assert.strictEqual(validRawResult.predictedClass, 'Cataract');

    // Subcase B: Valid tensor descriptor object ({ data: Float32Array, shape: [1, 224, 224, 3] })
    const validDescriptorResult = await multiClassifier.predict(validTensor);
    assert.strictEqual(validDescriptorResult.predictedClass, 'Cataract');

    // Subcase C: Missing/null input
    await assert.rejects(
      () => multiClassifier.predict(null),
      /Input tensor is missing or null/,
      'Must reject null input'
    );
    await assert.rejects(
      () => multiClassifier.predict(undefined),
      /Input tensor is missing or null/,
      'Must reject undefined input'
    );

    // Subcase D: Invalid dtype (Uint8Array instead of Float32Array)
    await assert.rejects(
      () => multiClassifier.predict({ data: new Uint8Array(150528), shape: [1, 224, 224, 3] }),
      /Invalid tensor dtype.*Float32Array/,
      'Must reject non-Float32Array input'
    );

    // Subcase E: Invalid shape
    await assert.rejects(
      () => multiClassifier.predict({ data: new Float32Array(150528), shape: [1, 112, 112, 3] }),
      /Invalid tensor shape.*Expected \[1, 224, 224, 3\]/,
      'Must reject shape mismatch'
    );

    // Subcase F: Buffer size mismatch (not 150,528 elements)
    await assert.rejects(
      () => multiClassifier.predict({ data: new Float32Array(1000), shape: [1, 224, 224, 3] }),
      /Invalid tensor buffer size.*150528/,
      'Must reject incorrect buffer size'
    );

    // Subcase G: Pixel values out of [0, 255] range (> 255)
    const outOfBoundsTensorHigh = {
      data: new Float32Array(150528).fill(100.0),
      shape: [1, 224, 224, 3],
    };
    outOfBoundsTensorHigh.data[42] = 256.0;
    await assert.rejects(
      () => multiClassifier.predict(outOfBoundsTensorHigh),
      /Input pixel values out of range.*Expected range \[0, 255\]/,
      'Must reject pixel values > 255'
    );

    // Subcase H: Pixel values out of [0, 255] range (< 0)
    const outOfBoundsTensorLow = {
      data: new Float32Array(150528).fill(100.0),
      shape: [1, 224, 224, 3],
    };
    outOfBoundsTensorLow.data[42] = -0.5;
    await assert.rejects(
      () => multiClassifier.predict(outOfBoundsTensorLow),
      /Input pixel values out of range.*Expected range \[0, 255\]/,
      'Must reject negative pixel values'
    );

    // Subcase I: NaN / non-finite values
    const nanTensor = {
      data: new Float32Array(150528).fill(100.0),
      shape: [1, 224, 224, 3],
    };
    nanTensor.data[100] = NaN;
    await assert.rejects(
      () => multiClassifier.predict(nanTensor),
      /contains NaN or non-finite values/,
      'Must reject NaN values in tensor'
    );

    // 5. Correct 4-class probability extraction & mapping:
    // Test Index 0 → Cataract
    const expectedCataractProbs = new Float32Array([0.88, 0.05, 0.04, 0.03]);
    mockOutput = expectedCataractProbs;
    const cataractResult = await multiClassifier.predict(validTensor);
    assert.strictEqual(cataractResult.predictedClass, 'Cataract', 'Index 0 must map to Cataract');
    assert.strictEqual(cataractResult.confidence, expectedCataractProbs[0], 'Confidence must equal highest probability');
    assert.strictEqual(cataractResult.confidence, cataractResult.probabilities.Cataract);
    assert.deepStrictEqual(cataractResult.probabilities, {
      Cataract: expectedCataractProbs[0],
      Conjunctivitis: expectedCataractProbs[1],
      Uveitis: expectedCataractProbs[2],
      'Eyelid Tumor': expectedCataractProbs[3],
    }, 'Probabilities dictionary must match exact 4-class map');

    // Test Index 1 → Conjunctivitis
    const expectedConjProbs = new Float32Array([0.06, 0.82, 0.07, 0.05]);
    mockOutput = expectedConjProbs;
    const conjunctivitisResult = await multiClassifier.predict(validTensor);
    assert.strictEqual(conjunctivitisResult.predictedClass, 'Conjunctivitis', 'Index 1 must map to Conjunctivitis');
    assert.strictEqual(conjunctivitisResult.confidence, expectedConjProbs[1], 'Confidence must equal highest probability');
    assert.strictEqual(conjunctivitisResult.confidence, conjunctivitisResult.probabilities.Conjunctivitis);

    // Test Index 2 → Uveitis
    const expectedUveitisProbs = new Float32Array([0.02, 0.08, 0.85, 0.05]);
    mockOutput = expectedUveitisProbs;
    const uveitisResult = await multiClassifier.predict(validTensor);
    assert.strictEqual(uveitisResult.predictedClass, 'Uveitis', 'Index 2 must map to Uveitis');
    assert.strictEqual(uveitisResult.confidence, expectedUveitisProbs[2], 'Confidence must equal highest probability');
    assert.strictEqual(uveitisResult.confidence, uveitisResult.probabilities.Uveitis);

    // Test Index 3 → Eyelid Tumor
    const expectedTumorProbs = new Float32Array([0.03, 0.04, 0.03, 0.90]);
    mockOutput = expectedTumorProbs;
    const eyelidTumorResult = await multiClassifier.predict(validTensor);
    assert.strictEqual(eyelidTumorResult.predictedClass, 'Eyelid Tumor', 'Index 3 must map to Eyelid Tumor');
    assert.strictEqual(eyelidTumorResult.confidence, expectedTumorProbs[3], 'Confidence must equal highest probability');
    assert.strictEqual(eyelidTumorResult.confidence, eyelidTumorResult.probabilities['Eyelid Tumor']);

    // 6. Highest probability selection & confidence equality verification:
    // Test 2D output format [[p0, p1, p2, p3]] and subtle margins
    const expected2DProbs = new Float32Array([0.18, 0.22, 0.48, 0.12]);
    mockOutput = [expected2DProbs];
    const maxSelectionResult = await multiClassifier.predict(validTensor);
    assert.strictEqual(maxSelectionResult.predictedClass, 'Uveitis');
    assert.strictEqual(maxSelectionResult.confidence, expected2DProbs[2]);
    assert.strictEqual(
      maxSelectionResult.confidence,
      Math.max(...Object.values(maxSelectionResult.probabilities)),
      'Confidence must strictly equal the maximum probability'
    );
    assert.strictEqual(
      maxSelectionResult.confidence,
      maxSelectionResult.probabilities[maxSelectionResult.predictedClass],
      'Confidence must equal the probability of the predicted class'
    );

    // 7. Inference failure handling
    const failingEngine = {
      run: async () => {
        throw new Error('TFLite interpreter runtime execution failure');
      },
    };
    await multiClassifier.load({ engine: failingEngine });
    await assert.rejects(
      () => multiClassifier.predict(validTensor),
      /TFLite interpreter runtime execution failure/,
      'Inference errors must propagate clearly'
    );
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.ERROR, 'State must transition to ERROR on failure');
    assert.strictEqual(multiClassifier.isReady(), false, 'isReady() must be false when in ERROR');

    // 8. Load failure handling (via custom loader)
    const loaderFailingClassifier = new DiseaseMultiClassifier();
    await assert.rejects(
      () =>
        loaderFailingClassifier.load({
          loader: async () => {
            throw new Error('Local model asset binary corrupted');
          },
        }),
      /Local model asset binary corrupted/,
      'Loader errors must propagate clearly'
    );
    assert.strictEqual(loaderFailingClassifier.getState(), MODEL_STATES.ERROR);

    // 9. Unload / reset
    await multiClassifier.load({ engine: mockTFLiteEngine });
    assert.strictEqual(multiClassifier.isReady(), true);
    await multiClassifier.unload();
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.UNLOADED, 'State must reset to UNLOADED');
    assert.strictEqual(multiClassifier.isReady(), false, 'isReady() must be false after unload');
    assert.strictEqual(engineUnloadCalled, true, 'Engine unload hook must be called');
    await assert.rejects(
      () => multiClassifier.predict(validTensor),
      /Model is not loaded.*UNLOADED/i,
      'Prediction must fail when unloaded'
    );

    console.log('  ✓ Passed: DiseaseMultiClassifier TFLite specifications and tests verified\n');
  }

  console.log('🎉 ALL MODEL ADAPTER UNIT TESTS PASSED SUCCESSFULLY!');
}

runModelAdapterTests().catch((err) => {
  console.error('❌ Model test failed with error:', err);
  process.exit(1);
});
