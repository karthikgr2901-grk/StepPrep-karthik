class ApiError extends Error {
  constructor(statusCode, message, details = null, code = 'ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.code = code;
    this.isOperational = true;
  }
}

module.exports = ApiError;
