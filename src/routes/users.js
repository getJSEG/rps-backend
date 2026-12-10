const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/account');
const {
  updateProfile,
  changePassword,
  getAllRegisteredUsers,
  requestAccountDeletion,
  cancelAccountDeletion,
  getDeletionStatus,
} = require('../controllers/userController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

router.get('/admin/all', authenticateToken, requireAdmin, getAllRegisteredUsers);
router.put('/profile', authenticateToken, validate(rules.updateProfile), updateProfile);
router.put('/password', authLimiter(), authenticateToken, validate(rules.changePassword), changePassword);
router.post('/delete-account', authenticateToken, validate(rules.requestAccountDeletion), requestAccountDeletion);
router.post('/cancel-deletion', authenticateToken, validate(rules.noBody), cancelAccountDeletion);
router.get('/deletion-status', authenticateToken, getDeletionStatus);

module.exports = router;
