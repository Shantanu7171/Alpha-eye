/**
 * Prediction Application Service
 *
 * Coordinates between the Three-Stage Inference Pipeline and the Prediction Repository.
 * Exposes a clean application-level API for running diagnostic workflows and accessing history.
 */

import { InferencePipeline } from '../pipeline/inferencePipeline.js';
import { predictionRepository } from '../storage/repositories/predictionRepository.js';

export class PredictionService {
  /**
   * @param {typeof InferencePipeline} [pipeline] - Pipeline orchestrator
   * @param {import('../storage/repositories/predictionRepository.js').PredictionRepository} [repository] - History repository
   */
  constructor(pipeline = InferencePipeline, repository = predictionRepository) {
    this.pipeline = pipeline;
    this.repository = repository;
  }

  /**
   * Analyzes an eye image through the inference pipeline and persists completed/successful predictions.
   *
   * @param {any} image - Raw image reference or input buffer
   * @param {Object} [options] - Optional pipeline overrides (e.g. custom models)
   * @returns {Promise<import('../types/prediction.js').PredictionResult>} The final prediction result
   */
  async analyzeImage(image, options = {}) {
    // 1. Execute inference pipeline
    const result = await this.pipeline.run(image, options);

    // 2. Save only successful/completed predictions (never save failed predictions)
    const isCompleted = Boolean(
      result &&
      result.status !== 'FAILED' &&
      typeof result.status === 'string' &&
      result.status.startsWith('COMPLETED')
    );

    if (isCompleted) {
      await this.repository.savePrediction(result);
    }

    // 3. Return the final PredictionResult to caller
    return result;
  }

  /**
   * Retrieves all saved prediction history.
   *
   * @returns {Promise<Array<import('../types/prediction.js').PredictionResult>>}
   */
  async getHistory() {
    return this.repository.getPredictions();
  }

  /**
   * Retrieves a specific prediction record by ID.
   *
   * @param {string} id - Prediction ID
   * @returns {Promise<import('../types/prediction.js').PredictionResult|null>}
   */
  async getPredictionById(id) {
    return this.repository.getPredictionById(id);
  }

  /**
   * Deletes a prediction record by ID.
   *
   * @param {string} id - Prediction ID
   * @returns {Promise<boolean>}
   */
  async deletePrediction(id) {
    return this.repository.deletePrediction(id);
  }

  /**
   * Clears all prediction history.
   *
   * @returns {Promise<void>}
   */
  async clearHistory() {
    return this.repository.clearPredictions();
  }
}

export const predictionService = new PredictionService();
export default predictionService;
