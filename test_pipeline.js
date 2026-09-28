/**
 * Pipeline Unit Tests (with Integrated Preprocessing)
 *
 * Verifies:
 * 1. Preprocessing is called before Model 1, and models receive preprocessed tensor.
 * 2. Preprocessing failure prevents all three models from running.
 * 3. Invalid object → only Model 1 runs (Models 2 and 3 do not run).
 * 4. Valid object + no disease → Models 1 and 2 run, Model 3 does not.
 * 5. Valid object + disease → all three models run.
 * 6. Model 1 failure → pipeline returns FAILED.
 * 7. Model 2 failure → pipeline returns FAILED.
 * 8. Model 3 failure → pipeline returns FAILED.
 */

import assert from 'node:assert';
import { InferencePipeline } from './src/pipeline/inferencePipeline.js';

/**
 * Creates a valid synthetic image that passes all quality checks.
 */
function createValidTestImage(width = 80, height = 80) {
  const numElements = width * height * 3;
  const data = new Uint8Array(numElements);
  for (let i = 0; i < numElements; i++) {
    data[i] = (i * 23 + 47) % 256;
  }
  return { width, height, data, channels: 3 };
}

async function runTests() {
  console.log('🧪 Starting Integrated Inference Pipeline Unit Tests...\n');
  const validImage = createValidTestImage();

  // -----------------------------------------------------------------
  // Test 1: Preprocessing is called before Model 1 and output is passed to Model 1
  // -----------------------------------------------------------------
  {
    console.log('Test 1: Preprocessing is called before Model 1 and output passed to models');
    let preprocessingCalled = false;
    let model1ReceivedInput = null;
    let executionOrder = [];

    const mockPreprocessor = async (img) => {
      preprocessingCalled = true;
      executionOrder.push('preprocessing');
      return {
        data: new Float32Array(150528),
        shape: [1, 224, 224, 3],
        dtype: 'float32',
        isPreprocessed: true,
      };
    };

    const mockModels = {
      objectDetector: {
        predict: async (input) => {
          executionOrder.push('model1');
          model1ReceivedInput = input;
          return { isValidObject: true, confidence: 0.95 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async (input) => {
          executionOrder.push('model2');
          return { hasDisease: false, confidence: 0.85 };
        },
      },
      diseaseMultiClassifier: {
        predict: async (input) => {
          executionOrder.push('model3');
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(validImage, {
      preprocessor: mockPreprocessor,
      models: mockModels,
    });

    assert.strictEqual(preprocessingCalled, true, 'Preprocessor must be called');
    assert.deepStrictEqual(
      executionOrder.slice(0, 2),
      ['preprocessing', 'model1'],
      'Preprocessing must execute before Model 1'
    );
    assert(model1ReceivedInput?.isPreprocessed, 'Model 1 must receive preprocessed input');
    assert.deepStrictEqual(
      model1ReceivedInput?.shape,
      [1, 224, 224, 3],
      'Model 1 received input must have shape [1, 224, 224, 3]'
    );
    console.log('  ✓ Passed: Preprocessing executed before Model 1, preprocessed tensor passed to models\n');
  }

  // -----------------------------------------------------------------
  // Test 2: Preprocessing failure prevents all three models from running
  // -----------------------------------------------------------------
  {
    console.log('Test 2: Preprocessing failure prevents all three models from running');
    let model1Calls = 0;
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async () => {
          model1Calls++;
          return { isValidObject: true, confidence: 0.9 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async () => {
          model2Calls++;
          return { hasDisease: true, confidence: 0.9 };
        },
      },
      diseaseMultiClassifier: {
        predict: async () => {
          model3Calls++;
          return { predictedClass: 'Cataract', confidence: 0.9, probabilities: {} };
        },
      },
    };

    // Passing invalid/unreadable input to trigger real preprocessing failure
    const invalidImage = { width: 0, height: 0, data: null };
    const result = await InferencePipeline.run(invalidImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED on preprocessing error');
    assert.match(result.error, /Preprocessing failed/, 'Error message must identify preprocessing failure');
    assert.strictEqual(model1Calls, 0, 'Model 1 must NEVER run when preprocessing fails');
    assert.strictEqual(model2Calls, 0, 'Model 2 must NEVER run when preprocessing fails');
    assert.strictEqual(model3Calls, 0, 'Model 3 must NEVER run when preprocessing fails');
    console.log('  ✓ Passed: Preprocessing failure returned FAILED and aborted all 3 models\n');
  }

  // -----------------------------------------------------------------
  // Test 3: Invalid object → only Model 1 runs
  // -----------------------------------------------------------------
  {
    console.log('Test 3: Invalid object → only Model 1 runs');
    let model1Calls = 0;
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async (input) => {
          model1Calls++;
          assert(input.data instanceof Float32Array, 'Model 1 receives Float32Array');
          return { isValidObject: false, confidence: 0.22 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async () => {
          model2Calls++;
          return { hasDisease: false, confidence: 0.0 };
        },
      },
      diseaseMultiClassifier: {
        predict: async () => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(validImage, { models: mockModels });

    assert.strictEqual(result.status, 'OBJECT_NOT_FOUND', 'Status must be OBJECT_NOT_FOUND');
    assert.strictEqual(result.isValidObject, false, 'isValidObject must be false');
    assert.strictEqual(result.objectConfidence, 0.22, 'objectConfidence must be preserved');
    assert.strictEqual(result.hasDisease, null, 'hasDisease must be null');
    assert.strictEqual(result.predictedClass, null, 'predictedClass must be null');
    assert.strictEqual(model1Calls, 1, 'Model 1 must be called exactly once');
    assert.strictEqual(model2Calls, 0, 'Model 2 must NEVER run when Model 1 rejects');
    assert.strictEqual(model3Calls, 0, 'Model 3 must NEVER run when Model 1 rejects');
    console.log('  ✓ Passed: Only Model 1 executed, status is OBJECT_NOT_FOUND\n');
  }

  // -----------------------------------------------------------------
  // Test 4: Valid object + no disease → Models 1 and 2 run, Model 3 does not
  // -----------------------------------------------------------------
  {
    console.log('Test 4: Valid object + no disease → Models 1 and 2 run, Model 3 does not');
    let model1Calls = 0;
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async (input) => {
          model1Calls++;
          return { isValidObject: true, confidence: 0.96 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async (input) => {
          model2Calls++;
          assert(input.data instanceof Float32Array, 'Model 2 receives preprocessed input');
          return { hasDisease: false, confidence: 0.88 };
        },
      },
      diseaseMultiClassifier: {
        predict: async () => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(validImage, { models: mockModels });

    assert.strictEqual(result.status, 'COMPLETED_NO_DISEASE', 'Status must be COMPLETED_NO_DISEASE');
    assert.strictEqual(result.isValidObject, true, 'isValidObject must be true');
    assert.strictEqual(result.objectConfidence, 0.96, 'objectConfidence must be preserved');
    assert.strictEqual(result.hasDisease, false, 'hasDisease must be false');
    assert.strictEqual(result.binaryConfidence, 0.88, 'binaryConfidence must be preserved');
    assert.strictEqual(result.predictedClass, null, 'predictedClass must be null');
    assert.strictEqual(model1Calls, 1, 'Model 1 must run');
    assert.strictEqual(model2Calls, 1, 'Model 2 must run');
    assert.strictEqual(model3Calls, 0, 'Model 3 must NEVER run when Model 2 reports no disease');
    console.log('  ✓ Passed: Models 1 & 2 executed, Model 3 skipped, status is COMPLETED_NO_DISEASE\n');
  }

  // -----------------------------------------------------------------
  // Test 5: Valid object + disease → all three models run
  // -----------------------------------------------------------------
  {
    console.log('Test 5: Valid object + disease → all three models run');
    let model1Calls = 0;
    let model2Calls = 0;
    let model3Calls = 0;

    const expectedProbabilities = {
      Cataract: 0.91,
      Glaucoma: 0.05,
      Diabetic_Retinopathy: 0.04,
    };

    const mockModels = {
      objectDetector: {
        predict: async (input) => {
          model1Calls++;
          return { isValidObject: true, confidence: 0.98 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async (input) => {
          model2Calls++;
          return { hasDisease: true, confidence: 0.93 };
        },
      },
      diseaseMultiClassifier: {
        predict: async (input) => {
          model3Calls++;
          assert(input.data instanceof Float32Array, 'Model 3 receives preprocessed input');
          return {
            predictedClass: 'Cataract',
            confidence: 0.91,
            probabilities: expectedProbabilities,
          };
        },
      },
    };

    const result = await InferencePipeline.run(validImage, { models: mockModels });

    assert.strictEqual(result.status, 'COMPLETED_DISEASE_DETECTED', 'Status must be COMPLETED_DISEASE_DETECTED');
    assert.strictEqual(result.isValidObject, true, 'isValidObject must be true');
    assert.strictEqual(result.objectConfidence, 0.98, 'objectConfidence must be preserved');
    assert.strictEqual(result.hasDisease, true, 'hasDisease must be true');
    assert.strictEqual(result.binaryConfidence, 0.93, 'binaryConfidence must be preserved');
    assert.strictEqual(result.predictedClass, 'Cataract', 'predictedClass must be Cataract');
    assert.strictEqual(result.multiConfidence, 0.91, 'multiConfidence must be preserved');
    assert.deepStrictEqual(result.probabilities, expectedProbabilities, 'probabilities must be preserved');
    assert.strictEqual(model1Calls, 1, 'Model 1 must run');
    assert.strictEqual(model2Calls, 1, 'Model 2 must run');
    assert.strictEqual(model3Calls, 1, 'Model 3 must run');
    console.log('  ✓ Passed: All 3 models executed with preprocessed input, diagnosis preserved\n');
  }

  // -----------------------------------------------------------------
  // Test 6: Model 1 failure → pipeline returns FAILED
  // -----------------------------------------------------------------
  {
    console.log('Test 6: Model 1 failure → pipeline returns FAILED');
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async () => {
          throw new Error('Hardware error loading detector weights');
        },
      },
      diseaseBinaryClassifier: {
        predict: async () => {
          model2Calls++;
          return { hasDisease: false, confidence: 0.0 };
        },
      },
      diseaseMultiClassifier: {
        predict: async () => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(validImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
    assert.match(result.error, /Model 1/, 'Error message must identify Model 1');
    assert.strictEqual(model2Calls, 0, 'Model 2 must not run after Model 1 failure');
    assert.strictEqual(model3Calls, 0, 'Model 3 must not run after Model 1 failure');
    console.log('  ✓ Passed: Pipeline returned status FAILED with Model 1 error details\n');
  }

  // -----------------------------------------------------------------
  // Test 7: Model 2 failure → pipeline returns FAILED
  // -----------------------------------------------------------------
  {
    console.log('Test 7: Model 2 failure → pipeline returns FAILED');
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async () => ({ isValidObject: true, confidence: 0.95 }),
      },
      diseaseBinaryClassifier: {
        predict: async () => {
          throw new Error('Inference timeout on binary classifier');
        },
      },
      diseaseMultiClassifier: {
        predict: async () => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(validImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
    assert.match(result.error, /Model 2/, 'Error message must identify Model 2');
    assert.strictEqual(result.isValidObject, true, 'Model 1 output should be preserved');
    assert.strictEqual(result.objectConfidence, 0.95, 'Model 1 confidence should be preserved');
    assert.strictEqual(model3Calls, 0, 'Model 3 must not run after Model 2 failure');
    console.log('  ✓ Passed: Pipeline returned status FAILED with Model 2 error details\n');
  }

  // -----------------------------------------------------------------
  // Test 8: Model 3 failure → pipeline returns FAILED
  // -----------------------------------------------------------------
  {
    console.log('Test 8: Model 3 failure → pipeline returns FAILED');

    const mockModels = {
      objectDetector: {
        predict: async () => ({ isValidObject: true, confidence: 0.97 }),
      },
      diseaseBinaryClassifier: {
        predict: async () => ({ hasDisease: true, confidence: 0.92 }),
      },
      diseaseMultiClassifier: {
        predict: async () => {
          throw new Error('Out of memory during multiclass classification');
        },
      },
    };

    const result = await InferencePipeline.run(validImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
    assert.match(result.error, /Model 3/, 'Error message must identify Model 3');
    assert.strictEqual(result.isValidObject, true, 'Model 1 output should be preserved');
    assert.strictEqual(result.objectConfidence, 0.97, 'Model 1 confidence should be preserved');
    assert.strictEqual(result.hasDisease, true, 'Model 2 output should be preserved');
    assert.strictEqual(result.binaryConfidence, 0.92, 'Model 2 confidence should be preserved');
    console.log('  ✓ Passed: Pipeline returned status FAILED with Model 3 error details\n');
  }

  console.log('🎉 ALL INTEGRATED PIPELINE UNIT TESTS PASSED SUCCESSFULLY!');
}

runTests().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
