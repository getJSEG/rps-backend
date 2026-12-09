/**
 * Cloudflare Turnstile bot check.
 *
 * The browser widget hands the frontend a one-time token, which it sends in the request body as
 * `turnstileToken`. This middleware asks Cloudflare's Siteverify API whether that token is genuine
 * and only lets the request through when it is. A missing secret, a missing token or an
 * unreachable Cloudflare all reject the request (fail closed), so bots cannot get in by breaking
 * the check.
 *
 * TURNSTILE_SECRET_KEY comes from .env. During development it is Cloudflare's public test secret
 * (1x0000000000000000000000000000000AA), which accepts the test widget's dummy token; production
 * uses the secret from the client's own Cloudflare account. Only the env value changes between them.
 *
 * Error messages avoid the words "invalid" and "expired": the reset-password page treats those as
 * a dead reset link.
 */

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const SITEVERIFY_TIMEOUT_MS = 8000;
// Cloudflare tokens are at most 2048 characters.
const MAX_TOKEN_LENGTH = 2048;

async function siteverify(secret, token, remoteip) {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteip) body.append('remoteip', remoteip);
  const response = await fetch(SITEVERIFY_URL, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Siteverify responded with HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * @param {{ guestOnly?: boolean }} [options]
 *   guestOnly: skip the check for signed-in users (they passed Turnstile at login). Must run after
 *   optionalAuth so req.user is set.
 */
function verifyTurnstile({ guestOnly = false } = {}) {
  return async function turnstileCheck(req, res, next) {
    if (guestOnly && req.user) return next();

    const secret = String(process.env.TURNSTILE_SECRET_KEY || '').trim();
    if (!secret) {
      console.error('Turnstile: TURNSTILE_SECRET_KEY is not set; rejecting request.');
      return res.status(503).json({
        message: 'The security check is not configured on the server. Please try again later.',
        code: 'TURNSTILE_NOT_CONFIGURED',
      });
    }

    const raw = req.body?.turnstileToken;
    const token = typeof raw === 'string' ? raw.trim() : '';
    if (!token || token.length > MAX_TOKEN_LENGTH) {
      return res.status(400).json({
        message: 'Please complete the security check and try again.',
        code: 'TURNSTILE_REQUIRED',
      });
    }

    let result;
    try {
      result = await siteverify(secret, token, req.ip);
    } catch (error) {
      console.error('Turnstile: could not reach Siteverify:', error.message);
      return res.status(503).json({
        message: 'We could not run the security check. Please try again in a moment.',
        code: 'TURNSTILE_UNAVAILABLE',
      });
    }

    if (result?.success !== true) {
      console.warn('Turnstile: token rejected:', result?.['error-codes']);
      return res.status(403).json({
        message: 'The security check did not pass. Please try again.',
        code: 'TURNSTILE_FAILED',
      });
    }

    // The token is single-use and means nothing to the route handlers.
    delete req.body.turnstileToken;
    return next();
  };
}

module.exports = { verifyTurnstile };
