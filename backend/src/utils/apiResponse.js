const sendSuccess = (res, data = null, message = 'Success', statusCode = 200, meta = undefined) => {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
};

const sendCreated = (res, data = null, message = 'Created') => {
  return sendSuccess(res, data, message, 201);
};

module.exports = {
  sendSuccess,
  sendCreated,
};
