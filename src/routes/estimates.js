const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/account');
const { getEstimates, createEstimate, getEstimateById } = require('../controllers/estimateController');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, getEstimates);
router.post('/', authenticateToken, validate(rules.createEstimate), createEstimate);
router.get('/:id', authenticateToken, validate(rules.estimateId), getEstimateById);

module.exports = router;

