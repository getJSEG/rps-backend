const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/auth');
const { register, login, getProfile, forgotPassword, resetPassword, createAdmin } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { verifyTurnstile } = require('../middleware/turnstile');

router.post('/register', authLimiter(), verifyTurnstile(), validate(rules.register), register);
router.post('/create-admin', authLimiter(), validate(rules.createAdmin), createAdmin);
router.post('/', authLimiter(), verifyTurnstile(), validate(rules.login), login);
router.get('/profile', authenticateToken, getProfile);
router.post('/forgot-password', authLimiter(), verifyTurnstile(), validate(rules.forgotPassword), forgotPassword);
router.post('/reset-password', authLimiter(), verifyTurnstile(), validate(rules.resetPassword), resetPassword);

module.exports = router;
