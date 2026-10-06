/**
 * Pipeline Integration Test: Real Model 2 & Model 3 TFLite with InferencePipeline
 *
 * Verifies that the production InferencePipeline correctly orchestrates:
 * 1. Preprocessing pipeline (preprocessImage)
 * 2. Mocked Model 1 (ObjectDetector - eye presence validation)
 * 3. REAL Model 2 (DiseaseBinaryClassifier - disease_binary_classifier.tflite)
 * 4. REAL Model 3 (DiseaseMultiClassifier - disease_multiclass_classifier.tflite)
 *
 * Flow:
 * Raw Image
 * → preprocessImage (64x64 -> 224x224, Float32, 0-255 range)
 * → Model 1 (Object Detector)
 * → if valid → REAL Model 2 (Binary Disease Classifier)
 * → if disease detected → REAL Model 3 (Multiclass Disease Classifier)
 * → final PredictionResult
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import readline from 'node:readline';

import { InferencePipeline } from './src/pipeline/index.js';
import {
  ObjectDetector,
  DiseaseBinaryClassifier,
  DiseaseMultiClassifier,
  MODEL_STATES,
  DEFAULT_DISEASE_CLASSES,
} from './src/models/index.js';

const MODEL_2_PATH = path.resolve('src/models/assets/disease_binary_classifier.tflite');
const MODEL_3_PATH = path.resolve('src/models/assets/disease_multiclass_classifier.tflite');

/**
 * Client managing communication with the local real TFLite worker process.
 */
class RealTFLiteWorker {
  constructor() {
    this.process = null;
    this.pendingQueue = [];
  }

  async start() {
    return new Promise((resolve) => {
      try {
        this.process = spawn('python', ['tflite_runner.py'], {
          stdio: ['pipe', 'pipe', 'ignore'],
          env: {
            ...process.env,
            TF_CPP_MIN_LOG_LEVEL: '3',
            TF_ENABLE_ONEDNN_OPTS: '0',
          },
        });

        this.process.on('error', () => {
          this.process = null;
          resolve(false);
        });

        this.process.on('exit', () => {
          this.process = null;
        });

        const rl = readline.createInterface({ input: this.process.stdout });
        rl.on('line', (line) => {
          if (!line.trim()) return;
          try {
            const data = JSON.parse(line);
            const req = this.pendingQueue.shift();
            if (req) {
              if (data.status === 'error') {
                req.reject(new Error(data.error));
              } else {
                req.resolve(data);
              }
            }
          } catch (err) {
            console.error('[RealTFLiteWorker] Parse error:', err);
          }
        });

        setTimeout(() => {
          resolve(Boolean(this.process && this.process.pid));
        }, 500);
      } catch (_) {
        this.process = null;
        resolve(false);
      }
    });
  }

  send(payload) {
    return new Promise((resolve, reject) => {
      if (!this.process) {
        return reject(new Error('TFLite worker is not running'));
      }
      this.pendingQueue.push({ resolve, reject });
      this.process.stdin.write(JSON.stringify(payload) + '\n');
    });
  }

  async stop() {
    if (this.process) {
      try {
        this.process.stdin.write(JSON.stringify({ action: 'exit' }) + '\n');
        this.process.stdin.end();
      } catch (_) {}
      this.process = null;
    }
  }

  createEngine(modelPath) {
    const worker = this;
    return {
      load: async (p) => {
        return worker.send({ action: 'load', modelPath: p || modelPath });
      },
      run: async (input) => {
        const tensorData = input instanceof Float32Array ? Array.from(input) : Array.from(input.data);
        const res = await worker.send({
          action: 'predict',
          modelPath,
          input: tensorData,
        });
        return res.output;
      },
      unload: async () => {
        return worker.send({ action: 'unload', modelPath });
      },
    };
  }
}

/**
 * Creates a valid synthetic test image with pixel variation that passes preprocessing quality checks.
 */
function createSyntheticImage(width, height, valueFn) {
  const numElements = width * height * 3;
  const data = new Uint8Array(numElements);
  for (let i = 0; i < numElements; i++) {
    data[i] = valueFn(i, width, height);
  }
  return { width, height, data, channels: 3 };
}

async function runPipelineRealModelIntegrationTests() {
  console.log('🧪 Starting InferencePipeline REAL Model 2 & Model 3 TFLite Integration Tests...\n');

  // Verify real model binaries on disk
  assert(fs.existsSync(MODEL_2_PATH), `Model 2 TFLite binary missing at ${MODEL_2_PATH}`);
  assert(fs.existsSync(MODEL_3_PATH), `Model 3 TFLite binary missing at ${MODEL_3_PATH}`);

  const worker = new RealTFLiteWorker();
  const isRuntimeAvailable = await worker.start();

  if (!isRuntimeAvailable) {
    console.warn('\n⚠️  [RUNTIME LIMITATION REPORT]');
    console.warn('The Node.js test environment does not have an active on-device TFLite runtime or Python TensorFlow engine.');
    console.warn('In production React Native, on-device TFLite inference executes via native mobile modules (e.g. react-native-fast-tflite on iOS/Android).');
    console.warn('As required by project instructions, this test will NOT fake real inference with synthetic mocks.');
    console.warn('Existing unit tests remain intact.\n');
    return;
  }

  try {
    // -----------------------------------------------------------------
    // 1. Initialize Real Model 2 and Real Model 3 Adapters
    // -----------------------------------------------------------------
    console.log('--- Step 1: Initializing Real Model Adapters ---');
    const realBinaryClassifier = new DiseaseBinaryClassifier({
      modelPath: MODEL_2_PATH,
      engine: worker.createEngine(MODEL_2_PATH),
    });

    const realMultiClassifier = new DiseaseMultiClassifier({
      modelPath: MODEL_3_PATH,
      engine: worker.createEngine(MODEL_3_PATH),
    });

    await realBinaryClassifier.load();
    await realMultiClassifier.load();

    assert.strictEqual(realBinaryClassifier.isReady(), true, 'Real Model 2 must be READY');
    assert.strictEqual(realMultiClassifier.isReady(), true, 'Real Model 3 must be READY');
    console.log('  ✓ Real Model 2 & Model 3 loaded and READY\n');

    // -----------------------------------------------------------------
    // 2. Mock Model 1 as valid object detector (Model 1 binary not yet available)
    // -----------------------------------------------------------------
    console.log('--- Step 2: Preparing Mocked Model 1 (Object Detector) ---');
    let model1ExecutionCount = 0;
    const mockObjectDetector = {
      predict: async (input) => {
        model1ExecutionCount++;
        assert(input.data instanceof Float32Array, 'Model 1 must receive Float32Array tensor');
        assert.strictEqual(input.data.length, 150528, 'Model 1 tensor must have 150,528 elements');
        return { isValidObject: true, confidence: 0.96 };
      },
    };
    console.log('  ✓ Mocked Model 1 configured to validate eye presence\n');

    // -----------------------------------------------------------------
    // 3. Test Full Pipeline Flow: Disease Detected
    // Model 1 valid → Real Model 2 detects disease → Real Model 3 classifies pathology
    // -----------------------------------------------------------------
    console.log('--- Step 3: Testing Pipeline Flow: COMPLETED_DISEASE_DETECTED ---');
    const diseasedRawImage = createSyntheticImage(120, 120, (i) => (i * 127 + 53) % 256);

    const diseaseResult = await InferencePipeline.run(diseasedRawImage, {
      models: {
        objectDetector: mockObjectDetector,
        diseaseBinaryClassifier: realBinaryClassifier,
        diseaseMultiClassifier: realMultiClassifier,
      },
    });

    console.log(`  Pipeline Result Status: ${diseaseResult.status}`);
    console.log(`  Model 1 Object Confidence: ${diseaseResult.objectConfidence}`);
    console.log(`  Model 2 hasDisease: ${diseaseResult.hasDisease}, Binary Confidence: ${diseaseResult.binaryConfidence}`);
    console.log(`  Model 3 Diagnosis: ${diseaseResult.predictedClass}, Confidence: ${diseaseResult.multiConfidence}`);
    console.log('  Model 3 Probabilities:', diseaseResult.probabilities);

    // Verify PredictionResult contract
    assert(typeof diseaseResult.id === 'string' && diseaseResult.id.startsWith('pred_'), 'id must be formatted string');
    assert(typeof diseaseResult.timestamp === 'string', 'timestamp must be ISO string');
    assert.strictEqual(diseaseResult.status, 'COMPLETED_DISEASE_DETECTED', 'Status must be COMPLETED_DISEASE_DETECTED');
    assert.strictEqual(diseaseResult.error, null, 'Error must be null on completion');

    // Model 1 fields
    assert.strictEqual(diseaseResult.isValidObject, true, 'isValidObject must be true');
    assert.strictEqual(typeof diseaseResult.objectConfidence, 'number', 'objectConfidence must be a number');
    assert(diseaseResult.objectConfidence >= 0.0 && diseaseResult.objectConfidence <= 1.0, 'objectConfidence must be in [0, 1]');

    // Model 2 fields
    assert.strictEqual(diseaseResult.hasDisease, true, 'hasDisease must be true');
    assert.strictEqual(typeof diseaseResult.binaryConfidence, 'number', 'binaryConfidence must be a number');
    assert(diseaseResult.binaryConfidence >= 0.0 && diseaseResult.binaryConfidence <= 1.0, 'binaryConfidence must be in [0, 1]');

    // Model 3 fields
    const validClasses = ['Cataract', 'Conjunctivitis', 'Uveitis', 'Eyelid Tumor'];
    assert(validClasses.includes(diseaseResult.predictedClass), `predictedClass must be one of: ${validClasses.join(', ')}`);
    assert.strictEqual(typeof diseaseResult.multiConfidence, 'number', 'multiConfidence must be a number');
    assert(diseaseResult.multiConfidence >= 0.0 && diseaseResult.multiConfidence <= 1.0, 'multiConfidence must be in [0, 1]');
    assert(Number.isFinite(diseaseResult.multiConfidence), 'multiConfidence must be finite');

    // Probabilities dictionary
    assert.strictEqual(typeof diseaseResult.probabilities, 'object', 'probabilities must be object');
    for (const className of validClasses) {
      assert(className in diseaseResult.probabilities, `probabilities must contain ${className}`);
      const p = diseaseResult.probabilities[className];
      assert(Number.isFinite(p), `Probability for ${className} must be finite`);
      assert(p >= 0.0 && p <= 1.0, `Probability for ${className} must be in [0, 1]`);
    }

    // Probabilities sum to approximately 1.0
    const sumProbs = Object.values(diseaseResult.probabilities).reduce((acc, v) => acc + v, 0);
    assert(Math.abs(sumProbs - 1.0) < 0.05, `Probabilities must sum approximately to 1.0 (actual: ${sumProbs})`);

    // multiConfidence strictly equals highest probability
    const maxProb = Math.max(...Object.values(diseaseResult.probabilities));
    assert.strictEqual(diseaseResult.multiConfidence, maxProb, 'multiConfidence must equal maximum probability');
    assert.strictEqual(diseaseResult.multiConfidence, diseaseResult.probabilities[diseaseResult.predictedClass]);

    console.log('  ✓ COMPLETED_DISEASE_DETECTED contract and real output verified\n');

    // -----------------------------------------------------------------
    // 4. Test Sequential Gating: Healthy Flow
    // Model 1 valid → Real Model 2 reports no disease → Model 3 is NOT run
    // -----------------------------------------------------------------
    console.log('--- Step 4: Testing Pipeline Flow: COMPLETED_NO_DISEASE (Gating Verification) ---');
    const healthyRawImage = createSyntheticImage(100, 100, (i) => (i % 80) + 80);

    // Track whether Model 3 is touched
    let model3Touched = false;
    const trackingMultiClassifier = {
      predict: async (...args) => {
        model3Touched = true;
        return realMultiClassifier.predict(...args);
      },
    };

    const healthyResult = await InferencePipeline.run(healthyRawImage, {
      models: {
        objectDetector: mockObjectDetector,
        diseaseBinaryClassifier: realBinaryClassifier,
        diseaseMultiClassifier: trackingMultiClassifier,
      },
    });

    console.log(`  Healthy Result Status: ${healthyResult.status}`);
    console.log(`  Model 2 hasDisease: ${healthyResult.hasDisease}, Binary Confidence: ${healthyResult.binaryConfidence}`);

    assert.strictEqual(healthyResult.status, 'COMPLETED_NO_DISEASE', 'Status must be COMPLETED_NO_DISEASE');
    assert.strictEqual(healthyResult.isValidObject, true, 'isValidObject must be true');
    assert.strictEqual(healthyResult.hasDisease, false, 'hasDisease must be false');
    assert(healthyResult.binaryConfidence >= 0.0 && healthyResult.binaryConfidence <= 1.0, 'binaryConfidence must be in [0, 1]');
    assert.strictEqual(healthyResult.predictedClass, null, 'predictedClass must be null when no disease');
    assert.strictEqual(healthyResult.multiConfidence, null, 'multiConfidence must be null when no disease');
    assert.strictEqual(healthyResult.probabilities, null, 'probabilities must be null when no disease');
    assert.strictEqual(healthyResult.error, null, 'error must be null');
    assert.strictEqual(model3Touched, false, 'Model 3 must NEVER execute when Model 2 detects no disease');

    console.log('  ✓ Gating verified: Real Model 3 skipped when Real Model 2 reports healthy\n');

    // -----------------------------------------------------------------
    // 5. Cleanly Unload Both Real Models
    // -----------------------------------------------------------------
    console.log('--- Step 5: Cleanly Unloading Both Real Models ---');
    await realBinaryClassifier.unload();
    await realMultiClassifier.unload();

    assert.strictEqual(realBinaryClassifier.getState(), MODEL_STATES.UNLOADED, 'Model 2 state must be UNLOADED');
    assert.strictEqual(realBinaryClassifier.isReady(), false, 'Model 2 isReady() must be false');
    assert.strictEqual(realMultiClassifier.getState(), MODEL_STATES.UNLOADED, 'Model 3 state must be UNLOADED');
    assert.strictEqual(realMultiClassifier.isReady(), false, 'Model 3 isReady() must be false');

    console.log('  ✓ Both models cleanly unloaded and reset to UNLOADED state\n');

    console.log('🎉 INFERENCE PIPELINE REAL MODEL INTEGRATION TESTS PASSED SUCCESSFULLY!');
  } finally {
    await worker.stop();
  }
}

runPipelineRealModelIntegrationTests().catch((err) => {
  console.error('❌ Pipeline real model integration test failed:', err);
  process.exit(1);
});
