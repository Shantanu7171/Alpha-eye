/**
 * Offline Prediction Repository Interface
 *
 * Contract for saving and retrieving prediction history on the device.
 * NOTE: Storage implementation is intentionally left empty/not implemented.
 */

export class PredictionRepository {
  /**
   * Persists a prediction record to local offline storage.
   *
   * @param {import('../../types/prediction.js').PredictionResult} prediction
   * @returns {Promise<void>}
   */
  async save(prediction) {
    // Storage implementation will be added once storage library/strategy is chosen
    throw new Error('PredictionRepository.save() is not implemented yet.');
  }

  /**
   * Retrieves all stored prediction records.
   *
   * @returns {Promise<Array<import('../../types/prediction.js').PredictionResult>>}
   */
  async getAll() {
    // Storage implementation will be added once storage library/strategy is chosen
    throw new Error('PredictionRepository.getAll() is not implemented yet.');
  }

  /**
   * Retrieves a single prediction record by ID.
   *
   * @param {string} id
   * @returns {Promise<import('../../types/prediction.js').PredictionResult|null>}
   */
  async getById(id) {
    // Storage implementation will be added once storage library/strategy is chosen
    throw new Error('PredictionRepository.getById() is not implemented yet.');
  }

  /**
   * Deletes a prediction record by ID.
   *
   * @param {string} id
   * @returns {Promise<boolean>}
   */
  async delete(id) {
    // Storage implementation will be added once storage library/strategy is chosen
    throw new Error('PredictionRepository.delete() is not implemented yet.');
  }
}

export const predictionRepository = new PredictionRepository();
export default predictionRepository;
