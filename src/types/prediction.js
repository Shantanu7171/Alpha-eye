/**
 * Prediction Contracts and JSDoc Definitions
 * Defines schema for outputs generated across the 3-model inference pipeline and storage.
 */

/**
 * @typedef {'COMPLETED_DISEASE_DETECTED' | 'COMPLETED_NO_DISEASE' | 'OBJECT_NOT_FOUND' | 'FAILED'} PredictionStatus
 */

/**
 * Result schema produced by the 3-stage inference pipeline.
 *
 * @typedef {Object} PredictionResult
 * @property {string} id - Unique identifier for the prediction record
 * @property {string} timestamp - ISO timestamp of when analysis was executed
 * @property {any} image - Original image reference or path passed for analysis
 *
 * // Stage 1: Object Detection (External Eye)
 * @property {boolean} isValidObject - True if Model 1 detected an external human eye
 * @property {number} objectConfidence - Confidence score from Model 1
 *
 * // Stage 2: Binary Disease Classification (Present only if Model 1 passed)
 * @property {boolean|null} hasDisease - True if Model 2 detected pathology
 * @property {number|null} binaryConfidence - Confidence score from Model 2
 *
 * // Stage 3: Multiclass Disease Classification (Present only if Model 1 passed AND Model 2 detected disease)
 * @property {string|null} predictedClass - Specific disease class predicted by Model 3
 * @property {number|null} multiConfidence - Confidence score from Model 3
 * @property {Object.<string, number>|null} probabilities - Class probabilities from Model 3
 *
 * // Overall Pipeline Status
 * @property {PredictionStatus} status - Overall pipeline outcome
 * @property {string|null} [error] - Error message if execution encountered a failure
 */

/**
 * Interface contract for prediction persistence repositories.
 *
 * @typedef {Object} IPredictionRepository
 * @property {(prediction: PredictionResult) => Promise<PredictionResult>} savePrediction - Saves a prediction record
 * @property {() => Promise<Array<PredictionResult>>} getPredictions - Retrieves all prediction records
 * @property {(id: string) => Promise<PredictionResult|null>} getPredictionById - Retrieves a prediction record by ID
 * @property {(id: string) => Promise<boolean>} deletePrediction - Deletes a prediction record by ID
 * @property {() => Promise<void>} clearPredictions - Clears all prediction records
 */
