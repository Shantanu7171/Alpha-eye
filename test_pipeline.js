/**
 * Pipeline Unit Tests
 *
 * Verifies the 6 key behaviors of the three-stage inference pipeline using mocked model adapters:
 * 1. Invalid object → only Model 1 runs.
 * 2. Valid object + no disease → Models 1 and 2 run, Model 3 does not.
 * 3. Valid object + disease → all three models run.
 * 4. Model 1 failure → pipeline returns FAILED.
 * 5. Model 2 failure → pipeline returns FAILED.
 * 6. Model 3 failure → pipeline returns FAILED.
 */

import assert from 'node:assert';
import { InferencePipeline } from './src/pipeline/inferencePipeline.js';

async function runTests() {
  console.log('🧪 Starting Inference Pipeline Unit Tests...\n');
  const dummyImage = 'file:///dummy/eye_photo.jpg';

  // -----------------------------------------------------------------
  // Test 1: Invalid object → only Model 1 runs.
  // -----------------------------------------------------------------
  {
    console.log('Test 1: Invalid object → only Model 1 runs');
    let model1Calls = 0;
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async (img) => {
          model1Calls++;
          return { isValidObject: false, confidence: 0.25 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async (img) => {
          model2Calls++;
          return { hasDisease: false, confidence: 0.0 };
        },
      },
      diseaseMultiClassifier: {
        predict: async (img) => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(dummyImage, { models: mockModels });

    assert.strictEqual(result.status, 'OBJECT_NOT_FOUND', 'Status must be OBJECT_NOT_FOUND');
    assert.strictEqual(result.isValidObject, false, 'isValidObject must be false');
    assert.strictEqual(result.objectConfidence, 0.25, 'objectConfidence must be preserved');
    assert.strictEqual(result.hasDisease, null, 'hasDisease must be null');
    assert.strictEqual(result.predictedClass, null, 'predictedClass must be null');
    assert.strictEqual(model1Calls, 1, 'Model 1 must be called exactly once');
    assert.strictEqual(model2Calls, 0, 'Model 2 must NEVER run when Model 1 rejects');
    assert.strictEqual(model3Calls, 0, 'Model 3 must NEVER run when Model 1 rejects');
    console.log('  ✓ Passed: Only Model 1 executed, status is OBJECT_NOT_FOUND\n');
  }

  // -----------------------------------------------------------------
  // Test 2: Valid object + no disease → Models 1 and 2 run, Model 3 does not.
  // -----------------------------------------------------------------
  {
    console.log('Test 2: Valid object + no disease → Models 1 and 2 run, Model 3 does not');
    let model1Calls = 0;
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async (img) => {
          model1Calls++;
          return { isValidObject: true, confidence: 0.96 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async (img) => {
          model2Calls++;
          return { hasDisease: false, confidence: 0.88 };
        },
      },
      diseaseMultiClassifier: {
        predict: async (img) => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(dummyImage, { models: mockModels });

    assert.strictEqual(result.status, 'COMPLETED_NO_DISEASE', 'Status must be COMPLETED_NO_DISEASE');
    assert.strictEqual(result.isValidObject, true, 'isValidObject must be true');
    assert.strictEqual(result.objectConfidence, 0.96, 'objectConfidence must be preserved');
    assert.strictEqual(result.hasDisease, false, 'hasDisease must be false');
    assert.strictEqual(result.binaryConfidence, 0.88, 'binaryConfidence must be preserved');
    assert.strictEqual(result.predictedClass, null, 'predictedClass must be null');
    assert.strictEqual(model1Calls, 1, 'Model 1 must run');
    assert.strictEqual(model2Calls, 1, 'Model 2 must run');
    assert.strictEqual(model3Calls, 0, 'Model 3 must NEVER run when Model 2 detects no disease');
    console.log('  ✓ Passed: Models 1 & 2 executed, Model 3 skipped, status is COMPLETED_NO_DISEASE\n');
  }

  // -----------------------------------------------------------------
  // Test 3: Valid object + disease → all three models run.
  // -----------------------------------------------------------------
  {
    console.log('Test 3: Valid object + disease → all three models run');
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
        predict: async (img) => {
          model1Calls++;
          return { isValidObject: true, confidence: 0.98 };
        },
      },
      diseaseBinaryClassifier: {
        predict: async (img) => {
          model2Calls++;
          return { hasDisease: true, confidence: 0.93 };
        },
      },
      diseaseMultiClassifier: {
        predict: async (img) => {
          model3Calls++;
          return {
            predictedClass: 'Cataract',
            confidence: 0.91,
            probabilities: expectedProbabilities,
          };
        },
      },
    };

    const result = await InferencePipeline.run(dummyImage, { models: mockModels });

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
    console.log('  ✓ Passed: All 3 models executed, diagnosis and probabilities preserved\n');
  }

  // -----------------------------------------------------------------
  // Test 4: Model 1 failure → pipeline returns FAILED.
  // -----------------------------------------------------------------
  {
    console.log('Test 4: Model 1 failure → pipeline returns FAILED');
    let model2Calls = 0;
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async (img) => {
          throw new Error('Hardware error loading detector weights');
        },
      },
      diseaseBinaryClassifier: {
        predict: async (img) => {
          model2Calls++;
          return { hasDisease: false, confidence: 0.0 };
        },
      },
      diseaseMultiClassifier: {
        predict: async (img) => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(dummyImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
    assert.match(result.error, /Model 1/, 'Error message must identify Model 1');
    assert.strictEqual(model2Calls, 0, 'Model 2 must not run after Model 1 failure');
    assert.strictEqual(model3Calls, 0, 'Model 3 must not run after Model 1 failure');
    console.log('  ✓ Passed: Pipeline returned status FAILED with Model 1 error details\n');
  }

  // -----------------------------------------------------------------
  // Test 5: Model 2 failure → pipeline returns FAILED.
  // -----------------------------------------------------------------
  {
    console.log('Test 5: Model 2 failure → pipeline returns FAILED');
    let model3Calls = 0;

    const mockModels = {
      objectDetector: {
        predict: async (img) => ({ isValidObject: true, confidence: 0.95 }),
      },
      diseaseBinaryClassifier: {
        predict: async (img) => {
          throw new Error('Inference timeout on binary classifier');
        },
      },
      diseaseMultiClassifier: {
        predict: async (img) => {
          model3Calls++;
          return { predictedClass: 'None', confidence: 0.0, probabilities: {} };
        },
      },
    };

    const result = await InferencePipeline.run(dummyImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
    assert.match(result.error, /Model 2/, 'Error message must identify Model 2');
    assert.strictEqual(result.isValidObject, true, 'Model 1 output should be preserved');
    assert.strictEqual(result.objectConfidence, 0.95, 'Model 1 confidence should be preserved');
    assert.strictEqual(model3Calls, 0, 'Model 3 must not run after Model 2 failure');
    console.log('  ✓ Passed: Pipeline returned status FAILED with Model 2 error details\n');
  }

  // -----------------------------------------------------------------
  // Test 6: Model 3 failure → pipeline returns FAILED.
  // -----------------------------------------------------------------
  {
    console.log('Test 6: Model 3 failure → pipeline returns FAILED');

    const mockModels = {
      objectDetector: {
        predict: async (img) => ({ isValidObject: true, confidence: 0.97 }),
      },
      diseaseBinaryClassifier: {
        predict: async (img) => ({ hasDisease: true, confidence: 0.92 }),
      },
      diseaseMultiClassifier: {
        predict: async (img) => {
          throw new Error('Out of memory during multiclass classification');
        },
      },
    };

    const result = await InferencePipeline.run(dummyImage, { models: mockModels });

    assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
    assert.match(result.error, /Model 3/, 'Error message must identify Model 3');
    assert.strictEqual(result.isValidObject, true, 'Model 1 output should be preserved');
    assert.strictEqual(result.objectConfidence, 0.97, 'Model 1 confidence should be preserved');
    assert.strictEqual(result.hasDisease, true, 'Model 2 output should be preserved');
    assert.strictEqual(result.binaryConfidence, 0.92, 'Model 2 confidence should be preserved');
    console.log('  ✓ Passed: Pipeline returned status FAILED with Model 3 error details\n');
  }

  console.log('🎉 ALL 6 UNIT TESTS PASSED SUCCESSFULLY!');
}

runTests().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
