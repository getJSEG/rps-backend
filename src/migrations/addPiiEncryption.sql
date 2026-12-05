-- Email, phone and address are stored encrypted (see src/utils/piiCrypto.js). Encrypted text is longer,
-- and each *_index column holds a keyed hash for exact-match lookups.
-- Existing rows are encrypted once with: npm run encrypt:pii
ALTER TABLE users
  ALTER COLUMN email TYPE TEXT,
  ALTER COLUMN telephone TYPE TEXT,
  ADD COLUMN IF NOT EXISTS email_index TEXT,
  ADD COLUMN IF NOT EXISTS telephone_last4 VARCHAR(4);

ALTER TABLE addresses
  ALTER COLUMN street_address TYPE TEXT,
  ALTER COLUMN address_line2 TYPE TEXT,
  ALTER COLUMN city TYPE TEXT,
  ALTER COLUMN state TYPE TEXT,
  ALTER COLUMN postcode TYPE TEXT,
  ADD COLUMN IF NOT EXISTS street_address_index TEXT,
  ADD COLUMN IF NOT EXISTS address_line2_index TEXT,
  ADD COLUMN IF NOT EXISTS city_index TEXT,
  ADD COLUMN IF NOT EXISTS state_index TEXT,
  ADD COLUMN IF NOT EXISTS postcode_index TEXT;

-- email_index replaces the indexes on email, which are useless on encrypted text.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_index ON users (email_index);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key;
DROP INDEX IF EXISTS idx_users_email;

CREATE INDEX IF NOT EXISTS idx_addresses_street_index ON addresses (street_address_index);
CREATE INDEX IF NOT EXISTS idx_addresses_postcode_index ON addresses (postcode_index);

-- Unused since password resets moved to emailed links; it held plain-text emails.
DROP TABLE IF EXISTS password_reset_codes;

-- Labels show the customer's address, so they are only served to admins.
UPDATE orders SET shipping_label_url = '/api/fedex/shipments/' || id || '/label'
WHERE shipping_label_url LIKE '/uploads/labels/%';
