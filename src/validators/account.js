/** Logged-in customer account: profile, password, addresses, favorites, messages, claims, estimates. */
const { body } = require('express-validator');
const {
  text,
  newPassword,
  currentPassword,
  phone,
  boolean,
  integer,
  number,
  oneOf,
  array,
  onlyKeys,
  idParam,
  usAddress,
} = require('./fields');

const updateProfile = [
  text('fullName', 'Full name', { required: false }),
  phone('telephone', { required: false }),
  boolean('newsletter', 'Newsletter'),
];

const changePassword = [newPassword('newPassword', { label: 'New password' })];

const requestAccountDeletion = [currentPassword('password')];

const noBody = [];

const address = [
  ...usAddress(),
  oneOf('addressType', 'Address type', ['billing', 'shipping'], { required: false }),
  boolean('isDefault', 'Default address'),
  boolean('is_default', 'Default address'),
];

const createAddress = address;
const updateAddress = [idParam(), ...address];
const addressId = [idParam()];

const addFavorite = [integer('productId', 'Product')];
const favoriteId = [idParam()];

const createMessage = [
  text('subject', 'Subject', { max: 255 }),
  text('message', 'Message', { max: 5000, multiline: true }),
];
const messageId = [idParam()];

const createClaim = [
  integer('orderId', 'Order', { required: false }),
  text('claimType', 'Claim type', { max: 100 }),
  text('description', 'Description', { max: 5000, multiline: true }),
];
const claimId = [idParam()];

const createEstimate = [
  array('items', 'Estimate items', { min: 1, max: 100 }),
  onlyKeys('items', ['product_id', 'product_name', 'quantity', 'unit_price']),
  integer('items.*.product_id', 'Product', { required: false }),
  text('items.*.product_name', 'Product name', { max: 255 }),
  integer('items.*.quantity', 'Quantity', { max: 1000000 }),
  number('items.*.unit_price', 'Unit price'),
  text('description', 'Description', { required: false, max: 5000, multiline: true }),
  body('validUntil').optional({ values: 'falsy' }).isISO8601().withMessage('Valid until must be a date.'),
];
const estimateId = [idParam()];

module.exports = {
  updateProfile,
  changePassword,
  requestAccountDeletion,
  noBody,
  createAddress,
  updateAddress,
  addressId,
  addFavorite,
  favoriteId,
  createMessage,
  messageId,
  createClaim,
  claimId,
  createEstimate,
  estimateId,
};
