const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/account');
const { getClaims, createClaim, getClaimById } = require('../controllers/claimController');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, getClaims);
router.post('/', authenticateToken, validate(rules.createClaim), createClaim);
router.get('/:id', authenticateToken, validate(rules.claimId), getClaimById);

module.exports = router;

