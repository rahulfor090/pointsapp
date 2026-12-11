const { AppError } = require('../utils/errors');
const { sendError } = require('../utils/response');
const env = require('../config/env');

function notFoundHandler(req, res) {
  return sendError(res, 404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  // MySQL duplicate entry safety net
  if (err && err.code === 'ER_DUP_ENTRY') {
    return sendError(res, 409, 'DUPLICATE_ENTRY', 'A record with the same unique key already exists');
  }

  if (env.nodeEnv !== 'test') {
    console.error('[ErrorHandler]', err);
  }

  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    env.nodeEnv === 'production' ? 'An unexpected error occurred' : err.message || 'Internal server error'
  );
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
