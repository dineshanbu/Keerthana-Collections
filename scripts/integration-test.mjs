import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';

// Isolated database and loopback SMTP sink: no real customer data or outbound email.
const received = [];
const smtp = createServer(socket => {
  socket.on('error', () => {});
  socket.write('220 localhost test SMTP\r\n');
  let buffer = '', message = '', inData = false;
  socket.on('data', chunk => {
    buffer += chunk.toString();
    while (buffer.includes('\r\n')) {
      const end = buffer.indexOf('\r\n'), line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
      if (inData) {
        if (line === '.') { received.push(message); message = ''; inData = false; socket.write('250 Accepted\r\n'); }
        else message += line + '\r\n';
      } else if (/^EHLO|^HELO/.test(line)) socket.write('250 localhost\r\n');
      else if (line === 'DATA') { inData = true; socket.write('354 Send message\r\n'); }
      else if (line === 'QUIT') socket.end('221 Bye\r\n');
      else socket.write('250 OK\r\n');
    }
  });
});
smtp.listen(0, '127.0.0.1'); await once(smtp, 'listening');
const port = Number(process.env.TEST_PORT || 3101);
const testDir = path.resolve('.local-data', `integration-${Date.now()}`);
const app = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], { cwd: process.cwd(), windowsHide: true,
  env: { ...process.env, PORT: String(port), NODE_ENV: 'production', DATABASE_MODE: 'local', LOCAL_DB_PATH: testDir,
    JWT_SECRET: 'isolated-integration-secret', JWT_REFRESH_SECRET: 'isolated-refresh-secret', ADMIN_BOOTSTRAP_PASSCODE: '', PAYMENTS_TEST_ALLOW_COD: 'true',
    APP_URL: `http://127.0.0.1:${port}`, SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_SECURE: 'false',
    SMTP_FROM: 'store@example.test', SMTP_USER: '', SMTP_PASS: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let output = ''; app.stdout.on('data', b => output += b); app.stderr.on('data', b => output += b);
const base = `http://127.0.0.1:${port}/api/v1`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function request(route, { token, method = 'GET', body, status = 200, headers = {} } = {}) {
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', 'X-Cart-Session': 'integration-cart', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json(); assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(data)}`); return data;
}
try {
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw new Error(output);
    try { await request('/health'); break; } catch (err) { if (i === 99) throw new Error(`${String(err)}\n${output}`); await sleep(300); }
  }
  function extractOtpFor(email) {
    const mail = [...received].reverse().find((m) => m.includes(email));
    assert.ok(mail, `Expected OTP email sent to ${email}`);
    const decoded = mail.replace(/=\r\n/g, '');
    const m = decoded.match(/(?:verification code is:|Use reset code |letter-spacing:(?:6|8)px[^>]*>)\s*(\d{6})/i);
    const code = m?.[1];
    assert.ok(code && /^\d{6}$/.test(code), `Could not parse 6-digit OTP from email: ${decoded.slice(0, 600)}`);
    return code;
  }

  const password = 'Test-only-password-739!';
  const admin = await request('/auth/admin-bootstrap', { method: 'POST', body: { fullName: 'Test Admin', email: 'admin@example.test', password }, status: 201 });
  const regCust = await request('/auth/register', { method: 'POST', body: { fullName: 'Test Customer', email: 'customer@example.test', password }, status: 201 });
  assert.equal(regCust.requiresVerification, true);
  assert.equal(regCust.otp, undefined);
  const custOtp = extractOtpFor('customer@example.test');
  await request('/auth/verify-email-otp', { method: 'POST', body: { email: 'customer@example.test', otp: '000000' }, status: 400 });
  const customer = await request('/auth/verify-email-otp', { method: 'POST', body: { email: 'customer@example.test', otp: custOtp } });

  const regOther = await request('/auth/register', { method: 'POST', body: { fullName: 'Other Customer', email: 'other@example.test', password }, status: 201 });
  assert.equal(regOther.requiresVerification, true);
  const otherOtp = extractOtpFor('other@example.test');
  const other = await request('/auth/verify-email-otp', { method: 'POST', body: { email: 'other@example.test', otp: otherOtp } });

  const token = customer.accessToken, adminToken = admin.accessToken;
  console.log('PASS Email OTP registration, wrong-OTP attempt rejection & account activation');
  const address = { label: 'Home', fullName: 'Test Customer', phone: '9999999999', addressLine1: '1 Test Street', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' };
  const first = await request('/auth/addresses', { token, method: 'POST', body: address, status: 201 });
  const second = await request('/auth/addresses', { token, method: 'POST', body: { ...address, label: 'Work' }, status: 201 });
  assert.equal(first.address.isDefault, true);
  await request(`/auth/addresses/${second.address.id}/default`, { token, method: 'PATCH' });
  await request(`/auth/addresses/${first.address.id}`, { token: other.accessToken, method: 'DELETE', status: 404 });
  await request(`/auth/addresses/${second.address.id}`, { token, method: 'DELETE' });
  const saved = (await request('/auth/addresses', { token })).addresses;
  assert.equal(saved.length, 1); assert.equal(saved[0].isDefault, true);
  console.log('PASS multiple addresses, default reassignment, ownership protection');

  const imageUrl = '/src/assets/images/saree_banarasi_maroon_1796243106560.jpg';
  const media = [{ imageUrl, mediaType: 'image' }, { imageUrl, mediaType: 'image' }, { imageUrl, mediaType: 'image' }, { imageUrl: 'https://example.test/video.mp4', mediaType: 'video' }];
  const productBody = { name: 'Integration Saree', sku: 'TEST-MEDIA', sellingPrice: 5000, stockQuantity: 10, media };
  await request('/admin/products', { token, method: 'POST', body: productBody, status: 403 });
  await request('/admin/products', { token: adminToken, method: 'POST', body: { ...productBody, media: Array(11).fill(media[0]) }, status: 400 });
  await request('/admin/products', { token: adminToken, method: 'POST', body: { ...productBody, media: [media[3]] }, status: 400 });
  const product = (await request('/admin/products', { token: adminToken, method: 'POST', body: productBody, status: 201 })).product;
  const openingInventory = await request('/admin/inventory', { token: adminToken });
  const openingStockRow = openingInventory.products.find(p => p.id === product.id);
  assert.equal(openingStockRow.stockQuantity, 10);
  assert.ok(openingInventory.transactions.some(t => t.productId === product.id && t.changeQuantity === 10 && t.reason === 'opening_stock'));
  let detail = (await request(`/products/${product.slug}`)).product;
  assert.equal(detail.stockQuantity, 10, 'Storefront product detail must reflect admin stock');
  assert.equal(detail.images.length, 4); assert.equal(detail.images[3].mediaType, 'video');
  await request(`/admin/products/${product.id}`, { token: adminToken, method: 'PUT', body: { media: Array(11).fill(media[0]) }, status: 400 });
  assert.equal((await request(`/products/${product.slug}`)).product.images.length, 4);
  const upload = new FormData(); upload.append('file', new Blob([await fs.readFile('.' + imageUrl)], { type: 'image/jpeg' }), 'saree.jpg');
  const uploadResponse = await fetch(base + '/admin/media', { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: upload });
  assert.equal(uploadResponse.status, 201); const uploaded = (await uploadResponse.json()).media;
  assert.equal(uploaded.mediaType, 'image'); assert.equal((await fetch(`http://127.0.0.1:${port}${uploaded.imageUrl}`)).status, 200);
  const uploadedFile = path.resolve('.' + uploaded.imageUrl);
  if (uploadedFile.startsWith(path.resolve('uploads') + path.sep)) await fs.unlink(uploadedFile);
  console.log('PASS media upload, four-item limit, video metadata, admin authorization');

  const review = (await request(`/products/${product.id}/reviews`, { token, method: 'POST', body: { rating: 4, comment: 'Beautiful saree for the test.' }, status: 201 })).review;
  assert.equal(review.isApproved, false); assert.equal(review.isVerifiedPurchase, false);
  assert.equal((await request(`/products/${product.slug}`)).product.reviews.length, 0);
  await request(`/admin/reviews/${review.id}`, { token, method: 'PATCH', body: { status: 'approved' }, status: 403 });
  await request(`/admin/reviews/${review.id}`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } });
  assert.equal((await request(`/products/${product.slug}`)).product.reviews.length, 1);
  await request(`/admin/reviews/${review.id}`, { token: adminToken, method: 'PATCH', body: { status: 'rejected' } });
  assert.equal((await request(`/products/${product.slug}`)).product.reviews.length, 0);
  assert.equal((await request('/auth/reviews', { token })).reviews[0].moderationStatus, 'rejected');
  console.log('PASS pending/approved/rejected reviews and customer status tracking');

  await request('/cart/items', { token, method: 'POST', body: { productId: product.id, quantity: 1 } });
  const order = (await request('/checkout/place-order', { token, method: 'POST', body: { shippingAddress: address, sameBillingAsShipping: true, paymentMethod: 'Cash on Delivery (COD)' }, status: 201 })).order;
  let inventoryAfterOrder = await request('/admin/inventory', { token: adminToken });
  assert.equal(inventoryAfterOrder.products.find(p => p.id === product.id).stockQuantity, 9);
  assert.ok(inventoryAfterOrder.transactions.some(t => t.productId === product.id && t.changeQuantity === -1 && t.reason === 'order_placed'));
  await request(`/admin/products/${product.id}`, { token: adminToken, method: 'PUT', body: { stockQuantity: 11 } });
  inventoryAfterOrder = await request('/admin/inventory', { token: adminToken });
  assert.equal(inventoryAfterOrder.products.find(p => p.id === product.id).stockQuantity, 11);
  assert.ok(inventoryAfterOrder.transactions.some(t => t.productId === product.id && t.changeQuantity === 2 && t.reason === 'admin_adjustment'));
  assert.equal((await request(`/products/${product.slug}`)).product.stockQuantity, 11);
  console.log('PASS admin inventory opening stock, order deduction, adjustment & storefront stock reflection');
  await request(`/admin/orders/${order.id}/status`, { token: adminToken, method: 'PATCH', body: { status: 'Shipped', trackingNumber: 'TEST-AWB', location: 'Chennai Hub' } });
  const tracked = (await request(`/orders/${order.orderNumber}`, { token })).order;
  assert.equal(tracked.orderStatus, 'Shipped'); assert.equal(tracked.shipment.trackingNumber, 'TEST-AWB');
  await request(`/admin/orders/${order.id}/status`, { token: adminToken, method: 'PATCH', body: { status: 'Delivered' } });
  const verifiedReview = (await request(`/products/${product.id}/reviews`, { token, method: 'POST', body: { rating: 5, comment: 'Delivered saree review.' }, status: 201 })).review;
  assert.equal(verifiedReview.isVerifiedPurchase, true);
  console.log('PASS order placement, shipment tracking, verified-purchase review');

  await request(`/admin/customers/${customer.user.id}`, { token: adminToken, method: 'PATCH', body: { isActive: false } });
  await request('/auth/me', { token, status: 401 });
  await request('/auth/login', { method: 'POST', body: { email: customer.user.email, password }, status: 403 });
  await request(`/admin/customers/${admin.user.id}`, { token: adminToken, method: 'PATCH', body: { isActive: false }, status: 403 });
  await request(`/admin/customers/${customer.user.id}`, { token: adminToken, method: 'PATCH', body: { isActive: true } });
  await request('/auth/login', { method: 'POST', body: { email: customer.user.email, password } });
  console.log('PASS user deactivation, session enforcement and owner protection');

  await request('/admin/cms/settings', { token: adminToken, method: 'PUT', body: { contactAddress: 'Updated Test Studio', socialInstagram: 'https://instagram.com/test_store' } });
  await request('/admin/auth-settings', { token: adminToken, method: 'PUT', body: { enabled: true, clientId: '12345-test.apps.googleusercontent.com', clientSecret: 'GOCSPX-secret-value-123' } });
  const storefront = await request('/content/storefront'); assert.equal(storefront.settings.contactAddress, 'Updated Test Studio');
  assert.equal(storefront.collections, undefined);
  assert.equal(storefront.paymentConfig.onlinePaymentEnabled, false);
  assert.equal(storefront.paymentConfig.codEnabled, false);
  assert.ok(!storefront.categories.some(c => c.slug === 'bridal-edit'));
  const googleCfg = await request('/auth/google-config');
  assert.equal(googleCfg.googleClientId, '12345-test.apps.googleusercontent.com');
  assert.equal(googleCfg.clientSecret, undefined);
  const adminAuthCfg = await request('/admin/auth-settings', { token: adminToken });
  assert.equal(adminAuthCfg.settings.hasClientSecret, true);
  assert.ok(!JSON.stringify(adminAuthCfg).includes('GOCSPX-secret-value-123'));
  await request('/collections', { status: 404 });
  await request('/admin/cms/pages/about-us', { token: adminToken, method: 'PUT', body: { title: 'Our Story', content: 'Updated about page.' } });
  const cms = await request('/admin/cms', { token: adminToken }); assert.equal(cms.pages.find(p => p.slug === 'about-us').content, 'Updated about page.');
  console.log('PASS About, contact, Instagram, encrypted Google config & checkout COD guardrail');

  // Dynamic guest + user wishlist, Admin Cart List, Admin Address Management, Admin User & Order Management
  const guestHeaders = { 'X-Cart-Session': 'guest-wishlist-cart-test' };
  const toggleRes = await request('/wishlist/toggle', { method: 'POST', body: { productId: product.id }, headers: guestHeaders });
  assert.equal(toggleRes.wishlisted, true);
  const guestWish = await request('/wishlist', { headers: guestHeaders });
  assert.equal(guestWish.items.length, 1);
  const mergedWish = await request('/wishlist', { token, headers: guestHeaders });
  assert.equal(mergedWish.items.length, 1);
  console.log('PASS dynamic guest wishlist and login merge');

  await request('/cart/items', { token, method: 'POST', body: { productId: product.id, quantity: 2 } });
  const adminCarts = await request('/admin/carts', { token: adminToken });
  assert.ok(adminCarts.carts.some(c => c.userId === customer.user.id && c.itemCount >= 2));

  const adminAddresses = await request('/admin/addresses', { token: adminToken });
  assert.ok(adminAddresses.savedAddresses.some(a => a.userId === customer.user.id && a.pincode === '600001'));
  assert.ok(adminAddresses.orderAddresses.some(a => a.orderNumber === order.orderNumber && a.shippingAddress.pincode === '600001'));

  const adminOrders = await request('/admin/orders', { token: adminToken });
  const fetchedOrder = adminOrders.orders.find(o => o.orderNumber === order.orderNumber);
  assert.ok(fetchedOrder && Array.isArray(fetchedOrder.items) && fetchedOrder.items.length === 1);
  assert.equal(fetchedOrder.shippingAddressJson.city, 'Chennai');

  const adminCustomers = await request('/admin/customers', { token: adminToken });
  const custRow = adminCustomers.customers.find(u => u.id === customer.user.id);
  assert.ok(custRow && custRow.orderCount >= 1 && custRow.addressCount >= 1);

  const catalogSorted = await request('/products?sort=rating');
  assert.ok(catalogSorted.facets && Array.isArray(catalogSorted.facets.colorSwatches) && Array.isArray(catalogSorted.facets.occasionCounts));
  assert.ok(catalogSorted.facets.totalPublished >= 1);

  const avatarUpload = new FormData();
  avatarUpload.append('file', new Blob([await fs.readFile('.' + imageUrl)], { type: 'image/jpeg' }), 'avatar.jpg');
  const avatarResp = await fetch(base + '/auth/avatar', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: avatarUpload });
  assert.equal(avatarResp.status, 200);
  const avatarJson = await avatarResp.json();
  assert.ok(avatarJson.avatarUrl && avatarJson.avatarUrl.startsWith('/uploads/'));
  const avatarFile = path.resolve('.' + avatarJson.avatarUrl);
  if (avatarFile.startsWith(path.resolve('uploads') + path.sep)) await fs.unlink(avatarFile);
  console.log('PASS Admin Cart List, Address Management, Order Items, User Management, Catalog Facets & Avatar Upload');

  for (let i = 0; i < 100; i++) {
    const emails = await request('/admin/email-status', { token: adminToken });
    if (emails.messages.length >= 5 && emails.messages.every(m => m.status === 'sent')) break;
    if (i === 99) throw new Error('Email delivery did not finish: ' + JSON.stringify(emails));
    await sleep(400);
  }
  assert.ok(received.some(mail => mail.includes('Welcome to Keerthana Collections')));
  assert.ok(received.some(mail => mail.includes('Shipped')));

  // Verify Notification Publish (In-App + Email) & Customer Receipt
  const notifPub = await request('/admin/notifications/campaigns', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      title: 'Festive Kanchipuram Preview',
      shortMessage: 'Exclusive early access to temple border pure silks.',
      category: 'offers',
      audienceType: 'all',
      deliveryChannel: 'both',
      destinationUrl: '/sarees',
      action: 'publish',
    },
  });
  assert.ok(notifPub.recipients >= 2);
  const custNotifs = await request('/notifications', { token });
  assert.ok(custNotifs.notifications.some(n => n.title === 'Festive Kanchipuram Preview'));

  // Verify 6 Email Templates, 21 Automated Rules, Sanitized Email Logs (no plaintext OTP), Razorpay Admin Config Only
  const tplRes = await request('/admin/email/templates', { token: adminToken });
  assert.equal(tplRes.templates.length, 6);
  const rulesRes = await request('/admin/email/rules', { token: adminToken });
  assert.equal(rulesRes.rules.length, 21);
  const logsRes = await request('/admin/email/logs', { token: adminToken });
  const authLog = logsRes.logs.find(l => l.recipient === 'customer@example.test' && l.category === 'auth');
  assert.ok(authLog && !authLog.body.includes(custOtp), 'Plaintext OTP must never appear in Email Logs!');

  const initialPayOverview = await request('/admin/payments/overview', { token: adminToken });
  assert.equal(initialPayOverview.razorpay.mode, 'test');
  assert.equal(initialPayOverview.razorpay.keyId, 'rzp_test_U8kF57rfWkXupY');
  assert.equal(initialPayOverview.razorpay.linkedAccountId, 'acc_SJBBw3A635sYzH');
  assert.equal(initialPayOverview.razorpay.merchantId, 'SJBBw3A635sYzH');
  assert.equal(initialPayOverview.razorpay.enabled, false);
  assert.equal(initialPayOverview.razorpay.hasKeySecret, false);
  await request('/admin/payments/razorpay/test', { token: adminToken, method: 'POST', status: 400 });

  await request('/admin/payments/razorpay', {
    token: adminToken,
    method: 'PUT',
    body: { enabled: true, mode: 'test', keyId: 'rzp_test_AariniCheck1', linkedAccountId: 'bad-account-id' },
    status: 400,
  });
  await request('/admin/payments/razorpay', {
    token: adminToken,
    method: 'PUT',
    body: { enabled: true, mode: 'test', keyId: 'rzp_test_AariniCheck1', linkedAccountId: 'acc_TestLinked123', keySecret: 'secret_999888', webhookSecret: 'whsec_111222' },
  });
  const payOverview = await request('/admin/payments/overview', { token: adminToken });
  assert.equal(payOverview.razorpay.enabled, true);
  assert.equal(payOverview.razorpay.linkedAccountId, 'acc_TestLinked123');
  assert.equal((await request('/content/storefront')).paymentConfig.onlinePaymentEnabled, true);
  assert.equal(payOverview.razorpay.hasKeySecret, true);
  assert.ok(!JSON.stringify(payOverview).includes('secret_999888'));
  const payTx = await request('/admin/payments/transactions', { token: adminToken });
  assert.ok(payTx.transactions.some(t => t.orderNumber === order.orderNumber));

  // Verify Forgot/Reset Password with email OTP
  const forgotRes = await request('/auth/forgot-password', { method: 'POST', body: { email: 'other@example.test' } });
  assert.equal(forgotRes.devResetToken, undefined);
  const resetOtp = extractOtpFor('other@example.test');
  const nextPass = 'New-Strong-Pass-987!';
  await request('/auth/reset-password', { method: 'POST', body: { email: 'other@example.test', otp: resetOtp, newPassword: nextPass } });
  await request('/auth/login', { method: 'POST', body: { email: 'other@example.test', password: nextPass } });
  await request('/auth/login', { method: 'POST', body: { email: 'other@example.test', password }, status: 401 });

  console.log(`PASS Notification broadcast, 6 email templates, 21 automation rules, sanitized logs, Razorpay admin-only config & password reset (${received.length} emails)`);

  // ===== CASES 1-36: PRODUCT LIFECYCLE, REVIEWS LIMIT/FAIR RATING, DYNAMIC CATEGORIES/ATTRIBUTES, ANNOUNCEMENTS & SHIPPING/RETURNS =====

  // A. SQL Storefront Migration Idempotency & 12 Curated Sarees (Cases 9, 10)
  const migFirst = await request('/admin/catalog/migrate', { token: adminToken, method: 'POST' });
  assert.ok(migFirst.migratedProductsCount >= 12);
  const sfCatalogCheck = await request('/products?limit=48');
  assert.ok(sfCatalogCheck.products.length >= 12, `Expected >=12 curated SQL sarees, got ${sfCatalogCheck.products.length}`);
  const migAgain = await request('/admin/catalog/migrate', { token: adminToken, method: 'POST' });
  assert.equal(migAgain.migratedProductsCount, 0, 'Storefront catalog migration must be idempotent');
  assert.ok(migAgain.totalProductsNow >= 12);

  // B. Dynamic Categories & Attributes + Catalog Filtering (Cases 15-18)
  const dynCat = (await request('/admin/categories', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Kora Organza Heritage', description: 'Delicate handloom silk organza', iconName: 'leaf', showOnHomepage: true, showInNavigation: true },
  })).category;
  assert.ok(dynCat.id && dynCat.slug === 'kora-organza-heritage');

  const dynGroup = (await request('/admin/attributes/groups', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Drape Weight', description: 'Handloom drape feel' },
  })).group;
  const dynVal = (await request('/admin/attributes/values', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { groupId: dynGroup.id, value: 'Featherweight Silk' },
  })).value;

  const createdDynProd = (await request('/admin/products', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      name: 'Lotus Kora Organza Saree',
      sku: 'AS-DYN-901',
      categoryId: dynCat.id,
      fabricType: 'Kora Silk Organza',
      color: 'Blush Rose',
      occasion: 'Festive',
      regularPrice: 2999,
      sellingPrice: 2499,
      stockQuantity: 8,
      status: 'published',
      media: [{ imageUrl, mediaType: 'image' }],
      attributes: [{ groupId: dynGroup.id, valueId: dynVal.id, valueText: dynVal.value }],
    },
  })).product;

  // Product/category analytics, durations, and logged-in visitor attribution.
  await request('/auth/login', {
    method: 'POST',
    headers: { 'X-Analytics-Session': 'analytics-customer-session' },
    body: { email: 'customer@example.test', password },
  });
  const analyticsEvents = [
    { eventType: 'view', path: '/sarees' },
    { eventType: 'view', entityType: 'product', entityId: createdDynProd.id, path: `/product/${createdDynProd.slug}` },
    { eventType: 'view', entityType: 'category', entityId: dynCat.id, path: `/category/${dynCat.slug}` },
    { eventType: 'engagement', durationSeconds: 53, path: '/sarees' },
    { eventType: 'engagement', entityType: 'product', entityId: createdDynProd.id, durationSeconds: 23, path: `/product/${createdDynProd.slug}` },
  ];
  for (const event of analyticsEvents) {
    await request('/analytics/events', { token, method: 'POST', body: { ...event, sessionId: 'analytics-customer-session' } });
  }
  const guestEvents = [
    { eventType: 'view', path: '/sarees' },
    { eventType: 'view', entityType: 'product', entityId: createdDynProd.id, path: `/product/${createdDynProd.slug}` },
    { eventType: 'view', entityType: 'category', entityId: dynCat.id, path: `/category/${dynCat.slug}` },
    { eventType: 'engagement', durationSeconds: 15, path: '/sarees' },
  ];
  for (const event of guestEvents) {
    await request('/analytics/events', { method: 'POST', body: { ...event, sessionId: 'analytics-guest-session' } });
  }
  const analytics = await request('/admin/analytics?days=30', { token: adminToken });
  assert.equal(analytics.summary.visitors, 2);
  assert.equal(analytics.summary.loggedInVisitors, 1);
  assert.equal(analytics.summary.logins, 1);
  assert.equal(analytics.summary.loggedInUsers, 1);
  assert.equal(analytics.summary.views, 2);
  assert.equal(analytics.summary.avgDurationSeconds, 34);
  const productAnalytics = analytics.products.find(p => p.entityId === createdDynProd.id);
  assert.deepEqual({ views: productAnalytics.views, loggedInViews: productAnalytics.loggedInViews, uniqueVisitors: productAnalytics.uniqueVisitors, durationSeconds: productAnalytics.durationSeconds }, { views: 2, loggedInViews: 1, uniqueVisitors: 2, durationSeconds: 23 });
  const categoryAnalytics = analytics.categories.find(c => c.entityId === dynCat.id);
  assert.deepEqual({ views: categoryAnalytics.views, loggedInViews: categoryAnalytics.loggedInViews, uniqueVisitors: categoryAnalytics.uniqueVisitors }, { views: 2, loggedInViews: 1, uniqueVisitors: 2 });
  const loggedInSession = analytics.sessions.find(s => s.sessionId === 'analytics-customer-session');
  assert.equal(loggedInSession.visitor.email, 'customer@example.test');
  assert.equal(loggedInSession.durationSeconds, 76);
  console.log('PASS analytics product/category views, logged-in attribution, sessions & duration rollups');

  const attrFiltered = await request(`/products?attr=drape-weight:${dynVal.slug}`);
  assert.ok(attrFiltered.products.some(p => p.id === createdDynProd.id), 'Custom dynamic attribute filter must match product');

  // Product Duplicate, Status Toggle (Draft hides from storefront), Soft Archive when orders exist (Cases 11-14)
  const dupProd = (await request(`/admin/products/${createdDynProd.id}/duplicate`, { token: adminToken, method: 'POST', status: 201 })).product;
  assert.equal(dupProd.status, 'draft');
  await request(`/products/${dupProd.slug}`, { status: 404 });
  await request(`/admin/products/${dupProd.id}/status`, { token: adminToken, method: 'PATCH', body: { status: 'published' } });
  const pubDup = await request(`/products/${dupProd.slug}`);
  assert.equal(pubDup.product.id, dupProd.id);

  const softArchiveRes = await request(`/admin/products/${product.id}`, { token: adminToken, method: 'DELETE' });
  assert.equal(softArchiveRes.archived, true, 'Product with orders must soft-archive instead of failing or deleting');
  await request(`/products/${product.slug}`, { status: 404 });
  console.log('PASS SQL migration idempotency, dynamic categories/attributes filtering, duplicate, status & safe soft-archive');

  // C. Strict Max 3 Reviews Per Customer Per Product + Concurrency Race + Edit + Fair Weighted Rating (Cases 1-8)
  const otherNewLogin = await request('/auth/login', { method: 'POST', body: { email: 'other@example.test', password: nextPass } });
  const otherTok = otherNewLogin.accessToken;

  // Customer A has 0 reviews on createdDynProd -> submit 3, verify 4th rejected
  const r1 = (await request(`/products/${createdDynProd.id}/reviews`, { token, method: 'POST', status: 201, body: { rating: 5, title: 'Sublime', comment: 'First wonderful drape review.' } })).review;
  const r2 = (await request(`/products/${createdDynProd.id}/reviews`, { token, method: 'POST', status: 201, body: { rating: 1, title: 'Note', comment: 'Second review checking rating averaging.' } })).review;
  const r3 = (await request(`/products/${createdDynProd.id}/reviews`, { token, method: 'POST', status: 201, body: { rating: 3, title: 'Balanced', comment: 'Third and final review slot.' } })).review;
  await request(`/products/${createdDynProd.id}/reviews`, { token, method: 'POST', status: 400, body: { rating: 4, comment: 'Fourth review must be blocked!' } });

  // Edit own review does NOT consume another slot
  const editedR2 = (await request(`/products/${createdDynProd.id}/reviews/${r2.id}`, { token, method: 'PUT', body: { rating: 1, title: 'Updated Note', comment: 'Edited second review without raising count.' } })).review;
  assert.equal(editedR2.isEdited, true);

  // Customer B also can submit on createdDynProd independently (Customer B = 5 stars -> mean A = (5+1+3)/3 = 3.0, Customer B = 5.0 -> fair avg = 4.0!)
  const rb1 = (await request(`/products/${createdDynProd.id}/reviews`, { token: otherTok, method: 'POST', status: 201, body: { rating: 5, title: 'Heirloom', comment: 'Customer B five star review.' } })).review;
  await request(`/admin/reviews/${r1.id}`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } });
  await request(`/admin/reviews/${r2.id}`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } });
  await request(`/admin/reviews/${r3.id}`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } });
  await request(`/admin/reviews/${rb1.id}`, { token: adminToken, method: 'PATCH', body: { status: 'approved' } });

  // Also test paginated reviews endpoint & Customer A usage metadata
  const revPage = await request(`/products/${createdDynProd.slug}/reviews?limit=3&page=1&sort=highest`, { token });
  assert.equal(revPage.myReviewUsage.count, 3);
  assert.equal(revPage.myReviewUsage.remaining, 0);
  assert.equal(revPage.ratingSummary.totalApproved, 4);
  assert.equal(revPage.ratingSummary.contributingCustomers, 2);
  assert.equal(revPage.ratingSummary.averageRating, 4, 'Fair customer-weighted avg of (3.0 and 5.0) must be 4.0, not naive 3.5!');
  assert.equal(revPage.reviews.length, 3);
  assert.ok(revPage.pagination.page < revPage.pagination.totalPages);

  // Concurrent 5 parallel review POST race on dupProd -> strictly 3 succeed!
  const raceResults = await Promise.all(
    [1, 2, 3, 4, 5].map(idx =>
      fetch(`${base}/products/${dupProd.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: 5, title: `Race ${idx}`, comment: `Concurrent silk review attempt #${idx}` }),
      }).then(r => r.status)
    )
  );
  const raceSuccessCount = raceResults.filter(s => s === 201).length;
  assert.equal(raceSuccessCount, 3, `Expected exactly 3 concurrent review inserts to succeed, got statuses: ${raceResults.join(',')}`);
  console.log('PASS strict 3-review limit, parallel race protection, inline edit, pagination & fair customer-weighted rating');

  // D. Dynamic Shipping Thresholds, Tamper Rejection, Order Snapshot Immutability, Announcement Coupling & Return Window (Cases 19-36)
  // Clean customer cart first
  await request('/cart/clear', { token, method: 'DELETE' });
  // createdDynProd sells for ₹2,499; below ₹2,500 default threshold -> ₹149 shipping
  await request('/cart/items', { token, method: 'POST', body: { productId: createdDynProd.id, quantity: 1 } });
  let calcBelow = (await request('/checkout/calculate', { token, method: 'POST', body: { deliveryMethod: 'Standard Delivery' } })).cart;
  assert.equal(calcBelow.subtotal, 2499);
  assert.equal(calcBelow.shippingFee, 149);
  assert.equal(calcBelow.freeShippingQualified, false);

  // Tampered expectedTotal must be rejected with HTTP 409!
  await request('/checkout/place-order', {
    token,
    method: 'POST',
    status: 409,
    body: { shippingAddress: address, paymentMethod: 'Cash on Delivery (COD)', expectedTotal: 2499 },
  });

  // Valid checkout at ₹2,499 + ₹149 shipping = ₹2,648 (saved into immutable order snapshot)
  const ordWithShip = (await request('/checkout/place-order', {
    token,
    method: 'POST',
    status: 201,
    body: { shippingAddress: address, paymentMethod: 'Cash on Delivery (COD)', expectedTotal: 2648 },
  })).order;
  assert.equal(Number(ordWithShip.shippingFee), 149);
  assert.equal(ordWithShip.freeShippingApplied, false);

  // Dynamic ₹2,500 product -> FREE shipping (₹0)
  const sf2500Prod = (await request('/admin/products', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      name: 'Exact Threshold Saree',
      sku: 'AS-SHIP-2500',
      categoryId: dynCat.id,
      regularPrice: 2500,
      sellingPrice: 2500,
      stockQuantity: 5,
      status: 'published',
      media: [{ imageUrl, mediaType: 'image' }],
    },
  })).product;
  await request('/cart/items', { token, method: 'POST', body: { productId: sf2500Prod.id, quantity: 1 } });
  const calcExact = (await request('/checkout/calculate', { token, method: 'POST', body: { deliveryMethod: 'Standard Delivery' } })).cart;
  assert.equal(calcExact.shippingFee, 0);
  assert.equal(calcExact.freeShippingQualified, true);

  // Update Shipping Threshold to ₹3,000 & Return Window to 14 days -> verifies Announcement Bar dynamic tokens!
  await request('/admin/shipping/settings', {
    token: adminToken,
    method: 'PUT',
    body: { freeShippingEnabled: true, freeShippingThreshold: 3000, standardShippingCharge: 175, returnPeriodDays: 14, returnsEnabled: true },
  });
  const calcAfterRaise = (await request('/checkout/calculate', { token, method: 'POST', body: { deliveryMethod: 'Standard Delivery' } })).cart;
  assert.equal(calcAfterRaise.shippingFee, 175, '₹2,500 cart must now incur updated ₹175 shipping under ₹3,000 threshold');

  const sfAfterShipEdit = await request('/content/storefront');
  assert.ok(sfAfterShipEdit.settings.announcementText.includes('3,000'), 'Announcement Bar must reflect updated ₹3,000 threshold');
  assert.ok(sfAfterShipEdit.settings.announcementText.includes('14 Days'), 'Announcement Bar must reflect updated 14 Days return policy');

  // Verify old order ordWithShip kept its immutable ₹149 shipping snapshot even after charge changed to ₹175!
  const oldOrdFetch = (await request(`/orders/${ordWithShip.orderNumber}`, { token })).order;
  assert.equal(oldOrdFetch.shippingFee, 149);

  // Coupon discount reducing below ₹3,000 removes Free Shipping when applyThresholdAfterDiscount = true!
  await request('/admin/coupons', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { code: 'SILK500', discountType: 'fixed', discountValue: 500, minOrderAmount: 2000, isActive: true },
  });
  await request('/cart/clear', { token, method: 'DELETE' });
  const sf3200Prod = (await request('/admin/products', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Threshold Coupon Saree', sku: 'AS-CPN-3200', categoryId: dynCat.id, regularPrice: 3200, sellingPrice: 3200, stockQuantity: 5, status: 'published', media: [{ imageUrl, mediaType: 'image' }] },
  })).product;
  await request('/cart/items', { token, method: 'POST', body: { productId: sf3200Prod.id, quantity: 1 } });
  const calcPreCpn = (await request('/checkout/calculate', { token, method: 'POST', body: { deliveryMethod: 'Standard Delivery' } })).cart;
  assert.equal(calcPreCpn.shippingFee, 0);
  await request('/cart/coupon', { token, method: 'POST', body: { code: 'SILK500' } });
  const calcWithCpn = (await request('/checkout/calculate', { token, method: 'POST', body: { deliveryMethod: 'Standard Delivery' } })).cart;
  assert.equal(calcWithCpn.subtotal, 3200);
  assert.equal(calcWithCpn.discountAmount, 500);
  assert.equal(calcWithCpn.shippingFee, 175, 'Discounted ₹2,700 is below ₹3,000 threshold so ₹175 shipping must apply');

  // Disable Free Shipping & Returns -> auto-hides free-shipping/return claims & blocks return API
  await request('/admin/shipping/settings', {
    token: adminToken,
    method: 'PUT',
    body: { freeShippingEnabled: false, standardShippingCharge: 199, returnsEnabled: false },
  });
  const sfDisabled = await request('/content/storefront');
  assert.ok(!sfDisabled.settings.announcementText.includes('Free Shipping on Orders'), 'Disabled Free Shipping announcement must auto-hide');
  assert.ok(!sfDisabled.settings.announcementText.includes('Easy Returns Within'), 'Disabled Returns announcement must auto-hide');
  await request('/returns', {
    token,
    method: 'POST',
    status: 400,
    body: { orderNumber: order.orderNumber, reason: 'Changed mind' },
  });

  // Re-enable sensible production defaults
  await request('/admin/shipping/settings', {
    token: adminToken,
    method: 'PUT',
    body: { freeShippingEnabled: true, freeShippingThreshold: 2500, standardShippingCharge: 149, returnsEnabled: true, returnPeriodDays: 7 },
  });
  console.log('PASS dynamic shipping math, coupon threshold recomputation, anti-tamper 409, immutable order snapshots, announcement coupling & return policy');

  // E. Visual Category Builder, Draft vs Publish Isolation, Live Storefront Preview & OR/AND Storefront Filters
  const bldCat = (await request('/admin/categories', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Temple Silk Edit', description: 'Builder flow collection', isActive: true, showOnHomepage: true, showInNavigation: true },
  })).category;

  const initBuilder = await request(`/admin/categories/${bldCat.id}/builder`, { token: adminToken });
  assert.equal(initBuilder.hasDraft, false);
  const fabricGrp = initBuilder.groups.find(g => g.slug === 'fabric');
  const colourGrp = initBuilder.groups.find(g => g.slug === 'colour');
  assert.ok(fabricGrp && colourGrp && dynGroup);

  // Prevent duplicate attribute connection on draft save
  await request(`/admin/categories/${bldCat.id}/builder-draft`, {
    token: adminToken,
    method: 'PUT',
    status: 400,
    body: {
      categoryMeta: initBuilder.effectiveConfig.categoryMeta,
      connections: [{ groupId: fabricGrp.id }, { groupId: fabricGrp.id }],
    },
  });

  // Save valid draft connecting [colourGrp (Filter ON), fabricGrp (Filter ON), dynGroup (Filter ON)] BEFORE publishing
  const allowedColourIds = colourGrp.values.slice(0, 2).map(v => v.id);
  await request(`/admin/categories/${bldCat.id}/builder-draft`, {
    token: adminToken,
    method: 'PUT',
    body: {
      categoryMeta: { ...initBuilder.effectiveConfig.categoryMeta, description: 'Draft Updated Story' },
      connections: [
        { groupId: colourGrp.id, isRequired: true, showInProduct: true, showInFilters: true, allowedValueIds: allowedColourIds },
        { groupId: fabricGrp.id, isRequired: true, showInProduct: true, showInFilters: true, allowedValueIds: null },
        { groupId: dynGroup.id, isRequired: false, showInProduct: true, showInFilters: true, allowedValueIds: null },
      ],
    },
  });

  // Live storefront MUST NOT see unpublished draft connections yet!
  const prodDraftP1 = (await request('/admin/products', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      name: 'Temple Crimson Silk Saree',
      sku: 'AS-BLD-01',
      categoryId: bldCat.id,
      fabricType: fabricGrp.values[0].value,
      color: colourGrp.values[0].value,
      regularPrice: 15000,
      sellingPrice: 12000,
      stockQuantity: 4,
      status: 'published',
      media: [{ imageUrl, mediaType: 'image' }],
      attributes: [
        { groupId: colourGrp.id, valueId: colourGrp.values[0].id, valueText: colourGrp.values[0].value },
        { groupId: fabricGrp.id, valueId: fabricGrp.values[0].id, valueText: fabricGrp.values[0].value },
        { groupId: dynGroup.id, valueId: dynVal.id, valueText: dynVal.value },
      ],
    },
  })).product;

  const prodDraftP2 = (await request('/admin/products', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      name: 'Temple Blush Silk Saree',
      sku: 'AS-BLD-02',
      categoryId: bldCat.id,
      fabricType: fabricGrp.values[0].value,
      color: colourGrp.values[1].value,
      regularPrice: 16000,
      sellingPrice: 13500,
      stockQuantity: 3,
      status: 'published',
      media: [{ imageUrl, mediaType: 'image' }],
      attributes: [
        { groupId: colourGrp.id, valueId: colourGrp.values[1].id, valueText: colourGrp.values[1].value },
        { groupId: fabricGrp.id, valueId: fabricGrp.values[0].id, valueText: fabricGrp.values[0].value },
      ],
    },
  })).product;

  // Test Live Storefront Preview immediately with unsaved draft connections + OR/AND filtering!
  const previewAll = await request('/admin/catalog/preview', {
    token: adminToken,
    method: 'POST',
    body: { categoryId: bldCat.id, connections: [
      { groupId: colourGrp.id, showInFilters: true, allowedValueIds: allowedColourIds },
      { groupId: fabricGrp.id, showInFilters: true, allowedValueIds: null },
      { groupId: dynGroup.id, showInFilters: true, allowedValueIds: null },
    ], filters: {} },
  });
  assert.equal(previewAll.totalMatching, 2);
  assert.equal(previewAll.filterSections[0].slug, 'colour', 'Preview filters must match draft order!');
  assert.ok(previewAll.filterSections[0].values.length <= 2, 'Preview filters must restrict allowedValueIds');

  // Test OR within Colour + AND across custom attribute in preview
  const previewOrColour = await request('/admin/catalog/preview', {
    token: adminToken,
    method: 'POST',
    body: {
      categoryId: bldCat.id,
      filters: { [colourGrp.slug]: [colourGrp.values[0].slug, colourGrp.values[1].slug] },
    },
  });
  assert.equal(previewOrColour.totalMatching, 2, 'OR logic within same attribute group must match both');
  const previewAndAttr = await request('/admin/catalog/preview', {
    token: adminToken,
    method: 'POST',
    body: {
      categoryId: bldCat.id,
      filters: { [colourGrp.slug]: [colourGrp.values[0].slug], [dynGroup.slug]: [dynVal.slug] },
    },
  });
  assert.equal(previewAndAttr.totalMatching, 1, 'AND logic across different groups must narrow to matching product');

  // Publish builder -> reflects live on storefront /products?category=temple-silk-edit
  const pubBld = await request(`/admin/categories/${bldCat.id}/publish`, { token: adminToken, method: 'POST', body: {} });
  assert.equal(pubBld.category.description, 'Draft Updated Story');

  const liveCatProds = await request(`/products?category=${bldCat.slug}`);
  assert.equal(liveCatProds.products.length, 2);
  assert.equal(liveCatProds.facets.attributeGroups[0].slug, 'colour', 'Published category filter order must reflect live');

  // Test storefront OR-within-colour + AND-across-attr filtering on live /products endpoint
  const liveOrRes = await request(`/products?category=${bldCat.slug}&attr=${colourGrp.slug}:${colourGrp.values[0].slug},${colourGrp.slug}:${colourGrp.values[1].slug}`);
  assert.equal(liveOrRes.products.length, 2);
  const liveAndRes = await request(`/products?category=${bldCat.slug}&attr=${colourGrp.slug}:${colourGrp.values[0].slug},${dynGroup.slug}:${dynVal.slug}`);
  assert.equal(liveAndRes.products.length, 1);
  assert.equal(liveAndRes.products[0].id, prodDraftP1.id);

  // Duplicate category + safe delete attribute protection (409 unless confirm=true)
  const dupCat = (await request(`/admin/categories/${bldCat.id}/duplicate`, { token: adminToken, method: 'POST', status: 201 })).category;
  assert.equal(dupCat.isActive, false);
  await request(`/admin/attributes/groups/${dynGroup.id}`, { token: adminToken, method: 'DELETE', status: 409 });
  await request(`/admin/attributes/groups/${dynGroup.id}?confirm=true`, { token: adminToken, method: 'DELETE' });

  console.log('PASS Visual Category Builder, Draft vs Publish isolation, Live Preview, OR/AND Dynamic Filters & Duplicate/Safe Delete');

  // F. Rebuilt Hierarchical Workspace, Inheritance, Circular Guard, Preview Isolation, Bulk Products & Reconciliation
  const wsInit = await request('/admin/catalog/workspace', { token: adminToken });
  assert.ok(Array.isArray(wsInit.nodes) && wsInit.groups.some((g) => g.slug === 'saree-length' && g.inputType), 'Workspace must return nodes and new default attribute groups');

  const rootWsCat = (await request('/admin/categories/draft', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Heritage Looms', description: 'Root category on canvas', canvasX: 100, canvasY: 120 },
  })).category;
  const subWsCat = (await request('/admin/categories/draft', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Pure Zari Kanjeevaram', parentId: rootWsCat.id, canvasX: 420, canvasY: 120 },
  })).category;
  const nestedWsCat = (await request('/admin/categories/draft', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Bridal Korvai Edit', parentId: subWsCat.id, canvasX: 740, canvasY: 120 },
  })).category;
  assert.equal(rootWsCat.isPublished, false);

  // Public /categories must NOT leak unpublished drafts; previewDraft=1 with admin token MUST see them
  const pubCatsBefore = await request('/categories');
  assert.ok(!pubCatsBefore.categories.some((c) => c.id === rootWsCat.id), 'Public storefront must not expose unpublished draft category');
  const prevCatsBefore = await request('/categories?previewDraft=1', { token: adminToken });
  assert.ok(prevCatsBefore.categories.some((c) => c.id === rootWsCat.id), 'Authenticated admin previewDraft=1 must see draft category');

  // Guard circular parent relationship (setting root.parentId = nested.id must return 400)
  await request('/admin/catalog/workspace/draft', {
    token: adminToken,
    method: 'PUT',
    status: 400,
    body: {
      nodes: [
        { id: rootWsCat.id, name: rootWsCat.name, parentId: nestedWsCat.id, connections: [] },
      ],
    },
  });

  // Save valid workspace draft: connect fabric & colour to Root, override/hide colour on Nested
  const lengthGrp = wsInit.groups.find((g) => g.slug === 'saree-length');
  assert.ok(lengthGrp);
  await request('/admin/catalog/workspace/draft', {
    token: adminToken,
    method: 'PUT',
    body: {
      nodes: [
        {
          id: rootWsCat.id,
          name: rootWsCat.name,
          slug: rootWsCat.slug,
          parentId: null,
          canvasX: 100,
          canvasY: 120,
          connections: [
            { groupId: fabricGrp.id, isRequired: true, showInProduct: true, showInFilters: true, displayOrder: 1 },
            { groupId: lengthGrp.id, isRequired: false, showInProduct: true, showInFilters: true, displayOrder: 2 },
          ],
        },
        {
          id: subWsCat.id,
          name: subWsCat.name,
          slug: subWsCat.slug,
          parentId: rootWsCat.id,
          canvasX: 420,
          canvasY: 120,
          connections: [],
        },
        {
          id: nestedWsCat.id,
          name: nestedWsCat.name,
          slug: nestedWsCat.slug,
          parentId: subWsCat.id,
          canvasX: 740,
          canvasY: 120,
          connections: [
            { groupId: lengthGrp.id, isOverride: true, isInheritedDisabled: true, showInProduct: false, showInFilters: false, displayOrder: 1 },
          ],
        },
      ],
    },
  });

  // Verify Subcategory inherits both Fabric & Saree Length from Root, while Nested hides Saree Length
  const subEff = await request(`/admin/categories/${subWsCat.id}/effective-attributes?draft=true`, { token: adminToken });
  assert.ok(subEff.attributes.some((a) => a.group.id === fabricGrp.id && a.inheritedFromName === rootWsCat.name), 'Subcategory must inherit Fabric from parent');
  assert.ok(subEff.attributes.some((a) => a.group.id === lengthGrp.id), 'Subcategory must inherit Saree Length from parent');

  const nestedEff = await request(`/admin/categories/${nestedWsCat.id}/effective-attributes?draft=true`, { token: adminToken });
  assert.ok(nestedEff.attributes.some((a) => a.group.id === fabricGrp.id), 'Nested subcategory still inherits Fabric');
  assert.ok(!nestedEff.attributes.some((a) => a.group.id === lengthGrp.id), 'Nested subcategory override must hide Saree Length');

  // Publish entire workspace hierarchy & attribute connections
  const pubWs = await request('/admin/catalog/workspace/publish', { token: adminToken, method: 'POST', body: {} });
  assert.ok(pubWs.publishedCount >= 3);

  // Create product inside Nested subcategory with 2 variants & multiple images, test Bulk unpublish/publish + descendant lookup
  const nestedProd = (await request('/admin/products', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      name: 'Korvai Temple Gold Saree',
      sku: 'AS-KOR-01',
      categoryId: nestedWsCat.id,
      fabricType: fabricGrp.values[0].value,
      color: colourGrp.values[0].value,
      regularPrice: 28000,
      sellingPrice: 24500,
      stockQuantity: 6,
      status: 'published',
      media: [
        { imageUrl, mediaType: 'image' },
        { imageUrl, mediaType: 'image' },
      ],
      variants: [
        { sku: 'AS-KOR-01-55', sareeLength: '5.5m', blouseOption: 'With Unstitched Blouse', priceDelta: 0, stockQuantity: 4 },
        { sku: 'AS-KOR-01-62', sareeLength: '6.2m', blouseOption: 'With Running Blouse', priceDelta: 500, stockQuantity: 2 },
      ],
      attributes: [
        { groupId: fabricGrp.id, valueId: fabricGrp.values[0].id, valueText: fabricGrp.values[0].value },
      ],
    },
  })).product;

  // Bulk unpublish -> hidden from public root category query -> bulk publish -> visible under Root descendant query!
  await request('/admin/products/bulk', {
    token: adminToken,
    method: 'POST',
    body: { productIds: [nestedProd.id], action: 'unpublish' },
  });
  const rootLiveHidden = await request(`/products?category=${rootWsCat.slug}`);
  assert.equal(rootLiveHidden.products.length, 0, 'Unpublished nested product must stay hidden');

  await request('/admin/products/bulk', {
    token: adminToken,
    method: 'POST',
    body: { productIds: [nestedProd.id], action: 'publish' },
  });
  const rootLiveVisible = await request(`/products?category=${rootWsCat.slug}`);
  assert.equal(rootLiveVisible.products.length, 1, 'Root category query must match descendant subcategory products');
  assert.equal(rootLiveVisible.products[0].id, nestedProd.id);

  // Verify Collection (subcategoryName) persistence & Tree Reorder/Reparent with cycle guard
  await request(`/admin/products/${nestedProd.id}`, {
    token: adminToken,
    method: 'PUT',
    body: { subcategoryName: 'Royal Bridal Trousseau' },
  });
  const updatedNestedProd = (await request(`/products/${nestedProd.slug}`)).product;
  assert.equal(updatedNestedProd.subcategoryName, 'Royal Bridal Trousseau');

  await request(`/admin/categories/${rootWsCat.id}/hierarchy`, {
    token: adminToken,
    method: 'PATCH',
    status: 400,
    body: { parentId: nestedWsCat.id },
  });

  await request(`/admin/categories/${nestedWsCat.id}/hierarchy`, {
    token: adminToken,
    method: 'PATCH',
    body: { parentId: rootWsCat.id, displayOrder: 0 },
  });
  const wsAfterMove = await request('/admin/catalog/workspace', { token: adminToken });
  const updatedRootNode = wsAfterMove.nodes.find((n) => n.id === rootWsCat.id);
  assert.equal(updatedRootNode.subcategoryCount, 2, 'Moving nested subcategory under Root must increment subcategoryCount to 2');

  // Verify Category Create with bannerUrl + auto-disambiguated slug + Product Create using uploaded media
  const catBannerRes = (await request('/admin/categories', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: {
      name: 'Festive Bridal Silk',
      imageUrl,
      bannerUrl: imageUrl,
      description: 'Category with uploaded banner',
    },
  })).category;
  assert.equal(catBannerRes.bannerUrl, imageUrl);
  const dupNamedCat = (await request('/admin/categories', {
    token: adminToken,
    method: 'POST',
    status: 201,
    body: { name: 'Festive Bridal Silk', imageUrl },
  })).category;
  assert.notEqual(dupNamedCat.slug, catBannerRes.slug);

  // Verify Legacy Reconciliation endpoint loads cleanly
  const recCheck = await request('/admin/catalog/reconcile', { token: adminToken });
  assert.ok(Array.isArray(recCheck.unmatched) && Array.isArray(recCheck.groups));

  console.log('PASS Rebuilt Hierarchy Workspace, Inheritance, Circular Guard, Preview Isolation, Variants/Bulk & Descendant Filters');
  console.log('All integration checks passed.');
} finally {
  app.kill(); await once(app, 'exit').catch(() => {}); smtp.close();
  const root = path.resolve('.local-data') + path.sep;
  if (testDir.startsWith(root) && path.basename(testDir).startsWith('integration-')) await fs.rm(testDir, { recursive: true, force: true });
}
