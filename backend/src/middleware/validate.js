const AppError = require('../utils/AppError');

const validate = (schemas = {}) => {
  return (req, _res, next) => {
    const errors = [];
    const options = {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    };

    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) {
        const { error, value } = schemas[part].validate(req[part], options);
        if (error) {
          errors.push(...error.details.map((d) => d.message.replace(/"/g, '')));
        } else {
          req[part] = value;
        }
      }
    }

    if (errors.length > 0) {
      return next(new AppError('Validation failed', 400, 'VALIDATION_ERROR', errors));
    }

    return next();
  };
};

module.exports = validate;
