/**
 * Offline Prediction Repository
 *
 * Provides an in-memory repository abstraction for managing prediction history.
 * Designed to be framework-independent and easily replaceable with native SQLite,
 * AsyncStorage, MMKV, or future API clients without affecting the pipeline.
 */

export class PredictionRepository {
  /**
   * @param {Object} [options]
   * @param {Map<string, import('../../types/prediction.js').PredictionResult>} [options.initialStore]
   */
  constructor(options = {}) {
    this.store = options.initialStore || new Map();
  }

  /**
   * Persists a prediction record.
   *
   * @param {import('../../types/prediction.js').PredictionResult} prediction
   * @returns {Promise<import('../../types/prediction.js').PredictionResult>} The saved prediction record
   */
  async savePrediction(prediction) {
    if (!prediction || typeof prediction !== 'object') {
      throw new Error('PredictionRepository: Invalid prediction object provided.');
    }

    const id = prediction.id || `pred_${Date.now()}`;
    const record = { ...prediction, id };
    this.store.set(id, record);
    return record;
  }

  /**
   * Retrieves all stored prediction records.
   *
   * @returns {Promise<Array<import('../../types/prediction.js').PredictionResult>>} List of predictions
   */
  async getPredictions() {
    const list = Array.from(this.store.values());
    // Sort descending by timestamp (newest first) if timestamps exist
    list.sort((a, b) => {
      const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return timeB - timeA;
    });
    return list;
  }

  /**
   * Retrieves a single prediction record by ID.
   *
   * @param {string} id - Unique identifier
   * @returns {Promise<import('../../types/prediction.js').PredictionResult|null>}
   */
  async getPredictionById(id) {
    if (!id || typeof id !== 'string') {
      return null;
    }
    return this.store.get(id) || null;
  }

  /**
   * Deletes a prediction record by ID.
   *
   * @param {string} id - Unique identifier
   * @returns {Promise<boolean>} True if record existed and was deleted, false otherwise
   */
  async deletePrediction(id) {
    if (!id || typeof id !== 'string') {
      return false;
    }
    return this.store.delete(id);
  }

  /**
   * Clears all stored prediction records.
   *
   * @returns {Promise<void>}
   */
  async clearPredictions() {
    this.store.clear();
  }

  // Convenient aliases for backward compatibility
  async save(prediction) {
    return this.savePrediction(prediction);
  }

  async getAll() {
    return this.getPredictions();
  }

  async getById(id) {
    return this.getPredictionById(id);
  }

  async delete(id) {
    return this.deletePrediction(id);
  }

  async clear() {
    return this.clearPredictions();
  }
}

export const predictionRepository = new PredictionRepository();
export default predictionRepository;
