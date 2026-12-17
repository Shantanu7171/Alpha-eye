/**
 * Mobile App Integration Unit Tests
 * Verifies formatters, storage service, auth API, diagnosis API, and history API.
 */

import assert from 'node:assert';
import { formatDate, formatConfidence, getStatusBadge } from './src/utils/formatters.js';
import { colors } from './src/constants/colors.js';
import { config } from './src/constants/config.js';
import { authApi } from './src/api/authApi.js';
import { historyApi } from './src/api/historyApi.js';
import { diagnosisApi } from './src/api/diagnosisApi.js';
import { storage } from './src/services/storage.js';

async function runTests() {
  console.log('🧪 Starting Mobile App Frontend & API Unit Tests...\n');

  // =================================================================
  // 1. Formatters Tests
  // =================================================================
  console.log('--- Step 1: Testing Formatters ---');
  {
    assert.strictEqual(formatConfidence(0.924), '92.4%');
    assert.strictEqual(formatConfidence(0.0), '0.0%');
    assert.strictEqual(formatConfidence(1.0), '100.0%');
    assert.strictEqual(formatConfidence(null), 'N/A');

    const formattedDate = formatDate('2026-10-08T10:30:00.000Z');
    assert(formattedDate.includes('2026'), 'Date must contain year 2026');
    assert(formattedDate.includes('Oct'), 'Date must contain month Oct');

    const badgeDetected = getStatusBadge('COMPLETED_DISEASE_DETECTED', true);
    assert.strictEqual(badgeDetected.label, 'Condition Detected');
    assert.strictEqual(badgeDetected.textColor, colors.diseased);

    const badgeHealthy = getStatusBadge('COMPLETED_NO_DISEASE', false);
    assert.strictEqual(badgeHealthy.label, 'Healthy Eye');
    assert.strictEqual(badgeHealthy.textColor, colors.healthy);

    const badgeNoEye = getStatusBadge('OBJECT_NOT_FOUND', null);
    assert.strictEqual(badgeNoEye.label, 'No Eye Detected');

    console.log('  ✓ Formatters verified successfully\n');
  }

  // =================================================================
  // 2. Constants & Config Tests
  // =================================================================
  console.log('--- Step 2: Testing Configuration Constants ---');
  {
    assert.strictEqual(config.APP_NAME, 'EyeGuard AI');
    assert.strictEqual(config.USE_ON_DEVICE_FALLBACK, true);
    assert(Array.isArray(config.DISEASE_CLASSES));
    assert.strictEqual(config.DISEASE_CLASSES.length, 4);
    assert(config.MEDICAL_DISCLAIMER.includes('informational purposes only'));
    console.log('  ✓ Config and disclaimer verified\n');
  }

  // =================================================================
  // 3. Storage Service Tests
  // =================================================================
  console.log('--- Step 3: Testing Storage Operations ---');
  {
    await storage.setToken('test_jwt_token_12345');
    const token = await storage.getToken();
    assert.strictEqual(token, 'test_jwt_token_12345');

    const mockUser = { id: 'u1', name: 'Dr. Test', email: 'test@eye.org' };
    await storage.setUser(mockUser);
    const user = await storage.getUser();
    assert.deepStrictEqual(user, mockUser);

    const mockPred = {
      id: 'pred_unit_test_1',
      timestamp: new Date().toISOString(),
      status: 'COMPLETED_DISEASE_DETECTED',
      hasDisease: true,
      predictedClass: 'Cataract',
      confidence: 0.95,
      probabilities: { Cataract: 0.95, Conjunctivitis: 0.02, Uveitis: 0.02, 'Eyelid Tumor': 0.01 },
    };
    await storage.savePrediction(mockPred);
    const saved = await storage.getSavedPredictions();
    assert(saved.some((p) => p.id === 'pred_unit_test_1'));

    await storage.deleteSavedPrediction('pred_unit_test_1');
    const afterDelete = await storage.getSavedPredictions();
    assert(!afterDelete.some((p) => p.id === 'pred_unit_test_1'));

    await storage.removeToken();
    assert.strictEqual(await storage.getToken(), null);

    console.log('  ✓ Storage operations verified\n');
  }

  // =================================================================
  // 4. Auth API Tests (Local / On-Device Mode Fallback)
  // =================================================================
  console.log('--- Step 4: Testing Auth API ---');
  {
    const registerRes = await authApi.register({
      name: 'Dr. John Doe',
      email: 'john@eyeclinic.org',
      password: 'password123',
    });
    assert(registerRes.token);
    assert.strictEqual(registerRes.user.email, 'john@eyeclinic.org');

    const loginRes = await authApi.login('john@eyeclinic.org', 'password123');
    assert(loginRes.token);
    assert.strictEqual(loginRes.user.email, 'john@eyeclinic.org');

    await authApi.logout();
    assert.strictEqual(await storage.getToken(), null);
    console.log('  ✓ Auth API lifecycle verified\n');
  }

  // =================================================================
  // 5. History API Tests
  // =================================================================
  console.log('--- Step 5: Testing History API ---');
  {
    const recordA = {
      id: 'hist_test_rec_1',
      timestamp: new Date().toISOString(),
      status: 'COMPLETED_NO_DISEASE',
      hasDisease: false,
      confidence: 0.89,
    };
    await storage.savePrediction(recordA);

    const history = await historyApi.getHistory();
    assert(Array.isArray(history));
    assert(history.some((h) => h.id === 'hist_test_rec_1'));

    const item = await historyApi.getPredictionById('hist_test_rec_1');
    assert.strictEqual(item.id, 'hist_test_rec_1');

    await historyApi.deletePrediction('hist_test_rec_1');
    const afterDel = await historyApi.getPredictionById('hist_test_rec_1');
    assert.strictEqual(afterDel, null);

    console.log('  ✓ History API verified\n');
  }

  // =================================================================
  // 6. Diagnosis API Input Validation
  // =================================================================
  console.log('--- Step 6: Testing Diagnosis API Validation ---');
  {
    await assert.rejects(
      () => diagnosisApi.predictEyeDisease(null),
      /Please select a valid eye image/i
    );
    await assert.rejects(
      () => diagnosisApi.predictEyeDisease({}),
      /Please select a valid eye image/i
    );
    console.log('  ✓ Diagnosis input guards verified\n');
  }

  console.log('🎉 ALL MOBILE APP UNIT & INTEGRATION TESTS PASSED SUCCESSFULLY!\n');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
