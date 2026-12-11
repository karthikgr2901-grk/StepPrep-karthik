const ApiError = require('../utils/ApiError');

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, details[0]?.message || 'Validation failed', details, 'VALIDATION_ERROR'));
    }
    req[source] = parsed.data;
    return next();
  };
}

module.exports = validate;
