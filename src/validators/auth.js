const { body } = require('express-validator');
const {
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
  oneOf,
} = require('./fields');

/** Must match hearAboutUsOptions in the storefront's RegisterPage.tsx. */
const HEAR_ABOUT_US = ['Google Search', 'Social Media', 'Referral', 'Trade Show', 'Advertisement', 'Other'];

// Address fields stay optional here: the controller decides which ones it needs.
const register = [
  email('email'),
  newPassword('password'),
  text('fullName', 'Full name'),
  oneOf('hearAboutUs', 'How you heard about us', HEAR_ABOUT_US, { required: false }),
  text('streetAddress', 'Street address', { required: false }),
  text('addressLine2', 'Address line 2', { required: false }),
  text('city', 'City', { required: false, max: 100 }),
  usState('state', { required: false }),
  zip('postcode', { required: false }),
  phone('telephone', { required: false }),
  boolean('shippingSameAsBilling', 'Shipping same as billing'),
  text('shippingStreetAddress', 'Shipping street address', { required: false }),
  text('shippingAddressLine2', 'Shipping address line 2', { required: false }),
  text('shippingCity', 'Shipping city', { required: false, max: 100 }),
  usState('shippingState', { label: 'Shipping state', required: false }),
  zip('shippingPostcode', { label: 'Shipping ZIP code', required: false }),
  usCountry('shippingCountry', { label: 'Shipping country' }),
  phone('shippingTelephone', { label: 'Shipping phone number', required: false }),
  boolean('newsletter', 'Newsletter'),
  boolean('termsAccepted', 'Terms acceptance', { required: true }),
];

const createAdmin = [
  email('email'),
  newPassword('password'),
  text('fullName', 'Full name', { required: false }),
  text('adminSecret', 'Admin secret', { required: false, max: 500 }),
];

const login = [lookupEmail('email'), currentPassword('password')];

const forgotPassword = [lookupEmail('email')];

const resetPassword = [
  body('token')
    .exists({ values: 'null' }).withMessage('Reset token is required.').bail()
    .isString().withMessage('This reset link is not valid. Please request a new one.').bail()
    .trim()
    .matches(/^[a-f0-9]{64}$/i).withMessage('This reset link is not valid. Please request a new one.'),
  newPassword('newPassword', { label: 'New password' }),
];

module.exports = { register, createAdmin, login, forgotPassword, resetPassword, HEAR_ABOUT_US };
