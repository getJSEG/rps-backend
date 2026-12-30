const express = require('express');
const { createRateLimiter } = require('../middleware/rateLimit');
const { readPreviewToken, getPreview } = require('../services/artworkPreviewService');

const router = express.Router();

// Own limit: a page of orders loads many previews at once and must not use up the general API limit.
router.use(createRateLimiter({ windowMs: 60 * 1000, max: 600 }));

/** GET /api/artwork-preview/:token.jpg. The token itself grants access, so <img> tags work without headers. */
router.get('/:token.jpg', async (req, res) => {
  const url = readPreviewToken(req.params.token);
  if (!url) return res.status(404).json({ message: 'Preview not found.' });
  try {
    const preview = await getPreview(url);
    res.set('Cache-Control', 'private, max-age=86400');
    return res.type('jpg').send(preview);
  } catch (error) {
    // Never fall back to the original file here.
    console.error('Artwork preview error:', error.message);
    return res.status(502).json({ message: 'Preview unavailable.' });
  }
});

module.exports = router;
