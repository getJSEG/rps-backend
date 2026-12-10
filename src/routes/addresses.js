const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/account');
const { getAddresses, createAddress, updateAddress, deleteAddress, setAddressDefault } = require('../controllers/addressController');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, getAddresses);
router.post('/', authenticateToken, validate(rules.createAddress), createAddress);
router.post('/:id/set-default', authenticateToken, validate(rules.addressId), setAddressDefault);
router.put('/:id', authenticateToken, validate(rules.updateAddress), updateAddress);
router.delete('/:id', authenticateToken, validate(rules.addressId), deleteAddress);

module.exports = router;

