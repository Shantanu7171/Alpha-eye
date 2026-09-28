/**
 * Offline Prediction Storage & Service Unit Tests
 *
 * Verifies:
 * 1. Saving a prediction (savePrediction).
 * 2. Retrieving predictions (getPredictions).
 * 3. Retrieving by ID (getPredictionById).
 * 4. Deleting a prediction (deletePrediction).
 * 5. Clearing history (clearPredictions).
 * 6. PredictionService saving a completed result.
 * 7. PredictionService NOT saving failed predictions.
 */

import assert from 'node:assert';
import { PredictionRepository } from './src/storage/repositories/predictionRepository.js';
import { PredictionService } from './src/services/predictionService.js';

async function runStorageTests() {
  console.log('🧪 Starting Prediction Storage & Service Unit Tests...\n');

  // -----------------------------------------------------------------
  // Test 1: Saving a prediction
  // -----------------------------------------------------------------
  {
    console.log('Test 1: Saving a prediction (savePrediction)');
    const repository = new PredictionRepository();

    const samplePrediction = {
      id: 'pred_001',
      timestamp: new Date().toISOString(),
      image: 'file:///sample/eye.jpg',
      isValidObject: true,
      objectConfidence: 0.98,
      hasDisease: true,
      binaryConfidence: 0.95,
      predictedClass: 'Cataract',
      multiConfidence: 0.92,
      probabilities: { Cataract: 0.92, Normal: 0.08 },
      status: 'COMPLETED_DISEASE_DETECTED',
      error: null,
    };

    const saved = await repository.savePrediction(samplePrediction);

    assert.strictEqual(saved.id, 'pred_001', 'Saved record must preserve id');
    assert.strictEqual(saved.predictedClass, 'Cataract', 'Saved record must preserve predictedClass');

    const retrieved = await repository.getPredictionById('pred_001');
    assert.deepStrictEqual(retrieved, samplePrediction, 'Stored record must match original');
    console.log('  ✓ Passed: Prediction successfully saved and verified\n');
  }

  // -----------------------------------------------------------------
  // Test 2: Retrieving predictions (getPredictions)
  // -----------------------------------------------------------------
  {
    console.log('Test 2: Retrieving predictions (getPredictions)');
    const repository = new PredictionRepository();

    const predA = {
      id: 'pred_A',
      timestamp: new Date(Date.now() - 5000).toISOString(),
      status: 'COMPLETED_NO_DISEASE',
    };
    const predB = {
      id: 'pred_B',
      timestamp: new Date().toISOString(),
      status: 'COMPLETED_DISEASE_DETECTED',
    };

    await repository.savePrediction(predA);
    await repository.savePrediction(predB);

    const all = await repository.getPredictions();

    assert.strictEqual(all.length, 2, 'Must retrieve both saved predictions');
    // Newest first order
    assert.strictEqual(all[0].id, 'pred_B', 'Newest prediction should be first');
    assert.strictEqual(all[1].id, 'pred_A', 'Older prediction should be second');
    console.log('  ✓ Passed: Retrieved all predictions in correct order\n');
  }

  // -----------------------------------------------------------------
  // Test 3: Retrieving by ID (getPredictionById)
  // -----------------------------------------------------------------
  {
    console.log('Test 3: Retrieving by ID (getPredictionById)');
    const repository = new PredictionRepository();

    await repository.savePrediction({ id: 'pred_target', status: 'COMPLETED_NO_DISEASE' });

    const found = await repository.getPredictionById('pred_target');
    assert(found !== null, 'Existing record must be found');
    assert.strictEqual(found.id, 'pred_target');

    const notFound = await repository.getPredictionById('pred_non_existent');
    assert.strictEqual(notFound, null, 'Non-existent ID must return null');

    const nullQuery = await repository.getPredictionById(null);
    assert.strictEqual(nullQuery, null, 'Null ID query must return null');
    console.log('  ✓ Passed: ID lookup returns matching record or null\n');
  }

  // -----------------------------------------------------------------
  // Test 4: Deleting a prediction (deletePrediction)
  // -----------------------------------------------------------------
  {
    console.log('Test 4: Deleting a prediction (deletePrediction)');
    const repository = new PredictionRepository();

    await repository.savePrediction({ id: 'pred_del_1', status: 'COMPLETED_NO_DISEASE' });
    await repository.savePrediction({ id: 'pred_del_2', status: 'COMPLETED_DISEASE_DETECTED' });

    const deleted = await repository.deletePrediction('pred_del_1');
    assert.strictEqual(deleted, true, 'Deleting existing record must return true');

    const verifyNull = await repository.getPredictionById('pred_del_1');
    assert.strictEqual(verifyNull, null, 'Deleted record should no longer exist');

    const remaining = await repository.getPredictions();
    assert.strictEqual(remaining.length, 1, 'Only one record should remain');
    assert.strictEqual(remaining[0].id, 'pred_del_2');

    const deleteAgain = await repository.deletePrediction('pred_del_1');
    assert.strictEqual(deleteAgain, false, 'Deleting non-existent record must return false');
    console.log('  ✓ Passed: Deleted target record cleanly\n');
  }

  // -----------------------------------------------------------------
  // Test 5: Clearing history (clearPredictions)
  // -----------------------------------------------------------------
  {
    console.log('Test 5: Clearing history (clearPredictions)');
    const repository = new PredictionRepository();

    await repository.savePrediction({ id: 'pred_c1', status: 'COMPLETED_NO_DISEASE' });
    await repository.savePrediction({ id: 'pred_c2', status: 'COMPLETED_DISEASE_DETECTED' });
    await repository.savePrediction({ id: 'pred_c3', status: 'COMPLETED_NO_DISEASE' });

    let countBefore = (await repository.getPredictions()).length;
    assert.strictEqual(countBefore, 3, 'Must have 3 items before clear');

    await repository.clearPredictions();

    let countAfter = (await repository.getPredictions()).length;
    assert.strictEqual(countAfter, 0, 'Must have 0 items after clear');
    console.log('  ✓ Passed: Clear successfully emptied all records\n');
  }

  // -----------------------------------------------------------------
  // Test 6: PredictionService saving a completed result
  // -----------------------------------------------------------------
  {
    console.log('Test 6: PredictionService saving a completed result');
    const repository = new PredictionRepository();

    const mockCompletedResult = {
      id: 'pred_service_completed',
      timestamp: new Date().toISOString(),
      isValidObject: true,
      objectConfidence: 0.99,
      hasDisease: false,
      binaryConfidence: 0.91,
      predictedClass: null,
      multiConfidence: null,
      probabilities: null,
      status: 'COMPLETED_NO_DISEASE',
      error: null,
    };

    const mockPipeline = {
      run: async () => mockCompletedResult,
    };

    const service = new PredictionService(mockPipeline, repository);
    const returnedResult = await service.analyzeImage('file:///dummy/eye.jpg');

    // Must return the prediction result
    assert.strictEqual(returnedResult.id, 'pred_service_completed');
    assert.strictEqual(returnedResult.status, 'COMPLETED_NO_DISEASE');

    // Must have persisted to repository
    const stored = await repository.getPredictionById('pred_service_completed');
    assert(stored !== null, 'Completed prediction must be saved to repository');
    assert.strictEqual(stored.status, 'COMPLETED_NO_DISEASE');
    console.log('  ✓ Passed: PredictionService properly persisted completed result\n');
  }

  // -----------------------------------------------------------------
  // Test 7: PredictionService NOT saving failed predictions
  // -----------------------------------------------------------------
  {
    console.log('Test 7: PredictionService not saving failed predictions');
    const repository = new PredictionRepository();

    const mockFailedResult = {
      id: 'pred_service_failed',
      timestamp: new Date().toISOString(),
      isValidObject: false,
      objectConfidence: 0,
      hasDisease: null,
      binaryConfidence: null,
      predictedClass: null,
      multiConfidence: null,
      probabilities: null,
      status: 'FAILED',
      error: 'Preprocessing failed: Corrupted image',
    };

    const mockPipeline = {
      run: async () => mockFailedResult,
    };

    const service = new PredictionService(mockPipeline, repository);
    const returnedResult = await service.analyzeImage('file:///dummy/corrupted.jpg');

    // Must return the prediction result
    assert.strictEqual(returnedResult.id, 'pred_service_failed');
    assert.strictEqual(returnedResult.status, 'FAILED');

    // Must NOT have persisted to repository
    const stored = await repository.getPredictionById('pred_service_failed');
    assert.strictEqual(stored, null, 'Failed prediction must NEVER be saved to repository');

    const all = await repository.getPredictions();
    assert.strictEqual(all.length, 0, 'Repository must remain empty on failed predictions');
    console.log('  ✓ Passed: Failed prediction was NOT saved to repository\n');
  }

  console.log('🎉 ALL 7 STORAGE & SERVICE UNIT TESTS PASSED SUCCESSFULLY!');
}

runStorageTests().catch((err) => {
  console.error('❌ Storage test failed with error:', err);
  process.exit(1);
});
