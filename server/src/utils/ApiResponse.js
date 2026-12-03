/**
 * Standardized API success response envelope (TDD Section 9 & Sign-off Section 11.2).
 */
class ApiResponse {
  /**
   * @param {unknown} data
   * @param {string} [message]
   * @param {Record<string, unknown>} [meta]
   */
  constructor(data = {}, message = "Operation successful", meta = {}) {
    this.success = true;
    this.data = data;
    this.message = message;
    this.meta = meta;
  }
}

export default ApiResponse;
