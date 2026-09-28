/**
 * Three-Stage Sequential On-Device Inference Pipeline
 *
 * Execution Flow:
 * Image
 * → Model 1: Object Detector
 * → if isValidObject === false → stop with OBJECT_NOT_FOUND
 * → if valid → Model 2: Binary Disease Classifier
 * → if hasDisease === false → stop with COMPLETED_NO_DISEASE
 * → if diseased → Model 3: Multiclass Disease Classifier
 * → return COMPLETED_DISEASE_DETECTED
 */

import { objectDetector as defaultObjectDetector } from '../models/objectDetector.js';
import { diseaseBinaryClassifier as defaultDiseaseBinaryClassifier } from '../models/diseaseBinaryClassifier.js';
import { diseaseMultiClassifier as defaultDiseaseMultiClassifier } from '../models/diseaseMultiClassifier.js';

export class InferencePipeline {
  /**
   * Runs the 3 sequential models on the input image with early exits and error handling.
   *
   * @param {any} image - Raw image reference or input buffer
   * @param {Object} [options] - Optional configurations
   * @param {Object} [options.models] - Injectable model adapters (useful for mocking/testing)
   * @param {import('../models/objectDetector.js').ObjectDetector} [options.models.objectDetector]
   * @param {import('../models/diseaseBinaryClassifier.js').DiseaseBinaryClassifier} [options.models.diseaseBinaryClassifier]
   * @param {import('../models/diseaseMultiClassifier.js').DiseaseMultiClassifier} [options.models.diseaseMultiClassifier]
   * @returns {Promise<import('../types/prediction.js').PredictionResult>}
   */
  static async run(image, options = {}) {
    const id = `pred_${Date.now()}`;
    const timestamp = new Date().toISOString();

    const models = {
      objectDetector: options.models?.objectDetector || defaultObjectDetector,
      diseaseBinaryClassifier: options.models?.diseaseBinaryClassifier || defaultDiseaseBinaryClassifier,
      diseaseMultiClassifier: options.models?.diseaseMultiClassifier || defaultDiseaseMultiClassifier,
    };

    // Tracking state across stages
    let objectResult = null;
    let binaryResult = null;

    try {
      // -----------------------------------------------------------------
      // STAGE 1: Object Detection (External Human Eye Verification)
      // -----------------------------------------------------------------
      try {
        objectResult = await models.objectDetector.predict(image);
      } catch (err) {
        return {
          id,
          timestamp,
          image,
          isValidObject: false,
          objectConfidence: 0,
          hasDisease: null,
          binaryConfidence: null,
          predictedClass: null,
          multiConfidence: null,
          probabilities: null,
          status: 'FAILED',
          error: `Model 1 (Object Detector) failed: ${err.message}`,
        };
      }

      // Early exit if Model 1 rejects the image
      if (!objectResult?.isValidObject) {
        return {
          id,
          timestamp,
          image,
          isValidObject: false,
          objectConfidence: objectResult?.confidence ?? 0,
          hasDisease: null,
          binaryConfidence: null,
          predictedClass: null,
          multiConfidence: null,
          probabilities: null,
          status: 'OBJECT_NOT_FOUND',
          error: null,
        };
      }

      // -----------------------------------------------------------------
      // STAGE 2: Binary Disease Classification (Healthy vs. Diseased)
      // Runs ONLY when Model 1 validates the image
      // -----------------------------------------------------------------
      try {
        binaryResult = await models.diseaseBinaryClassifier.predict(image);
      } catch (err) {
        return {
          id,
          timestamp,
          image,
          isValidObject: true,
          objectConfidence: objectResult.confidence,
          hasDisease: null,
          binaryConfidence: null,
          predictedClass: null,
          multiConfidence: null,
          probabilities: null,
          status: 'FAILED',
          error: `Model 2 (Binary Disease Classifier) failed: ${err.message}`,
        };
      }

      // Early exit if Model 2 reports no disease
      if (!binaryResult?.hasDisease) {
        return {
          id,
          timestamp,
          image,
          isValidObject: true,
          objectConfidence: objectResult.confidence,
          hasDisease: false,
          binaryConfidence: binaryResult?.confidence ?? 0,
          predictedClass: null,
          multiConfidence: null,
          probabilities: null,
          status: 'COMPLETED_NO_DISEASE',
          error: null,
        };
      }

      // -----------------------------------------------------------------
      // STAGE 3: Multiclass Disease Classification (Specific Pathology)
      // Runs ONLY when Model 1 passes AND Model 2 detects disease
      // -----------------------------------------------------------------
      let multiResult = null;
      try {
        multiResult = await models.diseaseMultiClassifier.predict(image);
      } catch (err) {
        return {
          id,
          timestamp,
          image,
          isValidObject: true,
          objectConfidence: objectResult.confidence,
          hasDisease: true,
          binaryConfidence: binaryResult.confidence,
          predictedClass: null,
          multiConfidence: null,
          probabilities: null,
          status: 'FAILED',
          error: `Model 3 (Multiclass Disease Classifier) failed: ${err.message}`,
        };
      }

      return {
        id,
        timestamp,
        image,
        isValidObject: true,
        objectConfidence: objectResult.confidence,
        hasDisease: true,
        binaryConfidence: binaryResult.confidence,
        predictedClass: multiResult.predictedClass,
        multiConfidence: multiResult.confidence,
        probabilities: multiResult.probabilities ?? null,
        status: 'COMPLETED_DISEASE_DETECTED',
        error: null,
      };
    } catch (unhandledErr) {
      return {
        id,
        timestamp,
        image,
        isValidObject: objectResult?.isValidObject ?? false,
        objectConfidence: objectResult?.confidence ?? 0,
        hasDisease: binaryResult?.hasDisease ?? null,
        binaryConfidence: binaryResult?.confidence ?? null,
        predictedClass: null,
        multiConfidence: null,
        probabilities: null,
        status: 'FAILED',
        error: unhandledErr.message || 'Unknown pipeline execution failure',
      };
    }
  }
}

export default InferencePipeline;
