const express = require('express');
const Joi = require('joi');
const { authController } = require('../controllers/authController');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { authRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const signupSchema = {
  body: Joi.object({
    organizationName: Joi.string().trim().min(2).max(100).required(),
    name: Joi.string().trim().min(2).max(80).required(),
    email: Joi.string().trim().email().required(),
    password: Joi.string().min(8).max(128).required(),
  }),
};

const loginSchema = {
  body: Joi.object({
    email: Joi.string().trim().email().required(),
    password: Joi.string().min(1).max(128).required(),
  }),
};

router.post('/signup', authRateLimiter, validate(signupSchema), authController.signup);
router.post('/login', authRateLimiter, validate(loginSchema), authController.login);
router.post('/logout', authenticate, authController.logout);
router.get('/profile', authenticate, authController.getProfile);

module.exports = router;
