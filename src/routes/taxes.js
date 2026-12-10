const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/shop');
const { optionalAuth } = require('../middleware/auth');
const { estimateTax } = require('../controllers/taxController');

router.post('/estimate', optionalAuth, validate(rules.taxEstimate), estimateTax);

module.exports = router;
