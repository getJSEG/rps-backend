/**
 * Shared allow-list rules for request fields (express-validator chains).
 *
 * Every rule states what a field may contain: its type, format, length, or a fixed list of values.
 * Text is trimmed; passwords are never trimmed or changed. Nothing is HTML-escaped here: values are
 * stored as typed and escaped where they are displayed (React, email templates).
 *
 * `required: false` lets a field be missing or null; an empty string is then accepted for text.
 */
const { body, param } = require('express-validator');
const { isUsState } = require('../utils/usState');

const MAX_INT = 2147483647;
const SINGLE_LINE_FORBIDDEN = /[\u0000-\u001F\u007F]/;
const MULTI_LINE_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const PHONE_FORMAT = /^\+?[0-9().\-\s]+(?:\s*(?:x|ext\.?)\s*\d{1,6})?$/i;
const ZIP_FORMAT = /^\d{5}(?:-?\d{4})?$/;
const LOOKUP_EMAIL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const US_COUNTRY_NAMES = new Set(['united states', 'united states of america', 'usa', 'us', 'u.s.', 'u.s.a.']);

/** `allowEmpty` also skips '', 0 and false: for loosely typed data such as stored cart items. */
function start(field, label, required, { allowEmpty = false } = {}) {
  const chain = body(field);
  if (required) return chain.exists({ values: 'null' }).withMessage(`${label} is required.`).bail();
  return chain.optional({ values: allowEmpty ? 'falsy' : 'null' });
}

function asText(chain, label, { required, max, multiline = false }) {
  const forbidden = multiline ? MULTI_LINE_FORBIDDEN : SINGLE_LINE_FORBIDDEN;
  chain = chain
    .isString().withMessage(`${label} must be text.`).bail()
    .trim()
    .custom((value) => !forbidden.test(value)).withMessage(`${label} contains characters that are not allowed.`).bail();
  if (required) chain = chain.notEmpty().withMessage(`${label} is required.`).bail();
  return chain.isLength({ max }).withMessage(`${label} must be at most ${max} characters.`);
}

/** Free text such as a name or a street. */
function text(field, label, { required = true, max = 200, multiline = false } = {}) {
  return asText(start(field, label, required), label, { required, max, multiline });
}

/** An email address that will be stored or written to (register, checkout). */
function email(field, { label = 'Email address', required = true } = {}) {
  return asText(start(field, label, required), label, { required, max: 254 })
    .bail()
    .if((value) => value !== '')
    .isEmail({ require_tld: true, allow_ip_domain: false, allow_display_name: false })
    .withMessage('Enter a valid email address.');
}

/**
 * An email used only to look up an existing account (login, forgot password). Looser than email():
 * no top-level domain required, so an account created by an admin (e.g. admin@localhost) can still sign in.
 */
function lookupEmail(field, { label = 'Email address' } = {}) {
  // Allow-list of characters that can appear in an email address: name@domain, no spaces.
  // The domain may have no dot so admin addresses such as admin@localhost still work.
  return asText(start(field, label, true), label, { required: true, max: 254 })
    .bail()
    .matches(LOOKUP_EMAIL_RE)
    .withMessage('Enter a valid email address.');
}

/** A new password: 6–128 characters. Strength rules stay in the controllers. Never trimmed. */
function newPassword(field, { label = 'Password' } = {}) {
  return start(field, label, true)
    .isString().withMessage(`${label} must be text.`).bail()
    .isLength({ min: 6, max: 128 }).withMessage(`${label} must be 6–128 characters.`);
}

/** An existing password being checked (login, account deletion). Never trimmed. */
function currentPassword(field, { label = 'Password' } = {}) {
  return start(field, label, true)
    .isString().withMessage(`${label} must be text.`).bail()
    .isLength({ min: 1, max: 1024 }).withMessage(`${label} is required.`);
}

/** Digits with optional + ( ) . - spaces and an extension: 7–15 digits in all. */
function phone(field, { label = 'Phone number', required = true } = {}) {
  return asText(start(field, label, required), label, { required, max: 30 })
    .bail()
    .if((value) => value !== '')
    .custom((value) => {
      const digits = value.replace(/\D/g, '').length;
      return PHONE_FORMAT.test(value) && digits >= 7 && digits <= 15;
    })
    .withMessage(`Enter a valid ${label.toLowerCase()}.`);
}

/** US ZIP code: 12345 or 12345-6789. */
function zip(field, { label = 'ZIP code', required = true } = {}) {
  return asText(start(field, label, required), label, { required, max: 10 })
    .bail()
    .if((value) => value !== '')
    .matches(ZIP_FORMAT)
    .withMessage('Enter a valid 5-digit ZIP code.');
}

/** A US state, DC or Puerto Rico, as a code ("TX") or full name ("Texas"). */
function usState(field, { label = 'State', required = true } = {}) {
  return asText(start(field, label, required), label, { required, max: 30 })
    .bail()
    .if((value) => value !== '')
    .custom((value) => isUsState(value))
    .withMessage('Choose a valid US state.');
}

/** The store only ships within the United States. */
function usCountry(field, { label = 'Country' } = {}) {
  return asText(start(field, label, false), label, { required: false, max: 60 })
    .bail()
    .if((value) => value !== '')
    .custom((value) => US_COUNTRY_NAMES.has(value.toLowerCase()))
    .withMessage('Only addresses in the United States are supported.');
}

function boolean(field, label, { required = false } = {}) {
  return start(field, label, required).isBoolean().withMessage(`${label} must be true or false.`);
}

/** A whole number (also accepted as a numeric string). */
function integer(field, label, { required = true, min = 1, max = MAX_INT, allowEmpty = false } = {}) {
  return start(field, label, required, { allowEmpty })
    .isInt({ min, max })
    .withMessage(`${label} must be a whole number between ${min} and ${max}.`);
}

/** A decimal number such as an amount of money or a weight. */
function number(field, label, { required = true, min = 0, max = 10000000, allowEmpty = false } = {}) {
  return start(field, label, required, { allowEmpty })
    .isFloat({ min, max })
    .withMessage(`${label} must be a number between ${min} and ${max}.`);
}

function oneOf(field, label, values, { required = true } = {}) {
  return start(field, label, required)
    .isIn(values)
    .withMessage(`${label} must be one of: ${values.join(', ')}.`);
}

function object(field, label, { required = true } = {}) {
  return start(field, label, required)
    .custom((value) => value !== null && typeof value === 'object' && !Array.isArray(value))
    .withMessage(`${label} must be an object.`);
}

function array(field, label, { required = true, min = 0, max = 100 } = {}) {
  return start(field, label, required)
    .isArray({ min, max })
    .withMessage(`${label} must be a list of ${min}–${max} items.`);
}

/**
 * Only `keys` may appear in the object at `field` (or in each object of a list there). Needed for
 * nested objects: once a parent such as `guestCheckout` has its own rule, the route-level
 * unknown-field check treats everything inside it as known.
 */
function onlyKeys(field, keys) {
  const allowed = new Set(keys);
  return body(field)
    .optional({ values: 'null' })
    .custom((value) => {
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
        const extra = Object.keys(item).find((key) => !allowed.has(key));
        if (extra !== undefined) throw new Error(`Unexpected field: ${field}.${extra.slice(0, 100)}`);
      }
      return true;
    });
}

/** A numeric id in the URL, such as /addresses/:id. */
function idParam(name = 'id') {
  return param(name).isInt({ min: 1, max: MAX_INT }).withMessage('Invalid id in the address.');
}

/** A US address sent as top-level fields: streetAddress, addressLine2, city, state, postcode, country. */
function usAddress({ required = true } = {}) {
  return [
    text('streetAddress', 'Street address', { required }),
    text('addressLine2', 'Address line 2', { required: false }),
    text('city', 'City', { required, max: 100 }),
    usState('state', { required }),
    zip('postcode', { required }),
    usCountry('country'),
  ];
}

module.exports = {
  text,
  email,
  lookupEmail,
  newPassword,
  currentPassword,
  phone,
  zip,
  usState,
  usCountry,
  boolean,
  integer,
  number,
  oneOf,
  object,
  array,
  onlyKeys,
  idParam,
  usAddress,
};
