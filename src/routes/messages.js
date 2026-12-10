const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/account');
const { getMessages, createMessage, markAsRead } = require('../controllers/messageController');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, getMessages);
router.post('/', authenticateToken, validate(rules.createMessage), createMessage);
router.put('/:id/read', authenticateToken, validate(rules.messageId), markAsRead);

module.exports = router;

