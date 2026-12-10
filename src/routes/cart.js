const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/shop');
const { addToCart, getCart, removeFromCart, updateCartItem, clearCart, getCartSummary } = require('../controllers/cartController');
const { authenticateTokenOrGuestSession } = require('../middleware/auth');

router.post('/', authenticateTokenOrGuestSession, validate(rules.addToCart, { exact: false }), addToCart);
router.get('/', authenticateTokenOrGuestSession, getCart);
router.get('/summary', authenticateTokenOrGuestSession, getCartSummary);
// Static paths must be registered before /:id or "clear" is parsed as an integer id
router.delete('/clear', authenticateTokenOrGuestSession, clearCart);
router.put('/:id', authenticateTokenOrGuestSession, validate(rules.updateCartItem, { exact: false }), updateCartItem);
router.delete('/:id', authenticateTokenOrGuestSession, validate(rules.cartItemId), removeFromCart);

module.exports = router;
