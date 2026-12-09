const express = require('express');
const router = express.Router();
const { register, login, getProfile, forgotPassword, resetPassword, createAdmin } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { verifyTurnstile } = require('../middleware/turnstile');

router.post('/register', authLimiter(), verifyTurnstile(), register);
router.post('/create-admin', authLimiter(), createAdmin);
router.post('/', authLimiter(), verifyTurnstile(), login);
router.get('/profile', authenticateToken, getProfile);
router.post('/forgot-password', authLimiter(), verifyTurnstile(), forgotPassword);
router.post('/reset-password', authLimiter(), verifyTurnstile(), resetPassword);

module.exports = router;
