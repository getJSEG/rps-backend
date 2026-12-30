const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const morgan = require('morgan');
require('dotenv').config();

const pool = require('./config/database');
const { startCartCleanupJob } = require('./jobs/cartCleanupJob');
const { startAccountDeletionJob } = require('./jobs/accountDeletionJob');
const { startDesignCleanupJob } = require('./jobs/designCleanupJob');
const { startNexusJob } = require('./jobs/nexusJob');

/**
 * Warn about production settings that silently break customer email instead of erroring:
 * a missing or local FRONTEND_URL ships dead links. Warns only - a bad link should never
 * stop the API booting.
 */
function warnOnProductionEmailConfig() {
  if ((process.env.NODE_ENV || '').trim() !== 'production') return;

  const problems = [];
  const appUrl = (process.env.FRONTEND_URL || process.env.APP_BASE_URL || '').trim();

  if (!appUrl) {
    problems.push('FRONTEND_URL is not set - password reset and order links in emails will have no domain.');
  } else if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(appUrl)) {
    problems.push(`FRONTEND_URL points at ${appUrl} - customers cannot open links on your machine.`);
  }

  if (!(process.env.RESEND_API_KEY || '').trim()) {
    problems.push('RESEND_API_KEY is not set - no email can be sent at all.');
  }
  if (!(process.env.EMAIL_FROM || '').trim()) {
    problems.push('EMAIL_FROM is not set - messages fall back to no-reply@localhost and will be rejected.');
  }

  if (problems.length === 0) return;
  console.warn('\n⚠️  Email configuration warnings (production):');
  for (const problem of problems) console.warn(`   - ${problem}`);
  console.warn('');
}

/** Create base tables (users, addresses, etc.) if they do not exist - for fresh Railway DB */
async function ensureBaseTables() {
  try {
    const r = await pool.query(
      "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users')"
    );
    if (r.rows[0].exists) return;
    console.log('Creating base tables (users, addresses, etc.)...');
    const sql = fs.readFileSync(path.join(__dirname, 'migrations', 'createTables.sql'), 'utf8');
    await pool.query(sql);
    console.log('Base tables created.');
  } catch (err) {
    console.warn('ensureBaseTables:', err.message);
  }
}

async function ensureEmployeeColumns() {
  try {
    const migrationsDir = path.join(__dirname, 'migrations');
    if (fs.existsSync(path.join(migrationsDir, 'addUserFullName.sql'))) {
      const sql1 = fs.readFileSync(path.join(migrationsDir, 'addUserFullName.sql'), 'utf8');
      await pool.query(sql1);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addUserProfileImageAndHireDate.sql'))) {
      const sql2 = fs.readFileSync(path.join(migrationsDir, 'addUserProfileImageAndHireDate.sql'), 'utf8');
      await pool.query(sql2);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductProperties.sql'))) {
      const sql3 = fs.readFileSync(path.join(migrationsDir, 'addProductProperties.sql'), 'utf8');
      await pool.query(sql3);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addOrderItemJobName.sql'))) {
      const sql4 = fs.readFileSync(path.join(migrationsDir, 'addOrderItemJobName.sql'), 'utf8');
      await pool.query(sql4);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addOrderItemImageUrl.sql'))) {
      const sql5 = fs.readFileSync(path.join(migrationsDir, 'addOrderItemImageUrl.sql'), 'utf8');
      await pool.query(sql5);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addCartItems.sql'))) {
      const sql6 = fs.readFileSync(path.join(migrationsDir, 'addCartItems.sql'), 'utf8');
      await pool.query(sql6);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addPasswordResetToken.sql'))) {
      const sql7 = fs.readFileSync(path.join(migrationsDir, 'addPasswordResetToken.sql'), 'utf8');
      await pool.query(sql7);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addGuestCheckout.sql'))) {
      const sql8 = fs.readFileSync(path.join(migrationsDir, 'addGuestCheckout.sql'), 'utf8');
      await pool.query(sql8);
    }
    if (fs.existsSync(path.join(migrationsDir, 'fixAddressSingleDefaultPerUser.sql'))) {
      const sql9 = fs.readFileSync(path.join(migrationsDir, 'fixAddressSingleDefaultPerUser.sql'), 'utf8');
      await pool.query(sql9);
    }
    if (fs.existsSync(path.join(migrationsDir, 'widenOrderDecimalColumns.sql'))) {
      const sql10 = fs.readFileSync(path.join(migrationsDir, 'widenOrderDecimalColumns.sql'), 'utf8');
      await pool.query(sql10);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addShippingRatesAndOrderShipping.sql'))) {
      const sql11 = fs.readFileSync(path.join(migrationsDir, 'addShippingRatesAndOrderShipping.sql'), 'utf8');
      await pool.query(sql11);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductGalleryImages.sql'))) {
      const sql12 = fs.readFileSync(path.join(migrationsDir, 'addProductGalleryImages.sql'), 'utf8');
      await pool.query(sql12);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductPricingEnginePhase1.sql'))) {
      const sql13 = fs.readFileSync(path.join(migrationsDir, 'addProductPricingEnginePhase1.sql'), 'utf8');
      await pool.query(sql13);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addStorePickupAddressesAndOrderMode.sql'))) {
      const sql14 = fs.readFileSync(path.join(migrationsDir, 'addStorePickupAddressesAndOrderMode.sql'), 'utf8');
      await pool.query(sql14);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addShippingRateOptions.sql'))) {
      const sql15 = fs.readFileSync(path.join(migrationsDir, 'addShippingRateOptions.sql'), 'utf8');
      await pool.query(sql15);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addTaxesAndOrderTax.sql'))) {
      const sql16 = fs.readFileSync(path.join(migrationsDir, 'addTaxesAndOrderTax.sql'), 'utf8');
      await pool.query(sql16);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductDetailTabsContent.sql'))) {
      const sql17 = fs.readFileSync(path.join(migrationsDir, 'addProductDetailTabsContent.sql'), 'utf8');
      await pool.query(sql17);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductModifiersPhase1.sql'))) {
      const sql18 = fs.readFileSync(path.join(migrationsDir, 'addProductModifiersPhase1.sql'), 'utf8');
      await pool.query(sql18);
    }
    if (fs.existsSync(path.join(migrationsDir, 'allowDuplicateModifierOptionValues.sql'))) {
      const sql19 = fs.readFileSync(path.join(migrationsDir, 'allowDuplicateModifierOptionValues.sql'), 'utf8');
      await pool.query(sql19);
    }
    if (fs.existsSync(path.join(migrationsDir, 'zzAddGraphicScenarioModeScope.sql'))) {
      const sql20 = fs.readFileSync(path.join(migrationsDir, 'zzAddGraphicScenarioModeScope.sql'), 'utf8');
      await pool.query(sql20);
    }
    if (fs.existsSync(path.join(migrationsDir, 'zzAddOrderItemGraphicSelection.sql'))) {
      const sql21 = fs.readFileSync(path.join(migrationsDir, 'zzAddOrderItemGraphicSelection.sql'), 'utf8');
      await pool.query(sql21);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductPurchaseOptions.sql'))) {
      const sql22 = fs.readFileSync(path.join(migrationsDir, 'addProductPurchaseOptions.sql'), 'utf8');
      await pool.query(sql22);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addOrderItemPurchaseOption.sql'))) {
      const sql23 = fs.readFileSync(path.join(migrationsDir, 'addOrderItemPurchaseOption.sql'), 'utf8');
      await pool.query(sql23);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addHardwareTemplates.sql'))) {
      const sql24 = fs.readFileSync(path.join(migrationsDir, 'addHardwareTemplates.sql'), 'utf8');
      await pool.query(sql24);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addHardwareTemplateComputedPrices.sql'))) {
      const sql25 = fs.readFileSync(path.join(migrationsDir, 'addHardwareTemplateComputedPrices.sql'), 'utf8');
      await pool.query(sql25);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addProductWeightAndShippingDims.sql'))) {
      const sql26 = fs.readFileSync(path.join(migrationsDir, 'addProductWeightAndShippingDims.sql'), 'utf8');
      await pool.query(sql26);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addModifierPresets.sql'))) {
      const sql27 = fs.readFileSync(path.join(migrationsDir, 'addModifierPresets.sql'), 'utf8');
      await pool.query(sql27);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addFedexShipment.sql'))) {
      const sqlFedex = fs.readFileSync(path.join(migrationsDir, 'addFedexShipment.sql'), 'utf8');
      await pool.query(sqlFedex);
    }
    if (fs.existsSync(path.join(migrationsDir, 'zzAddProductConditionalModifierRules.sql'))) {
      const sql28 = fs.readFileSync(path.join(migrationsDir, 'zzAddProductConditionalModifierRules.sql'), 'utf8');
      await pool.query(sql28);
    }
    if (fs.existsSync(path.join(migrationsDir, 'zzAlterConditionalModifierRulesNullableTargetOption.sql'))) {
      const sql29 = fs.readFileSync(path.join(migrationsDir, 'zzAlterConditionalModifierRulesNullableTargetOption.sql'), 'utf8');
      await pool.query(sql29);
    }
    if (fs.existsSync(path.join(migrationsDir, 'zzAlterConditionalModifierRulesNullableSourceOption.sql'))) {
      const sql30 = fs.readFileSync(path.join(migrationsDir, 'zzAlterConditionalModifierRulesNullableSourceOption.sql'), 'utf8');
      await pool.query(sql30);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addShippingBoxesAndRules.sql'))) {
      const sql31 = fs.readFileSync(path.join(migrationsDir, 'addShippingBoxesAndRules.sql'), 'utf8');
      await pool.query(sql31);
    }
    if (fs.existsSync(path.join(migrationsDir, 'zzAddHardwareOptionShippingAndOverrides.sql'))) {
      const sql32 = fs.readFileSync(path.join(migrationsDir, 'zzAddHardwareOptionShippingAndOverrides.sql'), 'utf8');
      await pool.query(sql32);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addAccountDeletion.sql'))) {
      const sql33 = fs.readFileSync(path.join(migrationsDir, 'addAccountDeletion.sql'), 'utf8');
      await pool.query(sql33);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addCouponsAndOrderDiscount.sql'))) {
      const sql34 = fs.readFileSync(path.join(migrationsDir, 'addCouponsAndOrderDiscount.sql'), 'utf8');
      await pool.query(sql34);
    }
    if (fs.existsSync(path.join(migrationsDir, 'addCouponsExpiryDate.sql'))) {
      const sql35 = fs.readFileSync(path.join(migrationsDir, 'addCouponsExpiryDate.sql'), 'utf8');
      await pool.query(sql35);
    }
  } catch (err) {
    console.warn('Migrations (optional):', err.message);
  }
  try {
    const snapshotPath = path.join(__dirname, 'migrations', 'addOrderCouponSnapshot.sql');
    if (fs.existsSync(snapshotPath)) {
      await pool.query(fs.readFileSync(snapshotPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addOrderCouponSnapshot:', err.message);
  }
  try {
    const designPath = path.join(__dirname, 'migrations', 'zzAddDesignTemplatesAndDesigns.sql');
    if (fs.existsSync(designPath)) {
      await pool.query(fs.readFileSync(designPath, 'utf8'));
    }
  } catch (err) {
    console.warn('zzAddDesignTemplatesAndDesigns:', err.message);
  }
  try {
    const minPath = path.join(__dirname, 'migrations', 'addCouponsMinimumPurchase.sql');
    if (fs.existsSync(minPath)) {
      await pool.query(fs.readFileSync(minPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addCouponsMinimumPurchase:', err.message);
  }
  try {
    const freeShipPath = path.join(__dirname, 'migrations', 'addCouponsFreeShipping.sql');
    if (fs.existsSync(freeShipPath)) {
      await pool.query(fs.readFileSync(freeShipPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addCouponsFreeShipping:', err.message);
  }
  try {
    const addressSoftDeletePath = path.join(__dirname, 'migrations', 'addAddressSoftDelete.sql');
    if (fs.existsSync(addressSoftDeletePath)) {
      await pool.query(fs.readFileSync(addressSoftDeletePath, 'utf8'));
    }
  } catch (err) {
    console.warn('addAddressSoftDelete:', err.message);
  }
  try {
    const siteContentPath = path.join(__dirname, 'migrations', 'addSiteContentAndHelpCenter.sql');
    if (fs.existsSync(siteContentPath)) {
      await pool.query(fs.readFileSync(siteContentPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addSiteContentAndHelpCenter:', err.message);
  }
  try {
    const nexusPath = path.join(__dirname, 'migrations', 'addTaxNexus.sql');
    if (fs.existsSync(nexusPath)) {
      await pool.query(fs.readFileSync(nexusPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addTaxNexus:', err.message);
  }
  try {
    const tierDiscountPath = path.join(__dirname, 'migrations', 'addShippingTierDiscounts.sql');
    if (fs.existsSync(tierDiscountPath)) {
      await pool.query(fs.readFileSync(tierDiscountPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addShippingTierDiscounts:', err.message);
  }
  try {
    const piiPath = path.join(__dirname, 'migrations', 'addPiiEncryption.sql');
    if (fs.existsSync(piiPath)) {
      await pool.query(fs.readFileSync(piiPath, 'utf8'));
    }
  } catch (err) {
    console.warn('addPiiEncryption:', err.message);
  }
}

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const addressRoutes = require('./routes/addresses');
const cardRoutes = require('./routes/cards');
const claimRoutes = require('./routes/claims');
const estimateRoutes = require('./routes/estimates');
const favoriteRoutes = require('./routes/favorites');
const messageRoutes = require('./routes/messages');
const materialRoutes = require('./routes/materials');
const employeeRoutes = require('./routes/employees');
const cartRoutes = require('./routes/cart');
const shippingRatesRoutes = require('./routes/shippingRates');
const storePickupAddressRoutes = require('./routes/storePickupAddresses');
const storeAddressRoutes = require('./routes/storeAddresses');
const taxRoutes = require('./routes/taxes');
const artworkRoutes = require('./routes/artworks');
const reportsRoutes = require('./routes/reports');
const fedexRoutes = require('./routes/fedex');
const shippingBoxesRoutes = require('./routes/shippingBoxes');
const appSettingsRoutes = require('./routes/appSettings');
const couponRoutes = require('./routes/coupons');
const designRoutes = require('./routes/designs');
const helpCenterRoutes = require('./routes/helpCenter');
const nexusRoutes = require('./routes/nexus');
const artworkPreviewRoutes = require('./routes/artworkPreview');
const { PREVIEW_PATH } = require('./services/artworkPreviewService');

const app = express();
// Railway sits behind one proxy; trust it so req.ip is the real client IP (needed for rate limiting).
app.set('trust proxy', 1);
const PORT = process.env.PORT || 8080;

// CORS: must run first. Allow all origins so Vercel/localhost work.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Guest-Session-Id');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});
app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Guest-Session-Id'],
}));
app.use(morgan('dev'));
// Stripe webhook needs raw body (must be before express.json())
const { handleStripeWebhook } = require('./controllers/orderController');
app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }), handleStripeWebhook);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Before the global limit: previews have their own.
app.use(PREVIEW_PATH, artworkPreviewRoutes);

// Global rate limit for all API routes (tier limits for auth/payments/uploads are in the routes).
const { globalLimiter } = require('./middleware/rateLimit');
app.use('/api', globalLimiter());

// Serve uploaded files (employee profile images - multer saves to backend/uploads/employees)
// Shipping labels show customer addresses: admins get them from /api/fedex/shipments/:orderId/label instead.
app.use('/uploads', (req, res, next) => {
  const isLabel = /^\/labels(\/|$)/i.test(path.posix.normalize(decodeURIComponent(req.path)));
  return isLabel ? res.status(404).json({ message: 'Not found' }) : next();
});
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Root route - so Railway / browser GET / does not return 404
app.get('/', (req, res) => {
  res.send('Backend is running successfully!');
});

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT NOW()');
    res.json({ 
      status: 'OK', 
      message: 'Server is running',
      database: 'Connected'
    });
  } catch (error) {
    const errMsg = error.message || error.code || String(error);
    console.error('Health check DB error:', errMsg);
    res.status(500).json({ 
      status: 'ERROR', 
      message: 'Database connection failed',
      error: process.env.NODE_ENV === 'production' ? errMsg : errMsg
    });
  }
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/cards', cardRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/estimates', estimateRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/materials', materialRoutes);
app.use('/api/admin/employees', employeeRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/shipping-rates', shippingRatesRoutes);
app.use('/api/store-pickup-addresses', storePickupAddressRoutes);
app.use('/api/store-addresses', storeAddressRoutes);
app.use('/api/taxes', taxRoutes);
app.use('/api/artworks', artworkRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/fedex', fedexRoutes);
app.use('/api/shipping-boxes', shippingBoxesRoutes);
app.use('/api/settings', appSettingsRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/designs', designRoutes);
app.use('/api/help-center', helpCenterRoutes);
app.use('/api/nexus', nexusRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Error handler - hide DB/connection errors in production
app.use((err, req, res, next) => {
  console.error(err.stack);
  const isDbError = /ECONNREFUSED|ETIMEDOUT|connection|connect/i.test(err.message || '');
  const message = (process.env.NODE_ENV === 'production' && isDbError)
    ? 'Service temporarily unavailable. Please try again later.'
    : (err.message || 'Internal server error');
  res.status(err.status || 500).json({
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Start server (ensure employee columns exist, then listen)
ensureBaseTables()
  .then(() => ensureEmployeeColumns())
  .then(() => {
  const server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    warnOnProductionEmailConfig();
    startCartCleanupJob();
    startAccountDeletionJob();
    startDesignCleanupJob();
    startNexusJob();
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n❌ Error: Port ${PORT} is already in use!`);
      console.error(`   Please either:`);
      console.error(`   1. Kill the process using port ${PORT}: lsof -ti:${PORT} | xargs kill -9`);
      console.error(`   2. Change PORT in .env file to a different port\n`);
      process.exit(1);
    } else {
      throw err;
    }
  });
});

module.exports = app;
