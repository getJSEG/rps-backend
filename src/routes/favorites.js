const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const rules = require('../validators/account');
const { getFavorites, addFavorite, removeFavorite } = require('../controllers/favoriteController');
const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, getFavorites);
router.post('/', authenticateToken, validate(rules.addFavorite), addFavorite);
router.delete('/:id', authenticateToken, validate(rules.favoriteId), removeFavorite);

module.exports = router;

