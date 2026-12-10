const { checkExact, validationResult } = require('express-validator');

/**
 * Allow-list input validation for a route.
 *
 *   router.post('/', validate(rules), handler)
 *
 * Runs the express-validator `rules`, then (unless `exact: false`) rejects any body field the rules
 * do not declare. Fails with 400 { message, errors: [{ field, message }] }; `message` is the first
 * error, which the storefront shows as-is. Submitted values are never echoed back.
 *
 * Sanitizers in the rules (trim, toUpperCase...) update req.body in place, so handlers receive the
 * cleaned values.
 */
function validate(rules, { exact = true } = {}) {
  const chains = exact ? [...rules, checkExact([], { locations: ['body'], message: 'Unknown field' })] : rules;

  return async function validateRequest(req, res, next) {
    try {
      for (const chain of chains) {
        await chain.run(req);
      }
    } catch (error) {
      return next(error);
    }

    const result = validationResult(req);
    if (result.isEmpty()) return next();

    const errors = [];
    for (const error of result.array()) {
      if (error.type === 'unknown_fields') {
        for (const field of error.fields) {
          const path = String(field.path).slice(0, 100);
          errors.push({ field: path, message: `Unexpected field: ${path}` });
        }
      } else {
        errors.push({ field: error.path, message: String(error.msg) });
      }
    }
    return res.status(400).json({ message: errors[0].message, errors });
  };
}

module.exports = { validate };
