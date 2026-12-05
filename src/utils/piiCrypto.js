/**
 * Encryption for customer email, phone and address. Runs in Node, never in the database.
 *
 * Values are AES-256-GCM encrypted. Because the same text encrypts differently each time, exact-match
 * lookups use a blind index: a keyed hash stored in the matching `*_index` column.
 */
const crypto = require('crypto');
require('dotenv').config();

const PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const TAG_BYTES = 16;

const ADDRESS_FIELDS = ['street_address', 'address_line2', 'city', 'state', 'postcode'];

/** Only these fields are ever decrypted, so encrypted text pasted into e.g. order notes stays encrypted. */
const ENCRYPTED_FIELDS = [
  'email',
  'user_email',
  'telephone',
  'phone',
  ...['', 'shipping_', 'billing_'].flatMap((prefix) => ADDRESS_FIELDS.map((field) => prefix + field)),
];
const INDEX_FIELDS = ['email', ...ADDRESS_FIELDS].map((field) => `${field}_index`);

function readKey(name) {
  const key = Buffer.from(process.env[name] || '', 'base64');
  if (key.length !== 32) throw new Error(`${name} must be set to 32 random bytes in base64 (see .env.example)`);
  return key;
}

const ENCRYPTION_KEY = readKey('PII_ENCRYPTION_KEY');
const INDEX_KEY = readKey('PII_INDEX_KEY');

/** Empty values are kept as they are. */
function encrypt(value) {
  if (value == null || value === '') return value;
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const body = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

/** Values that were never encrypted (store pickup addresses, deleted accounts) are returned unchanged. */
function decrypt(value) {
  if (!isEncrypted(value)) return value;
  const data = Buffer.from(value.slice(PREFIX.length), 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENCRYPTION_KEY, data.subarray(0, IV_BYTES), {
    authTagLength: TAG_BYTES,
  });
  decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return decipher.update(data.subarray(IV_BYTES + TAG_BYTES), undefined, 'utf8') + decipher.final('utf8');
}

/** Ignores letter case and surrounding spaces. The field name keeps equal values in different fields apart. */
function blindIndex(field, value) {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (!normalized) return null;
  return crypto.createHmac('sha256', INDEX_KEY).update(`${field}:${normalized}`).digest('hex');
}

function last4(phone) {
  return phone == null ? null : String(phone).replace(/\D/g, '').slice(-4);
}

/** @returns {object} the address with each line encrypted, plus its `*_index` values */
function encryptAddress(address) {
  const result = { ...address };
  for (const field of ADDRESS_FIELDS) {
    result[field] = encrypt(address[field]);
    result[`${field}_index`] = blindIndex(field, address[field]);
  }
  return result;
}

/** Query values in the order of ADDRESS_COLUMNS. */
const ADDRESS_COLUMNS = [...ADDRESS_FIELDS, ...ADDRESS_FIELDS.map((field) => `${field}_index`)];
function addressValues(address) {
  const encrypted = encryptAddress(address);
  return ADDRESS_COLUMNS.map((column) => encrypted[column]);
}

function encryptGuestCheckout(guest) {
  if (!guest) return guest;
  const result = { ...guest };
  if (guest.email) {
    result.email = encrypt(guest.email);
    result.email_index = blindIndex('email', guest.email);
  }
  if (guest.phone) {
    result.phone = encrypt(guest.phone);
    result.phone_last4 = last4(guest.phone);
  }
  if (guest.shippingAddress) result.shippingAddress = encryptAddress(guest.shippingAddress);
  if (guest.billingAddress) result.billingAddress = encryptAddress(guest.billingAddress);
  return result;
}

/** Decrypts a user, address or order row and drops its blind indexes, which clients never need. */
function decryptFields(row) {
  if (!row) return row;
  const result = { ...row };
  for (const field of ENCRYPTED_FIELDS) {
    if (isEncrypted(result[field])) result[field] = decrypt(result[field]);
  }
  for (const field of INDEX_FIELDS) delete result[field];
  return result;
}

/** decryptFields plus the guest checkout details. The address snapshot is internal, so it is left out. */
function decryptOrder(order) {
  if (!order) return order;
  const result = decryptFields(order);
  delete result.shipping_address_snapshot;
  if (result.guest_checkout) {
    const guest = decryptFields(result.guest_checkout);
    if (guest.shippingAddress) guest.shippingAddress = decryptFields(guest.shippingAddress);
    if (guest.billingAddress) guest.billingAddress = decryptFields(guest.billingAddress);
    result.guest_checkout = guest;
  }
  return result;
}

module.exports = {
  ADDRESS_COLUMNS,
  encrypt,
  decrypt,
  isEncrypted,
  blindIndex,
  last4,
  encryptAddress,
  addressValues,
  encryptGuestCheckout,
  decryptFields,
  decryptOrder,
};
