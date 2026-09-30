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
 */

import assert from 'node:assert';
import {
  ObjectDetector,
  DiseaseBinaryClassifier,
  DiseaseMultiClassifier,
  MODEL_STATES,
} from './src/models/index.js';

async function runModelAdapterTests() {
  console.log('🧪 Starting Model Adapter Lifecycle Unit Tests...\n');

  const dummyTensor = {
    data: new Float32Array(150528),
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
      () => detector.predict(dummyTensor),
      /Model is not loaded.*UNLOADED/i,
      'Must reject predict when UNLOADED'
    );

    // 3. Load with mock engine
    const mockEngine = {
      isLoaded: false,
      load: async () => {
        mockEngine.isLoaded = true;
      },
      run: async (input) => ({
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
    const output = await detector.predict(dummyTensor);
    assert.strictEqual(output.isValidObject, true, 'Output must conform to ObjectDetectionOutput');
    assert.strictEqual(output.confidence, 0.96, 'Confidence must match mock engine value');

    // 5. Unload works
    await detector.unload();
    assert.strictEqual(detector.getState(), MODEL_STATES.UNLOADED, 'State must be UNLOADED after unload()');
    assert.strictEqual(detector.isReady(), false, 'isReady() must be false after unload()');
    assert.strictEqual(mockEngine.isLoaded, false, 'Mock engine unload hook must have been called');
    await assert.rejects(
      () => detector.predict(dummyTensor),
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
      () => detector.predict(dummyTensor),
      /GPU execution timeout/,
      'Inference errors must propagate clearly'
    );
    assert.strictEqual(detector.getState(), MODEL_STATES.ERROR, 'State must be ERROR after inference failure');

    console.log('  ✓ Passed: ObjectDetector lifecycle and error handling verified\n');
  }

  // =================================================================
  // SUITE 2: DiseaseBinaryClassifier (Model 2)
  // =================================================================
  console.log('--- Testing DiseaseBinaryClassifier (Model 2) ---');
  {
    const classifier = new DiseaseBinaryClassifier();

    // 1. Initial State & Unloaded Check
    assert.strictEqual(classifier.getState(), MODEL_STATES.UNLOADED);
    assert.strictEqual(classifier.isReady(), false);
    await assert.rejects(
      () => classifier.predict(dummyTensor),
      /Model is not loaded.*UNLOADED/i,
      'Must reject predict when UNLOADED'
    );

    // 2. Load with mock engine
    const mockEngine = {
      run: async (input) => ({
        hasDisease: true,
        confidence: 0.91,
      }),
    };

    await classifier.load({ engine: mockEngine });
    assert.strictEqual(classifier.getState(), MODEL_STATES.READY);
    assert.strictEqual(classifier.isReady(), true);

    // 3. Prediction works when ready
    const output = await classifier.predict(dummyTensor);
    assert.strictEqual(output.hasDisease, true, 'Output must conform to DiseaseBinaryOutput');
    assert.strictEqual(output.confidence, 0.91);

    // 4. Unload
    await classifier.unload();
    assert.strictEqual(classifier.getState(), MODEL_STATES.UNLOADED);
    assert.strictEqual(classifier.isReady(), false);
    await assert.rejects(() => classifier.predict(dummyTensor), /Model is not loaded/i);

    // 5. Error propagation: Inference failure
    const failingEngine = {
      run: async () => {
        throw new Error('Invalid input shape for binary classifier');
      },
    };
    await classifier.load({ engine: failingEngine });
    await assert.rejects(
      () => classifier.predict(dummyTensor),
      /Invalid input shape for binary classifier/,
      'Inference error must propagate clearly'
    );
    assert.strictEqual(classifier.getState(), MODEL_STATES.ERROR);

    console.log('  ✓ Passed: DiseaseBinaryClassifier lifecycle and error handling verified\n');
  }

  // =================================================================
  // SUITE 3: DiseaseMultiClassifier (Model 3)
  // =================================================================
  console.log('--- Testing DiseaseMultiClassifier (Model 3) ---');
  {
    const multiClassifier = new DiseaseMultiClassifier();

    // 1. Initial State & Unloaded Check
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.UNLOADED);
    assert.strictEqual(multiClassifier.isReady(), false);
    await assert.rejects(
      () => multiClassifier.predict(dummyTensor),
      /Model is not loaded.*UNLOADED/i,
      'Must reject predict when UNLOADED'
    );

    // 2. Load with mock engine
    const mockEngine = {
      run: async (input) => ({
        predictedClass: 'Glaucoma',
        confidence: 0.89,
        probabilities: { Glaucoma: 0.89, Cataract: 0.08, Normal: 0.03 },
      }),
    };

    await multiClassifier.load({ engine: mockEngine });
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.READY);
    assert.strictEqual(multiClassifier.isReady(), true);

    // 3. Prediction works when ready
    const output = await multiClassifier.predict(dummyTensor);
    assert.strictEqual(output.predictedClass, 'Glaucoma');
    assert.strictEqual(output.confidence, 0.89);
    assert.deepStrictEqual(output.probabilities, { Glaucoma: 0.89, Cataract: 0.08, Normal: 0.03 });

    // 4. Unload
    await multiClassifier.unload();
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.UNLOADED);
    assert.strictEqual(multiClassifier.isReady(), false);
    await assert.rejects(() => multiClassifier.predict(dummyTensor), /Model is not loaded/i);

    // 5. Error propagation: Load failure with loader function
    await assert.rejects(
      () =>
        multiClassifier.load({
          loader: async () => {
            throw new Error('Model file not found on disk');
          },
        }),
      /Model file not found on disk/,
      'Loader errors must propagate clearly'
    );
    assert.strictEqual(multiClassifier.getState(), MODEL_STATES.ERROR);

    console.log('  ✓ Passed: DiseaseMultiClassifier lifecycle and error handling verified\n');
  }

  console.log('🎉 ALL MODEL ADAPTER UNIT TESTS PASSED SUCCESSFULLY!');
}

runModelAdapterTests().catch((err) => {
  console.error('❌ Model test failed with error:', err);
  process.exit(1);
});
