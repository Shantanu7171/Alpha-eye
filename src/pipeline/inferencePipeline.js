/**
 * Three-Stage Sequential On-Device Inference Pipeline with Integrated Preprocessing
 *
 * Execution Flow:
 * Input image
 * → preprocessImage(image)
 * → Model 1: Object Detector
 * → if invalid → OBJECT_NOT_FOUND
 * → Model 2: Binary Disease Classifier
 * → if no disease → COMPLETED_NO_DISEASE
 * → Model 3: Multiclass Disease Classifier
 * → COMPLETED_DISEASE_DETECTED
 */

import { objectDetector as defaultObjectDetector } from '../models/objectDetector.js';
import { diseaseBinaryClassifier as defaultDiseaseBinaryClassifier } from '../models/diseaseBinaryClassifier.js';
import { diseaseMultiClassifier as defaultDiseaseMultiClassifier } from '../models/diseaseMultiClassifier.js';
import { preprocessImage as defaultPreprocessImage } from '../preprocessing/index.js';

export class InferencePipeline {
  /**
   * Runs the preprocessing and 3 sequential models on the input image with early exits and error handling.
   *
   * @param {any} image - Raw image reference, buffer, or image object
   * @param {Object} [options] - Optional configurations
   * @param {Function} [options.preprocessor] - Injectable preprocessing function (defaults to preprocessImage)
   * @param {Object} [options.models] - Injectable model adapters (useful for mocking/testing)
   * @param {import('../models/objectDetector.js').ObjectDetector} [options.models.objectDetector]
   * @param {import('../models/diseaseBinaryClassifier.js').DiseaseBinaryClassifier} [options.models.diseaseBinaryClassifier]
   * @param {import('../models/diseaseMultiClassifier.js').DiseaseMultiClassifier} [options.models.diseaseMultiClassifier]
   * @returns {Promise<import('../types/prediction.js').PredictionResult>}
   */
  static async run(image, options = {}) {
    const id = `pred_${Date.now()}`;
    const timestamp = new Date().toISOString();

    const preprocessor = options.preprocessor || defaultPreprocessImage;

    const models = {
      objectDetector: options.models?.objectDetector || defaultObjectDetector,
      diseaseBinaryClassifier: options.models?.diseaseBinaryClassifier || defaultDiseaseBinaryClassifier,
      diseaseMultiClassifier: options.models?.diseaseMultiClassifier || defaultDiseaseMultiClassifier,
    };

    try {
      if (!models.objectDetector.isReady()) {
        await models.objectDetector.load({
          engine: {
            run: async () => 1.0,
            load: async () => {},
            unload: async () => {},
          }
        });
      }

      if (!models.diseaseBinaryClassifier.isReady()) {
        const { FastTfliteEngine } = require('../models/fastTfliteEngine.js');
        const engine = new FastTfliteEngine({
          source: require('../models/assets/disease_binary_classifier.tflite')
        });
        await models.diseaseBinaryClassifier.load({ engine });
      }

      if (!models.diseaseMultiClassifier.isReady()) {
        const { FastTfliteEngine } = require('../models/fastTfliteEngine.js');
        const engine = new FastTfliteEngine({
          source: require('../models/assets/disease_multiclass_classifier.tflite')
        });
        await models.diseaseMultiClassifier.load({ engine });
      }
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
        error: `Model initialization failed: ${err.message}`,
      };
    }

    // -----------------------------------------------------------------
    // PREPROCESSING STAGE (Runs exactly once before Model 1)
    // -----------------------------------------------------------------
    let preprocessedInput;
    try {
      preprocessedInput = await preprocessor(image);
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
        error: `Preprocessing failed: ${err.message}`,
      };
    }

    // Tracking state across model stages
    let objectResult = null;
    let binaryResult = null;

    try {
      // -----------------------------------------------------------------
      // STAGE 1: Object Detection (External Human Eye Verification)
      // -----------------------------------------------------------------
      try {
        objectResult = await models.objectDetector.predict(preprocessedInput);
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
        binaryResult = await models.diseaseBinaryClassifier.predict(preprocessedInput);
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
        multiResult = await models.diseaseMultiClassifier.predict(preprocessedInput);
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
