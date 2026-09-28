/**
 * Prediction Application Service
 * Exposes a clean application-level API for running eye analysis.
 */

import { InferencePipeline } from '../pipeline/inferencePipeline.js';
import { predictionRepository } from '../storage/repositories/predictionRepository.js';

export class PredictionService {
  constructor(pipeline = InferencePipeline, repository = predictionRepository) {
    this.pipeline = pipeline;
    this.repository = repository;
  }

  /**
   * Primary application-level method to analyze an eye image through the two-stage pipeline.
   *
   * @param {any} image - Image input to analyze
   * @returns {Promise<import('../types/prediction.js').PredictionResult>}
   */
  async analyzeImage(image) {
    // 1. Run inference pipeline
    const result = await this.pipeline.run(image);

    // 2. Storage persistence hook (will operate once storage is implemented)
    // await this.repository.save(result);

    return result;
  }
}

export const predictionService = new PredictionService();
export default predictionService;
