/** Cart, coupons, checkout, guest order links, shipping and tax quotes. */
const { body, query } = require('express-validator');
const {
  text,
  email,
  phone,
  zip,
  usState,
  usCountry,
  integer,
  number,
  object,
  array,
  onlyKeys,
  idParam,
} = require('./fields');

const ADDRESS_KEYS = ['streetAddress', 'street_address', 'addressLine2', 'address_line2', 'city', 'state', 'postcode', 'zip', 'postalCode', 'country'];

const SHIPPING_MODES = ['store_pickup', 'store-pickup', 'blind_drop_ship'];

function couponCode(field) {
  return text(field, 'Coupon code', { required: false, max: 60 })
    .bail()
    .if((value) => value !== '')
    .matches(/^[A-Za-z0-9_\- ]+$/)
    .withMessage('Coupon code may only contain letters, numbers, hyphens and underscores.');
}

/** The id and number fields of a cart item. The server rebuilds the stored item and its prices from
 *  the product itself (pricingService.calculateCartItemFromInput), so other fields are not rejected. */
const cartItemFields = [
  integer('productId', 'Product', { required: false }),
  integer('product_id', 'Product', { required: false }),
  integer('quantity', 'Quantity', { required: false, max: 1000000, allowEmpty: true }),
  text('jobName', 'Job name', { required: false, max: 500 }),
  text('job_name', 'Job name', { required: false, max: 500 }),
  array('jobs', 'Jobs', { required: false, max: 500 }),
  text('jobs.*.jobName', 'Job name', { required: false, max: 500 }),
  text('jobs.*.job_name', 'Job name', { required: false, max: 500 }),
  integer('jobs.*.quantity', 'Quantity', { required: false, max: 1000000, allowEmpty: true }),
  integer('jobs.*.designId', 'Design', { required: false, allowEmpty: true }),
  integer('jobs.*.design_id', 'Design', { required: false, allowEmpty: true }),
  text('shippingMode', 'Shipping mode', { required: false, max: 40 }),
  text('shipping_mode', 'Shipping mode', { required: false, max: 40 }),
  text('shippingService', 'Shipping service', { required: false, max: 100 }),
  text('shipping_service', 'Shipping service', { required: false, max: 100 }),
  number('shippingRateAmount', 'Shipping rate', { required: false, allowEmpty: true }),
  number('shipping_rate_amount', 'Shipping rate', { required: false, allowEmpty: true }),
  text('shippingRateCurrency', 'Currency', { required: false, max: 10 }),
  text('shipping_rate_currency', 'Currency', { required: false, max: 10 }),
  text('shippingRateServiceName', 'Shipping service name', { required: false }),
  text('shipping_rate_service_name', 'Shipping service name', { required: false }),
  text('shippingRateEstimatedDelivery', 'Estimated delivery', { required: false }),
  text('shipping_rate_estimated_delivery', 'Estimated delivery', { required: false }),
  integer('storePickupAddressId', 'Pickup location', { required: false, allowEmpty: true }),
  integer('store_pickup_address_id', 'Pickup location', { required: false, allowEmpty: true }),
];

const addToCart = cartItemFields;
const updateCartItem = [idParam(), ...cartItemFields];
const cartItemId = [idParam()];

const previewCoupon = [
  couponCode('code'),
  couponCode('couponCode'),
  number('subtotal', 'Subtotal'),
  text('shippingMode', 'Shipping mode', { required: false, max: 40 })
    .bail()
    .if((value) => value !== '')
    .custom((value) => SHIPPING_MODES.includes(value.toLowerCase()))
    .withMessage('Shipping mode is not valid.'),
];

/** Guest address in checkout; the controller decides which fields are required. */
function guestAddress(path, label) {
  return [
    object(path, `${label} address`, { required: false }),
    onlyKeys(path, ADDRESS_KEYS),
    text(`${path}.streetAddress`, `${label} street address`, { required: false }),
    text(`${path}.street_address`, `${label} street address`, { required: false }),
    text(`${path}.addressLine2`, `${label} address line 2`, { required: false }),
    text(`${path}.address_line2`, `${label} address line 2`, { required: false }),
    text(`${path}.city`, `${label} city`, { required: false, max: 100 }),
    usState(`${path}.state`, { label: `${label} state`, required: false }),
    zip(`${path}.postcode`, { label: `${label} ZIP code`, required: false }),
    zip(`${path}.zip`, { label: `${label} ZIP code`, required: false }),
    zip(`${path}.postalCode`, { label: `${label} ZIP code`, required: false }),
    usCountry(`${path}.country`, { label: `${label} country` }),
  ];
}

const createPaymentIntent = [
  // Sent by the storefront but not used: checkout always reads the cart stored on the server.
  array('cartItems', 'Cart items', { required: false, max: 500 }),
  // Guests: verifyTurnstile has already checked and removed it. Signed-in users skip that check,
  // so a token they send is allowed here and ignored.
  text('turnstileToken', 'Security check', { required: false, max: 2048 }),
  object('guestCheckout', 'Guest checkout', { required: false }),
  onlyKeys('guestCheckout', [
    'email',
    'fullName',
    'full_name',
    'phone',
    'telephone',
    'shippingAddress',
    'shipping_address',
    'billingAddress',
    'billing_address',
  ]),
  email('guestCheckout.email', { required: false }),
  text('guestCheckout.fullName', 'Full name', { required: false }),
  text('guestCheckout.full_name', 'Full name', { required: false }),
  phone('guestCheckout.phone', { required: false }),
  phone('guestCheckout.telephone', { required: false }),
  ...guestAddress('guestCheckout.shippingAddress', 'Shipping'),
  ...guestAddress('guestCheckout.shipping_address', 'Shipping'),
  ...guestAddress('guestCheckout.billingAddress', 'Billing'),
  ...guestAddress('guestCheckout.billing_address', 'Billing'),
  integer('shippingAddressId', 'Shipping address', { required: false }),
  integer('shipping_address_id', 'Shipping address', { required: false }),
  integer('billingAddressId', 'Billing address', { required: false }),
  integer('billing_address_id', 'Billing address', { required: false }),
  couponCode('couponCode'),
  couponCode('coupon_code'),
];

const confirmStripePayment = [
  integer('orderId', 'Order'),
  body('paymentIntentId')
    .exists({ values: 'null' }).withMessage('Payment reference is required.').bail()
    .isString().withMessage('Payment reference is not valid.').bail()
    .trim()
    .matches(/^pi_[A-Za-z0-9_]{1,250}$/).withMessage('Payment reference is not valid.'),
];

/** Guest order links carry a random token (base64url) in ?token=. */
const guestToken = query('token')
  .optional({ values: 'null' })
  .isString().withMessage('This order link is not valid.').bail()
  .trim()
  .matches(/^[A-Za-z0-9_-]{0,200}$/).withMessage('This order link is not valid.');

const guestOrder = [idParam(), guestToken];
const guestOrderItem = [idParam(), idParam('itemId'), guestToken];
const orderId = [idParam()];
const orderItem = [idParam(), idParam('itemId')];

const fedexRates = [
  object('destination', 'Destination'),
  onlyKeys('destination', ['postalCode', 'countryCode', 'stateOrProvinceCode', 'city', 'streetLines', 'streetLine', 'streetAddress']),
  zip('destination.postalCode'),
  text('destination.countryCode', 'Country', { required: false, max: 60 })
    .bail()
    .matches(/^[A-Za-z .]*$/).withMessage('Country is not valid.'),
  usState('destination.stateOrProvinceCode', { required: false }),
  text('destination.city', 'City', { max: 100 }),
  array('destination.streetLines', 'Street lines', { required: false, max: 3 }),
  text('destination.streetLines.*', 'Street address', { required: false }),
  text('destination.streetLine', 'Street address', { required: false }),
  text('destination.streetAddress', 'Street address', { required: false }),
  array('packages', 'Packages', { min: 1, max: 200 }),
  onlyKeys('packages', ['weight', 'length', 'width', 'height']),
  number('packages.*.weight', 'Package weight', { max: 10000 }),
  number('packages.*.length', 'Package length', { required: false, max: 10000 }),
  number('packages.*.width', 'Package width', { required: false, max: 10000 }),
  number('packages.*.height', 'Package height', { required: false, max: 10000 }),
];

const taxEstimate = [
  number('subtotal', 'Subtotal'),
  number('shipping', 'Shipping'),
  zip('postalCode', { required: false }),
  zip('postcode', { required: false }),
  zip('zip', { required: false }),
];

module.exports = {
  addToCart,
  updateCartItem,
  cartItemId,
  previewCoupon,
  createPaymentIntent,
  confirmStripePayment,
  guestOrder,
  guestOrderItem,
  orderId,
  orderItem,
  fedexRates,
  taxEstimate,
};
