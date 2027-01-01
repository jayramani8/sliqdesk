const authService = require('../services/authService');
const { sendSuccess, sendCreated } = require('../utils/apiResponse');

class AuthController {
  async signup(req, res, next) {
    try {
      const result = await authService.signup(req.body);
      return sendCreated(res, result, 'Organization and admin account created successfully');
    } catch (error) {
      return next(error);
    }
  }

  async login(req, res, next) {
    try {
      const result = await authService.login(req.body);
      return sendSuccess(res, result, 'Login successful');
    } catch (error) {
      return next(error);
    }
  }

  async logout(_req, res, next) {
    try {
      return sendSuccess(res, null, 'Logged out successfully');
    } catch (error) {
      return next(error);
    }
  }

  async getProfile(req, res, next) {
    try {
      const result = await authService.getProfile(req.user);
      return sendSuccess(res, result, 'Profile retrieved');
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = {
  authController: new AuthController(),
};
