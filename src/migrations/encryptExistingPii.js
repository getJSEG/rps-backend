/** One-time: encrypt the emails, phones and addresses already stored. Safe to run again. */
const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const {
  ADDRESS_COLUMNS,
  encrypt,
  isEncrypted,
  blindIndex,
  last4,
  encryptAddress,
  addressValues,
  encryptGuestCheckout,
} = require('../utils/piiCrypto');

const DELETED_EMAIL = /^deleted\+\d+@deleted\.invalid$/;

/** Emails that differ only in letter case become the same login, so they must be resolved by hand first. */
function assertNoDuplicateEmails(users) {
  const idsByIndex = new Map();
  for (const { id, email } of users) {
    const index = blindIndex('email', email);
    idsByIndex.set(index, [...(idsByIndex.get(index) || []), id]);
  }
  const duplicates = [...idsByIndex.values()].filter((ids) => ids.length > 1);
  if (duplicates.length > 0) {
    throw new Error(`Accounts with the same email (user ids): ${duplicates.map((ids) => ids.join(' + ')).join(', ')}`);
  }
}

async function encryptUsers(client) {
  const { rows } = await client.query('SELECT id, email, telephone FROM users WHERE email_index IS NULL');
  assertNoDuplicateEmails(rows);
  for (const user of rows) {
    await client.query(
      'UPDATE users SET email = $1, email_index = $2, telephone = $3, telephone_last4 = $4 WHERE id = $5',
      [
        DELETED_EMAIL.test(user.email) ? user.email : encrypt(user.email),
        blindIndex('email', user.email),
        encrypt(user.telephone),
        last4(user.telephone),
        user.id,
      ]
    );
  }
  return rows.length;
}

async function encryptAddresses(client) {
  const { rows } = await client.query('SELECT * FROM addresses');
  const pending = rows.filter((row) => !isEncrypted(row.street_address));
  const assignments = ADDRESS_COLUMNS.map((column, i) => `${column} = $${i + 2}`).join(', ');
  for (const address of pending) {
    await client.query(`UPDATE addresses SET ${assignments} WHERE id = $1`, [address.id, ...addressValues(address)]);
  }
  return pending.length;
}

async function encryptOrders(client) {
  const { rows } = await client.query(
    `SELECT id, guest_checkout, shipping_address_snapshot FROM orders
     WHERE guest_checkout IS NOT NULL OR shipping_address_snapshot IS NOT NULL`
  );
  const isPlain = (json) => json != null && !Object.values(json).some(isEncrypted);
  let count = 0;
  for (const { id, guest_checkout: guest, shipping_address_snapshot: snapshot } of rows) {
    const guestIsPlain = isPlain(guest) && isPlain(guest.shippingAddress ?? {});
    const snapshotIsPlain = isPlain(snapshot);
    if (!guestIsPlain && !snapshotIsPlain) continue;
    await client.query('UPDATE orders SET guest_checkout = $1, shipping_address_snapshot = $2 WHERE id = $3', [
      guestIsPlain ? encryptGuestCheckout(guest) : guest,
      snapshotIsPlain ? encryptAddress(snapshot) : snapshot,
      id,
    ]);
    count += 1;
  }
  return count;
}

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(fs.readFileSync(path.join(__dirname, 'addPiiEncryption.sql'), 'utf8'));
    console.log('Users encrypted:', await encryptUsers(client));
    console.log('Addresses encrypted:', await encryptAddresses(client));
    console.log('Orders encrypted:', await encryptOrders(client));
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Nothing was changed:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
