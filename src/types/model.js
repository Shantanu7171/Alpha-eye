/**
 * Model Contracts and JSDoc Definitions
 * Defines framework-independent interfaces and output schemas for the 3 sequential on-device models.
 */

/**
 * Lifecycle states for on-device ML model adapters.
 * @readonly
 * @enum {string}
 */
export const MODEL_STATES = Object.freeze({
  UNLOADED: 'UNLOADED',
  LOADING: 'LOADING',
  READY: 'READY',
  ERROR: 'ERROR',
});

/**
 * Model 1: Object Detection Output Contract
 * Determines whether the input image contains an external human eye.
 *
 * @typedef {Object} ObjectDetectionOutput
 * @property {boolean} isValidObject - True if the input image contains the target object (external human eye)
 * @property {number} confidence - Detection confidence score between 0.0 and 1.0
 */

/**
 * Model 2: Binary Disease Classification Output Contract
 * Runs ONLY when Model 1 validates the image.
 * Determines whether the validated external eye shows signs of disease.
 *
 * @typedef {Object} DiseaseBinaryOutput
 * @property {boolean} hasDisease - True if disease/pathology is detected
 * @property {number} confidence - Classification confidence score between 0.0 and 1.0
 * @property {number} [diseaseProbability] - Raw sigmoid probability output from the model (0.0 to 1.0)
 */

/**
 * Model 3: Multiclass Disease Classification Output Contract
 * Runs ONLY when Model 1 passes AND Model 2 detects disease.
 * Classifies the detected condition into specific disease categories.
 *
 * @typedef {Object} DiseaseMultiClassOutput
 * @property {string} predictedClass - Name of the predicted disease class
 * @property {number} confidence - Prediction confidence score between 0.0 and 1.0
 * @property {Object.<string, number>} probabilities - Class probability distribution across all disease categories
 */

/**
 * Common lifecycle interface contract for all on-device models.
 * Ensures models remain separate, modular, and independently replaceable.
 *
 * @typedef {Object} IModel
 * @property {(options?: Object) => Promise<boolean|void>} load - Initializes the model into memory
 * @property {(input: any) => Promise<any>} predict - Executes inference
 * @property {() => Promise<void>} unload - Releases model resources from memory
 * @property {() => boolean} isReady - Checks whether model is loaded and ready for inference
 * @property {() => string} getState - Returns the current lifecycle state (UNLOADED, LOADING, READY, ERROR)
 */
