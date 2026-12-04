const ApiError = require('../utils/ApiError');

function validateRequest(schema, target = 'body') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[target]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message
      }));
      return next(new ApiError(400, details[0]?.message || 'Validation failed', 'VALIDATION_ERROR', details));
    }
    req[target] = parsed.data;
    return next();
  };
}

module.exports = { validateRequest };
