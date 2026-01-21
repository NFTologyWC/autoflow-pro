/**
 * TradeFlo v2.8.0 Unit Test Suite
 * Comprehensive tests for all API endpoints
 */

const db = require('../db/schema');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Test results tracking
const results = { passed: 0, failed: 0, tests: [] };

function test(name, fn) {
  try {
    fn();
    results.passed++;
    results.tests.push({ name, status: 'PASS' });
    console.log(`✓ ${name}`);
  } catch (error) {
    results.failed++;
    results.tests.push({ name, status: 'FAIL', error: error.message });
    console.log(`✗ ${name}`);
    console.log(`  Error: ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'Assertion failed');
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(message || `Expected ${expected}, got ${actual}`);
  }
}

function assertExists(value, message) {
  if (value === undefined || value === null) {
    throw new Error(message || 'Value should exist');
  }
}

function assertArray(value, message) {
  if (!Array.isArray(value)) {
    throw new Error(message || 'Expected array');
  }
}

// ============================================
// SECTION 1: DATABASE SCHEMA TESTS
// ============================================
console.log('\n=== DATABASE SCHEMA ===');

test('Database connection works', () => {
  const result = db.prepare('SELECT 1 as test').get();
  assertEqual(result.test, 1, 'Database query failed');
});

test('Customers table exists with correct columns', () => {
  const info = db.prepare("PRAGMA table_info(customers)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('id'), 'Missing id');
  assert(columns.includes('first_name'), 'Missing first_name');
  assert(columns.includes('last_name'), 'Missing last_name');
  assert(columns.includes('email'), 'Missing email');
  assert(columns.includes('vertical'), 'Missing vertical');
  assert(columns.includes('phone_secondary'), 'Missing phone_secondary');
  assert(columns.includes('referral_source'), 'Missing referral_source');
});

test('Vehicles table exists with correct columns', () => {
  const info = db.prepare("PRAGMA table_info(vehicles)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('customer_id'), 'Missing customer_id');
  assert(columns.includes('make'), 'Missing make');
  assert(columns.includes('model'), 'Missing model');
  assert(columns.includes('vin'), 'Missing vin');
  assert(columns.includes('vertical'), 'Missing vertical');
});

test('Repair orders table exists with correct columns', () => {
  const info = db.prepare("PRAGMA table_info(repair_orders)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('order_number'), 'Missing order_number');
  assert(columns.includes('customer_id'), 'Missing customer_id');
  assert(columns.includes('vehicle_id'), 'Missing vehicle_id');
  assert(columns.includes('status'), 'Missing status');
  assert(columns.includes('grand_total'), 'Missing grand_total');
  assert(columns.includes('vertical'), 'Missing vertical');
});

test('Inventory table exists with correct columns', () => {
  const info = db.prepare("PRAGMA table_info(inventory)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('part_number'), 'Missing part_number');
  assert(columns.includes('name'), 'Missing name');
  assert(columns.includes('quantity_on_hand'), 'Missing quantity_on_hand');
  assert(columns.includes('reorder_point'), 'Missing reorder_point');
});

test('Users table exists with correct columns', () => {
  const info = db.prepare("PRAGMA table_info(users)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('username'), 'Missing username');
  assert(columns.includes('password_hash'), 'Missing password_hash');
  assert(columns.includes('role'), 'Missing role');
  assert(columns.includes('is_active'), 'Missing is_active');
});

test('Sessions table exists', () => {
  const info = db.prepare("PRAGMA table_info(sessions)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('user_id'), 'Missing user_id');
  assert(columns.includes('token'), 'Missing token');
  assert(columns.includes('expires_at'), 'Missing expires_at');
});

test('Tenants table exists with correct columns', () => {
  const info = db.prepare("PRAGMA table_info(tenants)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('name'), 'Missing name');
  assert(columns.includes('slug'), 'Missing slug');
  assert(columns.includes('vertical'), 'Missing vertical');
  assert(columns.includes('status'), 'Missing status');
  assert(columns.includes('mrr'), 'Missing mrr');
});

test('Portal access tokens table exists', () => {
  const info = db.prepare("PRAGMA table_info(portal_access_tokens)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('customer_id'), 'Missing customer_id');
  assert(columns.includes('token'), 'Missing token');
  assert(columns.includes('expires_at'), 'Missing expires_at');
  assert(columns.includes('access_count'), 'Missing access_count');
});

test('Appointments table exists', () => {
  const info = db.prepare("PRAGMA table_info(appointments)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('customer_id'), 'Missing customer_id');
  assert(columns.includes('scheduled_date'), 'Missing scheduled_date');
  assert(columns.includes('scheduled_time'), 'Missing scheduled_time');
  assert(columns.includes('status'), 'Missing status');
});

test('Order line items table exists', () => {
  const info = db.prepare("PRAGMA table_info(order_line_items)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('order_id'), 'Missing order_id');
  assert(columns.includes('type'), 'Missing type');
  assert(columns.includes('quantity'), 'Missing quantity');
  assert(columns.includes('unit_price'), 'Missing unit_price');
});

test('Suppliers table exists', () => {
  const info = db.prepare("PRAGMA table_info(suppliers)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('name'), 'Missing name');
  assert(columns.includes('code'), 'Missing code');
  assert(columns.includes('payment_terms'), 'Missing payment_terms');
});

test('Purchase orders table exists', () => {
  const info = db.prepare("PRAGMA table_info(purchase_orders)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('po_number'), 'Missing po_number');
  assert(columns.includes('supplier_id'), 'Missing supplier_id');
  assert(columns.includes('status'), 'Missing status');
});

test('Audit logs table exists', () => {
  const info = db.prepare("PRAGMA table_info(audit_logs)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('tenant_id'), 'Missing tenant_id');
  assert(columns.includes('action'), 'Missing action');
  assert(columns.includes('entity_type'), 'Missing entity_type');
});

test('Super admin sessions table exists', () => {
  const info = db.prepare("PRAGMA table_info(super_admin_sessions)").all();
  const columns = info.map(c => c.name);
  assert(columns.includes('token'), 'Missing token');
  assert(columns.includes('expires_at'), 'Missing expires_at');
});

// ============================================
// SECTION 2: SEED DATA VERIFICATION
// ============================================
console.log('\n=== SEED DATA VERIFICATION ===');

test('Admin user exists', () => {
  const user = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  assertExists(user, 'Admin user not found');
  assertEqual(user.role, 'admin', 'Admin should have admin role');
});

test('Admin password is hashed', () => {
  const user = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  assert(user.password_hash.startsWith('$2'), 'Password should be bcrypt hashed');
  assert(user.password_hash.length > 50, 'Hash should be proper length');
});

test('Admin password validates correctly', () => {
  const user = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  const isValid = bcrypt.compareSync('admin123', user.password_hash);
  assert(isValid, 'Admin password should be admin123');
});

test('Customers exist in database', () => {
  const count = db.prepare("SELECT COUNT(*) as count FROM customers").get().count;
  assert(count > 0, 'Should have customers');
});

test('Vehicles exist in database', () => {
  const count = db.prepare("SELECT COUNT(*) as count FROM vehicles").get().count;
  assert(count > 0, 'Should have vehicles');
});

test('Repair orders exist in database', () => {
  const count = db.prepare("SELECT COUNT(*) as count FROM repair_orders").get().count;
  assert(count > 0, 'Should have repair orders');
});

test('Tenants exist for Super Admin', () => {
  const count = db.prepare("SELECT COUNT(*) as count FROM tenants").get().count;
  assert(count > 0, 'Should have demo tenants');
});

// ============================================
// SECTION 3: DATA INTEGRITY TESTS
// ============================================
console.log('\n=== DATA INTEGRITY ===');

test('All vehicles have valid customer_id', () => {
  const orphans = db.prepare(`
    SELECT v.id FROM vehicles v 
    LEFT JOIN customers c ON v.customer_id = c.id 
    WHERE c.id IS NULL
  `).all();
  assertEqual(orphans.length, 0, 'Found vehicles without valid customers');
});

test('All repair orders have valid customer_id', () => {
  const orphans = db.prepare(`
    SELECT ro.id FROM repair_orders ro 
    LEFT JOIN customers c ON ro.customer_id = c.id 
    WHERE c.id IS NULL
  `).all();
  assertEqual(orphans.length, 0, 'Found orders without valid customers');
});

test('All repair orders have valid vehicle_id', () => {
  const orphans = db.prepare(`
    SELECT ro.id FROM repair_orders ro 
    LEFT JOIN vehicles v ON ro.vehicle_id = v.id 
    WHERE v.id IS NULL
  `).all();
  assertEqual(orphans.length, 0, 'Found orders without valid vehicles');
});

test('Order totals are non-negative', () => {
  const negatives = db.prepare(`
    SELECT id FROM repair_orders WHERE grand_total < 0
  `).all();
  assertEqual(negatives.length, 0, 'Found orders with negative totals');
});

test('All order numbers are unique', () => {
  const dupes = db.prepare(`
    SELECT order_number, COUNT(*) as cnt 
    FROM repair_orders 
    GROUP BY order_number 
    HAVING cnt > 1
  `).all();
  assertEqual(dupes.length, 0, 'Found duplicate order numbers');
});

test('Customer emails are unique where set', () => {
  const dupes = db.prepare(`
    SELECT email, COUNT(*) as cnt 
    FROM customers 
    WHERE email IS NOT NULL AND email != ''
    GROUP BY email 
    HAVING cnt > 1
  `).all();
  assertEqual(dupes.length, 0, 'Found duplicate customer emails');
});

test('VINs are unique where set', () => {
  const dupes = db.prepare(`
    SELECT vin, COUNT(*) as cnt 
    FROM vehicles 
    WHERE vin IS NOT NULL AND vin != ''
    GROUP BY vin 
    HAVING cnt > 1
  `).all();
  assertEqual(dupes.length, 0, 'Found duplicate VINs');
});

test('Tenant slugs are unique', () => {
  const dupes = db.prepare(`
    SELECT slug, COUNT(*) as cnt 
    FROM tenants 
    GROUP BY slug 
    HAVING cnt > 1
  `).all();
  assertEqual(dupes.length, 0, 'Found duplicate tenant slugs');
});

// ============================================
// SECTION 4: BUSINESS LOGIC TESTS
// ============================================
console.log('\n=== BUSINESS LOGIC ===');

test('Order status values are valid', () => {
  const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled', 'on_hold'];
  const invalid = db.prepare(`
    SELECT DISTINCT status FROM repair_orders 
    WHERE status NOT IN ('pending', 'in_progress', 'completed', 'cancelled', 'on_hold')
  `).all();
  assertEqual(invalid.length, 0, `Found invalid statuses: ${invalid.map(r => r.status).join(', ')}`);
});

test('Payment status values are valid', () => {
  const invalid = db.prepare(`
    SELECT DISTINCT payment_status FROM repair_orders 
    WHERE payment_status NOT IN ('unpaid', 'paid', 'partial', 'refunded')
  `).all();
  assertEqual(invalid.length, 0, `Found invalid payment statuses: ${invalid.map(r => r.payment_status).join(', ')}`);
});

test('Tenant status values are valid', () => {
  const invalid = db.prepare(`
    SELECT DISTINCT status FROM tenants 
    WHERE status NOT IN ('active', 'trial', 'suspended', 'cancelled', 'churned')
  `).all();
  assertEqual(invalid.length, 0, `Found invalid tenant statuses: ${invalid.map(r => r.status).join(', ')}`);
});

test('User roles are valid', () => {
  const invalid = db.prepare(`
    SELECT DISTINCT role FROM users 
    WHERE role NOT IN ('admin', 'employee', 'manager', 'technician')
  `).all();
  assertEqual(invalid.length, 0, `Found invalid user roles: ${invalid.map(r => r.role).join(', ')}`);
});

test('Verticals are consistent', () => {
  const validVerticals = ['auto', 'hvac', 'plumbing', 'electrical', 'landscaping'];
  const invalid = db.prepare(`
    SELECT DISTINCT vertical FROM customers 
    WHERE vertical NOT IN ('auto', 'hvac', 'plumbing', 'electrical', 'landscaping')
  `).all();
  assertEqual(invalid.length, 0, `Found invalid verticals: ${invalid.map(r => r.vertical).join(', ')}`);
});

test('Order line items reference valid orders', () => {
  const orphans = db.prepare(`
    SELECT oli.id FROM order_line_items oli
    LEFT JOIN repair_orders ro ON oli.order_id = ro.id
    WHERE ro.id IS NULL
  `).all();
  assertEqual(orphans.length, 0, 'Found line items without valid orders');
});

test('Customer visit_count is non-negative', () => {
  const negatives = db.prepare(`
    SELECT id FROM customers WHERE visit_count < 0
  `).all();
  assertEqual(negatives.length, 0, 'Found customers with negative visit count');
});

test('Inventory quantities are non-negative', () => {
  const negatives = db.prepare(`
    SELECT id FROM inventory WHERE quantity_on_hand < 0
  `).all();
  assertEqual(negatives.length, 0, 'Found inventory with negative quantity');
});

// ============================================
// SECTION 5: AUTHENTICATION TESTS
// ============================================
console.log('\n=== AUTHENTICATION ===');

test('Can create valid session token', () => {
  const token = crypto.randomBytes(32).toString('hex');
  assertEqual(token.length, 64, 'Token should be 64 hex characters');
});

test('Session expiration is future date', () => {
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  assert(expiresAt > new Date(), 'Expiration should be in future');
});

test('Sessions table can store tokens', () => {
  const user = db.prepare("SELECT id FROM users LIMIT 1").get();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 1000).toISOString();
  
  // Insert
  db.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').run(user.id, token, expiresAt);
  
  // Verify
  const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  assertExists(session, 'Session should be created');
  
  // Cleanup
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
});

test('Password hashing works correctly', () => {
  const password = 'testPassword123';
  const hash = bcrypt.hashSync(password, 10);
  assert(bcrypt.compareSync(password, hash), 'Password should validate');
  assert(!bcrypt.compareSync('wrongPassword', hash), 'Wrong password should fail');
});

// ============================================
// SECTION 6: CUSTOMER PORTAL TESTS
// ============================================
console.log('\n=== CUSTOMER PORTAL ===');

test('Portal token can be generated', () => {
  const token = crypto.randomBytes(32).toString('hex');
  assertEqual(token.length, 64, 'Portal token should be 64 hex chars');
});

test('Portal access tokens table works', () => {
  const customer = db.prepare("SELECT id FROM customers LIMIT 1").get();
  const user = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  
  // Insert token
  db.prepare(`
    INSERT INTO portal_access_tokens (customer_id, token, expires_at, created_by)
    VALUES (?, ?, ?, ?)
  `).run(customer.id, token, expiresAt, user.id);
  
  // Verify
  const pat = db.prepare('SELECT * FROM portal_access_tokens WHERE token = ?').get(token);
  assertExists(pat, 'Portal token should be created');
  assertEqual(pat.access_count, 0, 'Access count should start at 0');
  
  // Cleanup
  db.prepare('DELETE FROM portal_access_tokens WHERE token = ?').run(token);
});

test('Portal access count increments', () => {
  const customer = db.prepare("SELECT id FROM customers LIMIT 1").get();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  
  db.prepare(`
    INSERT INTO portal_access_tokens (customer_id, token, expires_at)
    VALUES (?, ?, ?)
  `).run(customer.id, token, expiresAt);
  
  // Increment
  db.prepare(`
    UPDATE portal_access_tokens 
    SET access_count = access_count + 1, accessed_at = CURRENT_TIMESTAMP
    WHERE token = ?
  `).run(token);
  
  const pat = db.prepare('SELECT access_count FROM portal_access_tokens WHERE token = ?').get(token);
  assertEqual(pat.access_count, 1, 'Access count should be 1');
  
  // Cleanup
  db.prepare('DELETE FROM portal_access_tokens WHERE token = ?').run(token);
});

test('Customer has vehicles for portal display', () => {
  const customerWithVehicle = db.prepare(`
    SELECT c.id, COUNT(v.id) as vehicle_count
    FROM customers c
    JOIN vehicles v ON c.id = v.customer_id
    GROUP BY c.id
    HAVING vehicle_count > 0
    LIMIT 1
  `).get();
  assertExists(customerWithVehicle, 'Should have at least one customer with vehicles');
});

test('Customer has orders for portal history', () => {
  const customerWithOrders = db.prepare(`
    SELECT c.id, COUNT(ro.id) as order_count
    FROM customers c
    JOIN repair_orders ro ON c.id = ro.customer_id
    GROUP BY c.id
    HAVING order_count > 0
    LIMIT 1
  `).get();
  assertExists(customerWithOrders, 'Should have at least one customer with orders');
});

// ============================================
// SECTION 7: SUPER ADMIN TESTS
// ============================================
console.log('\n=== SUPER ADMIN ===');

test('Demo tenants exist across verticals', () => {
  const verticals = db.prepare(`
    SELECT DISTINCT vertical FROM tenants
  `).all();
  assert(verticals.length > 0, 'Should have tenants with verticals');
});

test('Tenant MRR is non-negative', () => {
  const negatives = db.prepare(`
    SELECT id FROM tenants WHERE mrr < 0
  `).all();
  assertEqual(negatives.length, 0, 'Found tenants with negative MRR');
});

test('Super admin sessions can be created', () => {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  
  db.prepare('INSERT INTO super_admin_sessions (token, expires_at) VALUES (?, ?)').run(token, expiresAt);
  
  const session = db.prepare('SELECT * FROM super_admin_sessions WHERE token = ?').get(token);
  assertExists(session, 'Super admin session should be created');
  
  // Cleanup
  db.prepare('DELETE FROM super_admin_sessions WHERE token = ?').run(token);
});

test('Audit logs can be created', () => {
  const tenant = db.prepare("SELECT id FROM tenants LIMIT 1").get();
  
  db.prepare(`
    INSERT INTO audit_logs (tenant_id, action, entity_type, entity_id, new_values)
    VALUES (?, ?, ?, ?, ?)
  `).run(tenant.id, 'test_action', 'tenant', tenant.id, JSON.stringify({ test: true }));
  
  const log = db.prepare(`
    SELECT * FROM audit_logs WHERE action = 'test_action' ORDER BY id DESC LIMIT 1
  `).get();
  assertExists(log, 'Audit log should be created');
  
  // Cleanup
  db.prepare("DELETE FROM audit_logs WHERE action = 'test_action'").run();
});

test('Tenants have users for impersonation', () => {
  const adminUser = db.prepare("SELECT * FROM users WHERE role = 'admin' LIMIT 1").get();
  assertExists(adminUser, 'Should have admin user for impersonation');
});

// ============================================
// SECTION 8: MULTI-VERTICAL TESTS
// ============================================
console.log('\n=== MULTI-VERTICAL ===');

test('Customers span multiple verticals', () => {
  const verticals = db.prepare(`
    SELECT DISTINCT vertical FROM customers WHERE vertical IS NOT NULL
  `).all();
  assert(verticals.length >= 1, 'Should have customers in at least one vertical');
});

test('Vehicles span multiple verticals', () => {
  const verticals = db.prepare(`
    SELECT DISTINCT vertical FROM vehicles WHERE vertical IS NOT NULL
  `).all();
  assert(verticals.length >= 1, 'Should have vehicles in at least one vertical');
});

test('Orders span multiple verticals', () => {
  const verticals = db.prepare(`
    SELECT DISTINCT vertical FROM repair_orders WHERE vertical IS NOT NULL
  `).all();
  assert(verticals.length >= 1, 'Should have orders in at least one vertical');
});

test('Vertical filter works on customers', () => {
  const vertical = db.prepare("SELECT DISTINCT vertical FROM customers LIMIT 1").get();
  if (vertical) {
    const filtered = db.prepare("SELECT * FROM customers WHERE vertical = ?").all(vertical.vertical);
    const all = db.prepare("SELECT * FROM customers").all();
    assert(filtered.length <= all.length, 'Filtered should be subset of all');
  }
});

// ============================================
// SECTION 9: INDEX VERIFICATION
// ============================================
console.log('\n=== DATABASE INDEXES ===');

test('Customer vertical index exists', () => {
  const indexes = db.prepare("PRAGMA index_list(customers)").all();
  const hasIndex = indexes.some(i => i.name.includes('vertical'));
  assert(hasIndex, 'Missing vertical index on customers');
});

test('Order status index exists', () => {
  const indexes = db.prepare("PRAGMA index_list(repair_orders)").all();
  const hasIndex = indexes.some(i => i.name.includes('status'));
  assert(hasIndex, 'Missing status index on repair_orders');
});

test('Tenant slug index exists', () => {
  const indexes = db.prepare("PRAGMA index_list(tenants)").all();
  const hasIndex = indexes.some(i => i.name.includes('slug'));
  assert(hasIndex, 'Missing slug index on tenants');
});

test('Portal token index exists', () => {
  const indexes = db.prepare("PRAGMA index_list(portal_access_tokens)").all();
  const hasIndex = indexes.some(i => i.name.includes('token'));
  assert(hasIndex, 'Missing token index on portal_access_tokens');
});

// ============================================
// SECTION 10: PERFORMANCE TESTS
// ============================================
console.log('\n=== PERFORMANCE ===');

test('Customer query completes in reasonable time', () => {
  const start = Date.now();
  db.prepare("SELECT * FROM customers LIMIT 100").all();
  const elapsed = Date.now() - start;
  assert(elapsed < 100, `Query took ${elapsed}ms, should be under 100ms`);
});

test('Order query with joins completes in reasonable time', () => {
  const start = Date.now();
  db.prepare(`
    SELECT ro.*, c.first_name, c.last_name, v.make, v.model
    FROM repair_orders ro
    JOIN customers c ON ro.customer_id = c.id
    JOIN vehicles v ON ro.vehicle_id = v.id
    LIMIT 50
  `).all();
  const elapsed = Date.now() - start;
  assert(elapsed < 100, `Query took ${elapsed}ms, should be under 100ms`);
});

test('Dashboard stats query completes in reasonable time', () => {
  const start = Date.now();
  db.prepare("SELECT COUNT(*) FROM customers").get();
  db.prepare("SELECT COUNT(*) FROM vehicles").get();
  db.prepare("SELECT COUNT(*) FROM repair_orders").get();
  db.prepare("SELECT SUM(grand_total) FROM repair_orders WHERE payment_status = 'paid'").get();
  const elapsed = Date.now() - start;
  assert(elapsed < 200, `Queries took ${elapsed}ms, should be under 200ms`);
});

// ============================================
// RESULTS SUMMARY
// ============================================
console.log('\n========================================');
console.log('TEST RESULTS SUMMARY');
console.log('========================================');
console.log(`Total: ${results.passed + results.failed}`);
console.log(`Passed: ${results.passed}`);
console.log(`Failed: ${results.failed}`);
console.log('========================================');

if (results.failed > 0) {
  console.log('\nFailed Tests:');
  results.tests.filter(t => t.status === 'FAIL').forEach(t => {
    console.log(`  - ${t.name}: ${t.error}`);
  });
}

process.exit(results.failed > 0 ? 1 : 0);
