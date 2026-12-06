const express = require('express');
const router = express.Router();
const { register, login, getProfile, forgotPassword, resetPassword, createAdmin } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

router.post('/register', authLimiter(), register);
router.post('/create-admin', authLimiter(), createAdmin);
router.post('/', authLimiter(), login);
router.get('/profile', authenticateToken, getProfile);
router.post('/forgot-password', authLimiter(), forgotPassword);
router.post('/reset-password', authLimiter(), resetPassword);

module.exports = router;
