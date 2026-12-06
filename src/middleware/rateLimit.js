/**
 * Minimal in-memory fixed-window rate limiter.
 *
 * The project runs a single Node process and has no Redis, so counters live in a Map that is
 * swept lazily on each request. Restarting the server resets the windows; that is acceptable
 * for the abuse this guards against, not for anything billable.
 *
 * Limits are grouped into three tiers, each configurable from .env:
 *   global    – every /api request            (RATE_LIMIT_GLOBAL_*)
 *   auth      – login, register, passwords    (RATE_LIMIT_AUTH_*)
 *   sensitive – payments, file uploads        (RATE_LIMIT_SENSITIVE_*)
 * Each route that uses a tier gets its own counter, so using up login attempts does not
 * block forgot-password.
 */

function defaultKeyFn(req) {
  return req.ip || req.connection?.remoteAddress || 'unknown';
}

function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 5,
  keyFn = defaultKeyFn,
  message = 'Too many requests. Please try again later.',
} = {}) {
  const hits = new Map();
  let lastSweep = Date.now();

  function sweep(now) {
    if (now - lastSweep < windowMs) return;
    lastSweep = now;
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }

  return function rateLimit(req, res, next) {
    const now = Date.now();
    sweep(now);

    const key = String(keyFn(req) || 'unknown');
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ message });
    }
    return next();
  };
}

function readPositiveInt(name, fallback) {
  const value = parseInt(process.env[name], 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function tierOptions(prefix, defaultWindowMin, defaultMax, message) {
  return {
    windowMs: readPositiveInt(`RATE_LIMIT_${prefix}_WINDOW_MIN`, defaultWindowMin) * 60 * 1000,
    max: readPositiveInt(`RATE_LIMIT_${prefix}_MAX`, defaultMax),
    message,
  };
}

/** Applied once to all /api routes. */
function globalLimiter() {
  return createRateLimiter(tierOptions('GLOBAL', 1, 200, 'Too many requests. Please slow down and try again shortly.'));
}

/** Login, register, password flows. Call once per route so each route has its own counter. */
function authLimiter() {
  return createRateLimiter(tierOptions('AUTH', 15, 10, 'Too many attempts. Please try again in a few minutes.'));
}

/** Payments and file uploads. Call once per route so each route has its own counter. */
function sensitiveLimiter() {
  return createRateLimiter(tierOptions('SENSITIVE', 15, 30, 'Too many requests. Please try again in a few minutes.'));
}

module.exports = { createRateLimiter, globalLimiter, authLimiter, sensitiveLimiter };
