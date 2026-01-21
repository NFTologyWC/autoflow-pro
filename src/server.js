const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./db/schema');

// Run seed on startup (seed.js handles its own check for existing data)
require('./db/seed');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ============ AUTH MIDDLEWARE ============
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  const token = authHeader.substring(7);
  const session = db.prepare(`
    SELECT s.*, u.id as user_id, u.username, u.role, u.first_name, u.last_name, u.email
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ? AND s.expires_at > datetime('now') AND u.is_active = 1
  `).get(token);
  
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  
  req.user = {
    id: session.user_id,
    username: session.username,
    role: session.role,
    first_name: session.first_name,
    last_name: session.last_name,
    email: session.email
  };
  next();
};

const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

// Optional auth - populates req.user if token provided but doesn't require it
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const session = db.prepare(`
      SELECT s.*, u.id as user_id, u.username, u.role, u.first_name, u.last_name
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token = ? AND s.expires_at > datetime('now') AND u.is_active = 1
    `).get(token);
    
    if (session) {
      req.user = {
        id: session.user_id,
        username: session.username,
        role: session.role,
        first_name: session.first_name,
        last_name: session.last_name
      };
    }
  }
  next();
};

// ============ AUTH ENDPOINTS ============
app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;
    
    const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    
    const validPassword = bcrypt.compareSync(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    
    // Generate session token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours
    
    db.prepare('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)').run(user.id, token, expiresAt);
    db.prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
    
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/logout', authenticate, (req, res) => {
  try {
    const token = req.headers.authorization.substring(7);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// ============ USER MANAGEMENT (Admin only) ============
app.get('/api/users', authenticate, requireAdmin, (req, res) => {
  try {
    const users = db.prepare('SELECT id, username, email, first_name, last_name, role, is_active, last_login, created_at FROM users ORDER BY created_at DESC').all();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users', authenticate, requireAdmin, (req, res) => {
  try {
    const { username, password, email, first_name, last_name, role } = req.body;
    
    if (!username || !password || !first_name || !last_name) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const password_hash = bcrypt.hashSync(password, 10);
    const result = db.prepare(`
      INSERT INTO users (username, password_hash, email, first_name, last_name, role)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(username, password_hash, email, first_name, last_name, role || 'employee');
    
    const user = db.prepare('SELECT id, username, email, first_name, last_name, role, is_active, created_at FROM users WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(user);
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/users/:id', authenticate, requireAdmin, (req, res) => {
  try {
    const { username, password, email, first_name, last_name, role, is_active } = req.body;
    
    let query = 'UPDATE users SET username=?, email=?, first_name=?, last_name=?, role=?, is_active=?, updated_at=CURRENT_TIMESTAMP';
    let params = [username, email, first_name, last_name, role, is_active !== undefined ? is_active : 1];
    
    if (password) {
      query += ', password_hash=?';
      params.push(bcrypt.hashSync(password, 10));
    }
    
    query += ' WHERE id=?';
    params.push(req.params.id);
    
    db.prepare(query).run(...params);
    
    const user = db.prepare('SELECT id, username, email, first_name, last_name, role, is_active, created_at FROM users WHERE id = ?').get(req.params.id);
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', authenticate, requireAdmin, (req, res) => {
  try {
    // Prevent deleting yourself
    if (parseInt(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }
    
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.params.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ HEALTH CHECK ============
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============ DASHBOARD STATS ============
app.get('/api/dashboard/stats', (req, res) => {
  try {
    const { vertical } = req.query;
    const vFilter = vertical ? ` AND vertical = '${vertical}'` : '';
    const roVFilter = vertical ? ` AND ro.vertical = '${vertical}'` : '';
    
    const stats = {
      customers: db.prepare(`SELECT COUNT(*) as count FROM customers WHERE 1=1${vFilter}`).get().count,
      vehicles: db.prepare(`SELECT COUNT(*) as count FROM vehicles WHERE 1=1${vFilter}`).get().count,
      activeOrders: db.prepare(`SELECT COUNT(*) as count FROM repair_orders ro WHERE ro.status NOT IN ('completed', 'cancelled')${roVFilter}`).get().count,
      todayRevenue: db.prepare(`SELECT COALESCE(SUM(grand_total), 0) as total FROM repair_orders ro WHERE DATE(created_at) = DATE('now') AND payment_status = 'paid'${roVFilter}`).get().total,
      pendingOrders: db.prepare(`SELECT COUNT(*) as count FROM repair_orders ro WHERE ro.status = 'pending'${roVFilter}`).get().count,
      inProgressOrders: db.prepare(`SELECT COUNT(*) as count FROM repair_orders ro WHERE ro.status = 'in_progress'${roVFilter}`).get().count,
      completedToday: db.prepare(`SELECT COUNT(*) as count FROM repair_orders ro WHERE ro.status = 'completed' AND DATE(updated_at) = DATE('now')${roVFilter}`).get().count,
      lowStockItems: db.prepare(`SELECT COUNT(*) as count FROM inventory WHERE quantity_on_hand <= reorder_point${vFilter}`).get().count,
      todayAppointments: db.prepare(`SELECT COUNT(*) as count FROM appointments WHERE scheduled_date = DATE('now')${vFilter}`).get().count,
      weekRevenue: db.prepare(`SELECT COALESCE(SUM(grand_total), 0) as total FROM repair_orders ro WHERE DATE(created_at) >= DATE('now', '-7 days') AND payment_status = 'paid'${roVFilter}`).get().total,
      monthRevenue: db.prepare(`SELECT COALESCE(SUM(grand_total), 0) as total FROM repair_orders ro WHERE DATE(created_at) >= DATE('now', '-30 days') AND payment_status = 'paid'${roVFilter}`).get().total
    };
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ REPORTS & ANALYTICS ============
app.get('/api/reports/overview', (req, res) => {
  try {
    const { period = '30', vertical } = req.query; // days
    const days = parseInt(period);
    const verticalFilter = vertical ? `AND ro.vertical = '${vertical}'` : '';
    const custVerticalFilter = vertical ? `AND c.vertical = '${vertical}'` : '';
    
    // Revenue over time (daily for last N days)
    const rawRevenueByDay = db.prepare(`
      SELECT DATE(ro.created_at) as date, 
             COALESCE(SUM(ro.grand_total), 0) as revenue,
             COUNT(*) as orders
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        AND ro.payment_status = 'paid'
        ${verticalFilter}
      GROUP BY DATE(ro.created_at)
      ORDER BY date ASC
    `).all();
    
    // Fill in all days (including those with no revenue) for smooth chart
    const revenueMap = {};
    rawRevenueByDay.forEach(r => { revenueMap[r.date] = r; });
    
    const revenueByDay = [];
    for (let i = days; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      revenueByDay.push(revenueMap[dateStr] || { date: dateStr, revenue: 0, orders: 0 });
    }
    
    // Revenue totals
    const currentPeriodRevenue = db.prepare(`
      SELECT COALESCE(SUM(grand_total), 0) as total 
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days') AND ro.payment_status = 'paid'
        ${verticalFilter}
    `).get().total;
    
    const previousPeriodRevenue = db.prepare(`
      SELECT COALESCE(SUM(grand_total), 0) as total 
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days * 2} days') 
        AND DATE(ro.created_at) < DATE('now', '-${days} days')
        AND ro.payment_status = 'paid'
        ${verticalFilter}
    `).get().total;
    
    // Order stats
    const orderStats = db.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN ro.status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN ro.status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN ro.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN ro.status = 'cancelled' THEN 1 ELSE 0 END) as cancelled,
        AVG(ro.grand_total) as avg_order_value
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        ${verticalFilter}
    `).get();
    
    // Payment breakdown
    const paymentStats = db.prepare(`
      SELECT 
        SUM(CASE WHEN ro.payment_status = 'paid' THEN 1 ELSE 0 END) as paid,
        SUM(CASE WHEN ro.payment_status = 'unpaid' THEN 1 ELSE 0 END) as unpaid,
        SUM(CASE WHEN ro.payment_status = 'paid' THEN ro.grand_total ELSE 0 END) as collected,
        SUM(CASE WHEN ro.payment_status = 'unpaid' THEN ro.grand_total ELSE 0 END) as outstanding
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        ${verticalFilter}
    `).get();
    
    // Top services (by description keywords)
    const topServices = db.prepare(`
      SELECT ro.description, COUNT(*) as count, SUM(ro.grand_total) as revenue
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        ${verticalFilter}
      GROUP BY ro.description
      ORDER BY count DESC
      LIMIT 5
    `).all();
    
    // Top customers by revenue
    const topCustomers = db.prepare(`
      SELECT c.first_name, c.last_name, c.email,
             COUNT(ro.id) as orders, 
             SUM(ro.grand_total) as total_spent
      FROM customers c
      JOIN repair_orders ro ON c.id = ro.customer_id
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        ${verticalFilter}
      GROUP BY c.id
      ORDER BY total_spent DESC
      LIMIT 5
    `).all();
    
    // Vehicle makes serviced
    const vehicleMakes = db.prepare(`
      SELECT v.make, COUNT(ro.id) as services
      FROM vehicles v
      JOIN repair_orders ro ON v.id = ro.vehicle_id
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        ${verticalFilter}
      GROUP BY v.make
      ORDER BY services DESC
      LIMIT 5
    `).all();
    
    // New customers this period
    const newCustomers = db.prepare(`
      SELECT COUNT(*) as count FROM customers c
      WHERE DATE(c.created_at) >= DATE('now', '-${days} days')
        ${custVerticalFilter}
    `).get().count;
    
    // Technician performance (if technician field populated)
    const technicianStats = db.prepare(`
      SELECT ro.technician, 
             COUNT(*) as jobs,
             SUM(CASE WHEN ro.status = 'completed' THEN 1 ELSE 0 END) as completed,
             SUM(ro.labor_total) as labor_revenue
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        AND ro.technician IS NOT NULL AND ro.technician != ''
        ${verticalFilter}
      GROUP BY ro.technician
      ORDER BY jobs DESC
    `).all();
    
    // Labor vs Parts breakdown
    const laborPartsBreakdown = db.prepare(`
      SELECT 
        SUM(ro.labor_total) as labor,
        SUM(ro.parts_total) as parts,
        SUM(ro.tax_total) as tax
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-${days} days')
        AND ro.payment_status = 'paid'
        ${verticalFilter}
    `).get();
    
    // Monthly comparison (last 6 months)
    const monthlyRevenue = db.prepare(`
      SELECT strftime('%Y-%m', ro.created_at) as month,
             SUM(ro.grand_total) as revenue,
             COUNT(*) as orders
      FROM repair_orders ro
      WHERE DATE(ro.created_at) >= DATE('now', '-6 months')
        AND ro.payment_status = 'paid'
        ${verticalFilter}
      GROUP BY strftime('%Y-%m', ro.created_at)
      ORDER BY month ASC
    `).all();
    
    res.json({
      period: days,
      revenue: {
        current: currentPeriodRevenue,
        previous: previousPeriodRevenue,
        change: previousPeriodRevenue > 0 ? ((currentPeriodRevenue - previousPeriodRevenue) / previousPeriodRevenue * 100) : 0,
        byDay: revenueByDay,
        byMonth: monthlyRevenue,
        breakdown: laborPartsBreakdown
      },
      orders: orderStats,
      payments: paymentStats,
      topServices,
      topCustomers,
      vehicleMakes,
      newCustomers,
      technicianStats
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ CUSTOMERS ============
app.get('/api/customers', (req, res) => {
  try {
    const { search, tier, vertical, limit = 100 } = req.query;
    let query = 'SELECT * FROM customers WHERE 1=1';
    const params = [];
    
    if (vertical) {
      query += ' AND vertical = ?';
      params.push(vertical);
    }
    if (search) {
      query += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      const searchTerm = `%${search}%`;
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }
    if (tier) {
      query += ' AND loyalty_tier = ?';
      params.push(tier);
    }
    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(parseInt(limit));
    
    const customers = db.prepare(query).all(...params);
    res.json(customers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/customers/:id', (req, res) => {
  try {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    
    const vehicles = db.prepare('SELECT * FROM vehicles WHERE customer_id = ?').all(req.params.id);
    const orders = db.prepare('SELECT * FROM repair_orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10').all(req.params.id);
    
    res.json({ ...customer, vehicles, recent_orders: orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/customers', (req, res) => {
  try {
    const { first_name, last_name, email, phone, phone_secondary, address, city, state, zip, company_name, date_of_birth, drivers_license, referral_source, marketing_opt_in, notes, preferred_contact, vertical } = req.body;
    const result = db.prepare(`
      INSERT INTO customers (first_name, last_name, email, phone, phone_secondary, address, city, state, zip, company_name, date_of_birth, drivers_license, referral_source, marketing_opt_in, notes, preferred_contact, vertical)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(first_name, last_name, email, phone, phone_secondary, address, city, state, zip, company_name, date_of_birth, drivers_license, referral_source, marketing_opt_in ?? 1, notes, preferred_contact || 'phone', vertical || 'auto');
    
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/customers/:id', (req, res) => {
  try {
    const { first_name, last_name, email, phone, phone_secondary, address, city, state, zip, company_name, date_of_birth, drivers_license, referral_source, marketing_opt_in, notes, preferred_contact } = req.body;
    db.prepare(`
      UPDATE customers SET first_name=?, last_name=?, email=?, phone=?, phone_secondary=?, address=?, city=?, state=?, zip=?, company_name=?, date_of_birth=?, drivers_license=?, referral_source=?, marketing_opt_in=?, notes=?, preferred_contact=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(first_name, last_name, email, phone, phone_secondary, address, city, state, zip, company_name, date_of_birth, drivers_license, referral_source, marketing_opt_in ?? 1, notes, preferred_contact, req.params.id);
    
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    res.json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/customers/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM customers WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ VEHICLES ============
app.get('/api/vehicles', (req, res) => {
  try {
    const { customer_id, search, vertical } = req.query;
    let query = `
      SELECT v.*, c.first_name || ' ' || c.last_name as owner_name
      FROM vehicles v
      LEFT JOIN customers c ON v.customer_id = c.id
      WHERE 1=1
    `;
    const params = [];
    
    if (vertical) {
      query += ' AND v.vertical = ?';
      params.push(vertical);
    }
    if (customer_id) {
      query += ' AND v.customer_id = ?';
      params.push(customer_id);
    }
    if (search) {
      query += ' AND (v.make LIKE ? OR v.model LIKE ? OR v.vin LIKE ? OR v.license_plate LIKE ?)';
      const searchTerm = `%${search}%`;
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }
    query += ' ORDER BY v.created_at DESC';
    
    const vehicles = db.prepare(query).all(...params);
    res.json(vehicles);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/vehicles/:id', (req, res) => {
  try {
    const vehicle = db.prepare(`
      SELECT v.*, c.first_name || ' ' || c.last_name as owner_name
      FROM vehicles v
      LEFT JOIN customers c ON v.customer_id = c.id
      WHERE v.id = ?
    `).get(req.params.id);
    if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
    
    const orders = db.prepare('SELECT * FROM repair_orders WHERE vehicle_id = ? ORDER BY created_at DESC').all(req.params.id);
    res.json({ ...vehicle, service_history: orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vehicles', (req, res) => {
  try {
    const { customer_id, year, make, model, trim, vin, license_plate, color, engine, transmission, mileage, notes, vertical } = req.body;
    const result = db.prepare(`
      INSERT INTO vehicles (customer_id, year, make, model, trim, vin, license_plate, color, engine, transmission, mileage, notes, vertical)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(customer_id, year, make, model, trim, vin, license_plate, color, engine, transmission, mileage, notes, vertical || 'auto');
    
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(vehicle);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/vehicles/:id', (req, res) => {
  try {
    const { customer_id, year, make, model, trim, vin, license_plate, color, engine, transmission, mileage, notes } = req.body;
    db.prepare(`
      UPDATE vehicles SET customer_id=?, year=?, make=?, model=?, trim=?, vin=?, license_plate=?, color=?, engine=?, transmission=?, mileage=?, notes=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(customer_id, year, make, model, trim, vin, license_plate, color, engine, transmission, mileage, notes, req.params.id);
    
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(req.params.id);
    res.json(vehicle);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/vehicles/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM vehicles WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ REPAIR ORDERS ============
app.get('/api/orders', (req, res) => {
  try {
    const { status, payment_status, customer_id, vehicle_id, vertical } = req.query;
    let query = `
      SELECT ro.*, 
        c.first_name || ' ' || c.last_name as customer_name,
        v.year || ' ' || v.make || ' ' || v.model as vehicle_name
      FROM repair_orders ro
      LEFT JOIN customers c ON ro.customer_id = c.id
      LEFT JOIN vehicles v ON ro.vehicle_id = v.id
      WHERE 1=1
    `;
    const params = [];
    
    if (vertical) {
      query += ' AND ro.vertical = ?';
      params.push(vertical);
    }
    if (status) {
      query += ' AND ro.status = ?';
      params.push(status);
    }
    if (payment_status) {
      query += ' AND ro.payment_status = ?';
      params.push(payment_status);
    }
    if (customer_id) {
      query += ' AND ro.customer_id = ?';
      params.push(customer_id);
    }
    if (vehicle_id) {
      query += ' AND ro.vehicle_id = ?';
      params.push(vehicle_id);
    }
    query += ' ORDER BY ro.created_at DESC';
    
    const orders = db.prepare(query).all(...params);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders/:id', (req, res) => {
  try {
    const order = db.prepare(`
      SELECT ro.*, 
        c.first_name || ' ' || c.last_name as customer_name, c.email as customer_email, c.phone as customer_phone,
        v.year || ' ' || v.make || ' ' || v.model as vehicle_name, v.vin, v.license_plate, v.mileage
      FROM repair_orders ro
      LEFT JOIN customers c ON ro.customer_id = c.id
      LEFT JOIN vehicles v ON ro.vehicle_id = v.id
      WHERE ro.id = ?
    `).get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    const lineItems = db.prepare('SELECT * FROM order_line_items WHERE order_id = ?').all(req.params.id);
    res.json({ ...order, line_items: lineItems });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', (req, res) => {
  try {
    const { customer_id, vehicle_id, description, priority, technician, vertical } = req.body;
    const orderNumber = `RO-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    
    const result = db.prepare(`
      INSERT INTO repair_orders (order_number, customer_id, vehicle_id, description, priority, technician, status, vertical)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(orderNumber, customer_id, vehicle_id, description, priority || 'normal', technician, vertical || 'auto');
    
    const order = db.prepare('SELECT * FROM repair_orders WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/orders/:id', authenticate, (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const { status, diagnosis, technician, labor_hours, parts_total, notes, payment_status, payment_method } = req.body;
    const order = db.prepare('SELECT * FROM repair_orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    // Only admin can change payment status
    const finalPaymentStatus = isAdmin ? payment_status : null; // null means keep existing
    const finalPaymentMethod = isAdmin ? payment_method : null;
    
    const laborTotal = (labor_hours || order.labor_hours) * order.labor_rate;
    const partsTotal = parts_total !== undefined ? parts_total : order.parts_total;
    const subtotal = laborTotal + partsTotal;
    const taxTotal = subtotal * order.tax_rate;
    const grandTotal = subtotal + taxTotal - order.discount;
    
    db.prepare(`
      UPDATE repair_orders SET 
        status=COALESCE(?, status), diagnosis=COALESCE(?, diagnosis), technician=COALESCE(?, technician),
        labor_hours=COALESCE(?, labor_hours), labor_total=?, parts_total=?, tax_total=?, grand_total=?,
        notes=COALESCE(?, notes), payment_status=COALESCE(?, payment_status), payment_method=COALESCE(?, payment_method),
        updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(status, diagnosis, technician, labor_hours, laborTotal, partsTotal, taxTotal, grandTotal, notes, finalPaymentStatus, finalPaymentMethod, req.params.id);
    
    const updated = db.prepare('SELECT * FROM repair_orders WHERE id = ?').get(req.params.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/orders/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM repair_orders WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ ORDER PHOTOS ============
// Get all photos for an order
app.get('/api/orders/:id/photos', (req, res) => {
  try {
    const photos = db.prepare(`
      SELECT id, order_id, filename, original_name, mime_type, file_size, caption, photo_type, taken_by, created_at
      FROM order_photos 
      WHERE order_id = ? 
      ORDER BY created_at DESC
    `).all(req.params.id);
    res.json(photos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single photo (returns image data)
app.get('/api/orders/:orderId/photos/:photoId/image', (req, res) => {
  try {
    const photo = db.prepare('SELECT data, mime_type, filename FROM order_photos WHERE id = ? AND order_id = ?')
      .get(req.params.photoId, req.params.orderId);
    if (!photo) return res.status(404).json({ error: 'Photo not found' });
    
    res.set('Content-Type', photo.mime_type);
    res.set('Content-Disposition', `inline; filename="${photo.filename}"`);
    res.send(photo.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Upload photo (accepts base64 data)
app.post('/api/orders/:id/photos', (req, res) => {
  try {
    const { data, filename, caption, photo_type, taken_by } = req.body;
    if (!data) return res.status(400).json({ error: 'No image data provided' });
    
    // Parse base64 data URL
    const matches = data.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches) return res.status(400).json({ error: 'Invalid image data format' });
    
    const mime_type = matches[1];
    const imageBuffer = Buffer.from(matches[2], 'base64');
    const file_size = imageBuffer.length;
    
    // Generate filename if not provided
    const ext = mime_type.split('/')[1] || 'jpg';
    const generatedFilename = filename || `photo_${Date.now()}.${ext}`;
    
    const result = db.prepare(`
      INSERT INTO order_photos (order_id, filename, original_name, mime_type, file_size, caption, photo_type, taken_by, data)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.params.id,
      generatedFilename,
      filename || generatedFilename,
      mime_type,
      file_size,
      caption || '',
      photo_type || 'general',
      taken_by || '',
      imageBuffer
    );
    
    const photo = db.prepare('SELECT id, order_id, filename, original_name, mime_type, file_size, caption, photo_type, taken_by, created_at FROM order_photos WHERE id = ?')
      .get(result.lastInsertRowid);
    
    res.json(photo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update photo caption/type
app.put('/api/orders/:orderId/photos/:photoId', (req, res) => {
  try {
    const { caption, photo_type } = req.body;
    db.prepare('UPDATE order_photos SET caption = ?, photo_type = ? WHERE id = ? AND order_id = ?')
      .run(caption || '', photo_type || 'general', req.params.photoId, req.params.orderId);
    
    const photo = db.prepare('SELECT id, order_id, filename, original_name, mime_type, file_size, caption, photo_type, taken_by, created_at FROM order_photos WHERE id = ?')
      .get(req.params.photoId);
    res.json(photo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete photo
app.delete('/api/orders/:orderId/photos/:photoId', (req, res) => {
  try {
    db.prepare('DELETE FROM order_photos WHERE id = ? AND order_id = ?')
      .run(req.params.photoId, req.params.orderId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ INVENTORY ============
app.get('/api/inventory', (req, res) => {
  try {
    const { category, low_stock, search, vertical } = req.query;
    let query = 'SELECT * FROM inventory WHERE 1=1';
    const params = [];
    
    if (vertical) {
      query += ' AND vertical = ?';
      params.push(vertical);
    }
    if (category) {
      query += ' AND category = ?';
      params.push(category);
    }
    if (low_stock === 'true') {
      query += ' AND quantity_on_hand <= reorder_point';
    }
    if (search) {
      // Search across ALL text fields for comprehensive matching
      query += ` AND (
        part_number LIKE ? OR 
        name LIKE ? OR 
        description LIKE ? OR 
        category LIKE ? OR 
        subcategory LIKE ? OR 
        manufacturer LIKE ? OR 
        manufacturer_part_number LIKE ? OR 
        supplier LIKE ? OR 
        supplier_part_number LIKE ? OR 
        upc_barcode LIKE ? OR 
        bin_location LIKE ? OR 
        warehouse_location LIKE ? OR 
        compatible_vehicles LIKE ? OR 
        notes LIKE ? OR
        CAST(cost AS TEXT) LIKE ? OR
        CAST(price AS TEXT) LIKE ? OR
        CAST(quantity_on_hand AS TEXT) LIKE ?
      )`;
      const searchTerm = `%${search}%`;
      // Add search term for each field (17 fields)
      for (let i = 0; i < 17; i++) params.push(searchTerm);
    }
    query += ' ORDER BY name';
    
    const items = db.prepare(query).all(...params);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/inventory/:id', (req, res) => {
  try {
    const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/inventory', (req, res) => {
  try {
    const { part_number, name, description, category, subcategory, manufacturer, manufacturer_part_number, supplier, supplier_part_number, upc_barcode, image_url, cost, price, core_charge, quantity_on_hand, quantity_reserved, quantity_on_order, reorder_point, reorder_quantity, min_stock, max_stock, bin_location, warehouse_location, weight_lbs, warranty_months, compatible_vehicles, notes, vertical } = req.body;
    const result = db.prepare(`
      INSERT INTO inventory (part_number, name, description, category, subcategory, manufacturer, manufacturer_part_number, supplier, supplier_part_number, upc_barcode, image_url, cost, price, core_charge, quantity_on_hand, quantity_reserved, quantity_on_order, reorder_point, reorder_quantity, min_stock, max_stock, bin_location, warehouse_location, weight_lbs, warranty_months, compatible_vehicles, notes, vertical)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(part_number, name, description, category, subcategory, manufacturer, manufacturer_part_number, supplier, supplier_part_number, upc_barcode, image_url, cost || 0, price || 0, core_charge || 0, quantity_on_hand || 0, quantity_reserved || 0, quantity_on_order || 0, reorder_point || 5, reorder_quantity || 10, min_stock || 0, max_stock || 100, bin_location, warehouse_location, weight_lbs, warranty_months, compatible_vehicles, notes, vertical || 'auto');
    
    const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/inventory/:id', authenticate, (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const existing = db.prepare('SELECT * FROM inventory WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Item not found' });
    
    const { part_number, name, description, category, subcategory, manufacturer, manufacturer_part_number, supplier, supplier_part_number, upc_barcode, image_url, cost, price, core_charge, quantity_on_hand, quantity_reserved, quantity_on_order, reorder_point, reorder_quantity, min_stock, max_stock, bin_location, warehouse_location, weight_lbs, warranty_months, compatible_vehicles, notes, is_active } = req.body;
    
    // Employees can only update quantity and location fields, not pricing
    const finalCost = isAdmin ? cost : existing.cost;
    const finalPrice = isAdmin ? price : existing.price;
    const finalCoreCharge = isAdmin ? core_charge : existing.core_charge;
    
    db.prepare(`
      UPDATE inventory SET part_number=?, name=?, description=?, category=?, subcategory=?, manufacturer=?, manufacturer_part_number=?, supplier=?, supplier_part_number=?, upc_barcode=?, image_url=?, cost=?, price=?, core_charge=?, quantity_on_hand=?, quantity_reserved=?, quantity_on_order=?, reorder_point=?, reorder_quantity=?, min_stock=?, max_stock=?, bin_location=?, warehouse_location=?, weight_lbs=?, warranty_months=?, compatible_vehicles=?, notes=?, is_active=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(part_number, name, description, category, subcategory, manufacturer, manufacturer_part_number, supplier, supplier_part_number, upc_barcode, image_url, finalCost, finalPrice, finalCoreCharge, quantity_on_hand, quantity_reserved, quantity_on_order, reorder_point, reorder_quantity, min_stock, max_stock, bin_location, warehouse_location, weight_lbs, warranty_months, compatible_vehicles, notes, is_active ?? 1, req.params.id);
    
    const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(req.params.id);
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/inventory/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM inventory WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ APPOINTMENTS ============
app.get('/api/appointments', (req, res) => {
  try {
    const { date, status, customer_id, vertical } = req.query;
    let query = `
      SELECT a.*, 
        c.first_name || ' ' || c.last_name as customer_name, c.phone as customer_phone,
        v.year || ' ' || v.make || ' ' || v.model as vehicle_name
      FROM appointments a
      LEFT JOIN customers c ON a.customer_id = c.id
      LEFT JOIN vehicles v ON a.vehicle_id = v.id
      WHERE 1=1
    `;
    const params = [];
    
    if (vertical) {
      query += ' AND a.vertical = ?';
      params.push(vertical);
    }
    if (date) {
      query += ' AND a.scheduled_date = ?';
      params.push(date);
    }
    if (status) {
      query += ' AND a.status = ?';
      params.push(status);
    }
    if (customer_id) {
      query += ' AND a.customer_id = ?';
      params.push(customer_id);
    }
    query += ' ORDER BY a.scheduled_date, a.scheduled_time';
    
    const appointments = db.prepare(query).all(...params);
    res.json(appointments);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/appointments', (req, res) => {
  try {
    const { customer_id, vehicle_id, title, description, scheduled_date, scheduled_time, duration_minutes, vertical } = req.body;
    const result = db.prepare(`
      INSERT INTO appointments (customer_id, vehicle_id, title, description, scheduled_date, scheduled_time, duration_minutes, vertical)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(customer_id, vehicle_id, title, description, scheduled_date, scheduled_time, duration_minutes || 60, vertical || 'auto');
    
    const appointment = db.prepare('SELECT * FROM appointments WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(appointment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/appointments/:id', (req, res) => {
  try {
    const { title, description, scheduled_date, scheduled_time, duration_minutes, status } = req.body;
    db.prepare(`
      UPDATE appointments SET title=COALESCE(?,title), description=COALESCE(?,description), 
        scheduled_date=COALESCE(?,scheduled_date), scheduled_time=COALESCE(?,scheduled_time),
        duration_minutes=COALESCE(?,duration_minutes), status=COALESCE(?,status), updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(title, description, scheduled_date, scheduled_time, duration_minutes, status, req.params.id);
    
    const appointment = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id);
    res.json(appointment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/appointments/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM appointments WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ TECHNICIANS ============
app.get('/api/technicians', (req, res) => {
  try {
    const technicians = db.prepare('SELECT * FROM technicians WHERE active = 1 ORDER BY name').all();
    res.json(technicians);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/technicians', authenticate, (req, res) => {
  try {
    const { name, email, phone, specialties, hourly_rate } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Technician name is required' });
    }
    const result = db.prepare(`
      INSERT INTO technicians (name, email, phone, specialties, hourly_rate)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, email || null, phone || null, specialties || null, hourly_rate || 95);
    
    const technician = db.prepare('SELECT * FROM technicians WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(technician);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/technicians/:id', authenticate, (req, res) => {
  try {
    const { name, email, phone, specialties, hourly_rate, active } = req.body;
    db.prepare(`
      UPDATE technicians SET name = ?, email = ?, phone = ?, specialties = ?, hourly_rate = ?, active = ?
      WHERE id = ?
    `).run(name, email, phone, specialties, hourly_rate || 95, active !== undefined ? active : 1, req.params.id);
    
    const technician = db.prepare('SELECT * FROM technicians WHERE id = ?').get(req.params.id);
    res.json(technician);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/technicians/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('UPDATE technicians SET active = 0 WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ SERVICES ============
app.get('/api/services', (req, res) => {
  try {
    const services = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY category, name').all();
    res.json(services);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ MESSAGE TEMPLATES ============
app.get('/api/templates', (req, res) => {
  try {
    const templates = db.prepare('SELECT * FROM message_templates ORDER BY name').all();
    res.json(templates);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ MESSAGES ============
app.get('/api/messages', (req, res) => {
  try {
    const { customer_id } = req.query;
    let query = `
      SELECT m.*, c.first_name || ' ' || c.last_name as customer_name
      FROM messages m
      LEFT JOIN customers c ON m.customer_id = c.id
    `;
    if (customer_id) {
      query += ' WHERE m.customer_id = ?';
    }
    query += ' ORDER BY m.sent_at DESC LIMIT 100';
    
    const messages = customer_id 
      ? db.prepare(query).all(customer_id)
      : db.prepare(query).all();
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/messages', (req, res) => {
  try {
    const { customer_id, type, direction, subject, body } = req.body;
    const result = db.prepare(`
      INSERT INTO messages (customer_id, type, direction, subject, body, status)
      VALUES (?, ?, ?, ?, ?, 'sent')
    `).run(customer_id, type, direction || 'outbound', subject, body);
    
    const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(message);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ EMAIL TEMPLATES ============
app.get('/api/templates', (req, res) => {
  try {
    const { type, category, active } = req.query;
    let query = 'SELECT * FROM message_templates WHERE 1=1';
    const params = [];
    
    if (type) {
      query += ' AND type = ?';
      params.push(type);
    }
    if (category) {
      query += ' AND category = ?';
      params.push(category);
    }
    if (active !== undefined) {
      query += ' AND is_active = ?';
      params.push(active === 'true' ? 1 : 0);
    }
    
    query += ' ORDER BY category, name';
    const templates = db.prepare(query).all(...params);
    res.json(templates);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/templates/:id', (req, res) => {
  try {
    const template = db.prepare('SELECT * FROM message_templates WHERE id = ?').get(req.params.id);
    if (!template) return res.status(404).json({ error: 'Template not found' });
    res.json(template);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/templates', authenticate, (req, res) => {
  try {
    const { name, type, category, subject, body, variables } = req.body;
    
    if (!name || !type || !body) {
      return res.status(400).json({ error: 'Name, type, and body are required' });
    }
    
    const result = db.prepare(`
      INSERT INTO message_templates (name, type, category, subject, body, variables)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, type, category || 'general', subject, body, variables);
    
    const template = db.prepare('SELECT * FROM message_templates WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(template);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/templates/:id', authenticate, (req, res) => {
  try {
    const { name, type, category, subject, body, variables, is_active } = req.body;
    
    db.prepare(`
      UPDATE message_templates 
      SET name=?, type=?, category=?, subject=?, body=?, variables=?, is_active=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(name, type, category, subject, body, variables, is_active !== undefined ? is_active : 1, req.params.id);
    
    const template = db.prepare('SELECT * FROM message_templates WHERE id = ?').get(req.params.id);
    res.json(template);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/templates/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM message_templates WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get available template variables
app.get('/api/templates/variables/list', (req, res) => {
  const variables = {
    customer: ['customer_name', 'customer_email', 'customer_phone'],
    vehicle: ['vehicle', 'vehicle_year', 'vehicle_make', 'vehicle_model', 'vehicle_vin', 'mileage'],
    order: ['order_number', 'services', 'diagnosis', 'technician', 'status', 'notes'],
    financial: ['subtotal', 'tax', 'total', 'amount', 'payment_method'],
    appointment: ['date', 'time', 'service', 'duration'],
    general: ['shop_name', 'shop_phone', 'shop_address', 'estimated_date', 'last_service_date']
  };
  res.json(variables);
});

// ============ SUPPLIERS ============
app.get('/api/suppliers', (req, res) => {
  try {
    const { search, active } = req.query;
    let query = 'SELECT * FROM suppliers WHERE 1=1';
    const params = [];
    
    if (search) {
      query += ' AND (name LIKE ? OR code LIKE ? OR contact_name LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    if (active !== undefined) {
      query += ' AND is_active = ?';
      params.push(active === 'true' ? 1 : 0);
    }
    
    query += ' ORDER BY name ASC';
    const suppliers = db.prepare(query).all(...params);
    res.json(suppliers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/suppliers/:id', (req, res) => {
  try {
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
    
    // Get parts from this supplier
    const parts = db.prepare(`
      SELECT sp.*, i.part_number, i.name, i.quantity_on_hand, i.reorder_point
      FROM supplier_parts sp
      JOIN inventory i ON sp.inventory_id = i.id
      WHERE sp.supplier_id = ?
      ORDER BY i.name
    `).all(req.params.id);
    
    // Get recent POs
    const recentPOs = db.prepare(`
      SELECT * FROM purchase_orders 
      WHERE supplier_id = ? 
      ORDER BY created_at DESC LIMIT 10
    `).all(req.params.id);
    
    res.json({ ...supplier, parts, recentPOs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/suppliers', authenticate, requireAdmin, (req, res) => {
  try {
    const { name, code, contact_name, email, phone, fax, website, address, city, state, zip, account_number, payment_terms, tax_id, notes } = req.body;
    const result = db.prepare(`
      INSERT INTO suppliers (name, code, contact_name, email, phone, fax, website, address, city, state, zip, account_number, payment_terms, tax_id, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, code, contact_name, email, phone, fax, website, address, city, state, zip, account_number, payment_terms || 'Net 30', tax_id, notes);
    
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(supplier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/suppliers/:id', authenticate, requireAdmin, (req, res) => {
  try {
    const { name, code, contact_name, email, phone, fax, website, address, city, state, zip, account_number, payment_terms, tax_id, notes, is_active } = req.body;
    db.prepare(`
      UPDATE suppliers SET name=?, code=?, contact_name=?, email=?, phone=?, fax=?, website=?, address=?, city=?, state=?, zip=?, account_number=?, payment_terms=?, tax_id=?, notes=?, is_active=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(name, code, contact_name, email, phone, fax, website, address, city, state, zip, account_number, payment_terms, tax_id, notes, is_active !== undefined ? is_active : 1, req.params.id);
    
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    res.json(supplier);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/suppliers/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ SUPPLIER PARTS (linking) ============
app.post('/api/supplier-parts', (req, res) => {
  try {
    const { supplier_id, inventory_id, supplier_part_number, cost, lead_time_days, min_order_qty, is_preferred, notes } = req.body;
    
    // If setting as preferred, unset other preferred for this part
    if (is_preferred) {
      db.prepare('UPDATE supplier_parts SET is_preferred = 0 WHERE inventory_id = ?').run(inventory_id);
    }
    
    const result = db.prepare(`
      INSERT INTO supplier_parts (supplier_id, inventory_id, supplier_part_number, cost, lead_time_days, min_order_qty, is_preferred, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(supplier_id, inventory_id, supplier_part_number, cost, lead_time_days || 1, min_order_qty || 1, is_preferred ? 1 : 0, notes);
    
    const link = db.prepare('SELECT * FROM supplier_parts WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(link);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/supplier-parts/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM supplier_parts WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get suppliers for a specific part
app.get('/api/inventory/:id/suppliers', (req, res) => {
  try {
    const suppliers = db.prepare(`
      SELECT sp.*, s.name as supplier_name, s.code as supplier_code, s.phone as supplier_phone
      FROM supplier_parts sp
      JOIN suppliers s ON sp.supplier_id = s.id
      WHERE sp.inventory_id = ? AND s.is_active = 1
      ORDER BY sp.is_preferred DESC, sp.cost ASC
    `).all(req.params.id);
    res.json(suppliers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ PURCHASE ORDERS ============
app.get('/api/purchase-orders', (req, res) => {
  try {
    const { status, supplier_id, limit = 50 } = req.query;
    let query = `
      SELECT po.*, s.name as supplier_name, s.code as supplier_code,
             (SELECT COUNT(*) FROM purchase_order_items WHERE purchase_order_id = po.id) as item_count
      FROM purchase_orders po
      JOIN suppliers s ON po.supplier_id = s.id
      WHERE 1=1
    `;
    const params = [];
    
    if (status) {
      query += ' AND po.status = ?';
      params.push(status);
    }
    if (supplier_id) {
      query += ' AND po.supplier_id = ?';
      params.push(supplier_id);
    }
    
    query += ' ORDER BY po.created_at DESC LIMIT ?';
    params.push(parseInt(limit));
    
    const orders = db.prepare(query).all(...params);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/purchase-orders/:id', (req, res) => {
  try {
    const po = db.prepare(`
      SELECT po.*, s.name as supplier_name, s.code as supplier_code, s.address as supplier_address,
             s.city as supplier_city, s.state as supplier_state, s.zip as supplier_zip,
             s.phone as supplier_phone, s.email as supplier_email, s.contact_name as supplier_contact
      FROM purchase_orders po
      JOIN suppliers s ON po.supplier_id = s.id
      WHERE po.id = ?
    `).get(req.params.id);
    
    if (!po) return res.status(404).json({ error: 'Purchase order not found' });
    
    const items = db.prepare(`
      SELECT poi.*, i.name as part_name, i.quantity_on_hand
      FROM purchase_order_items poi
      LEFT JOIN inventory i ON poi.inventory_id = i.id
      WHERE poi.purchase_order_id = ?
    `).all(req.params.id);
    
    res.json({ ...po, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate next PO number
app.get('/api/purchase-orders/next-number', (req, res) => {
  try {
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    const last = db.prepare(`
      SELECT po_number FROM purchase_orders 
      WHERE po_number LIKE ? 
      ORDER BY po_number DESC LIMIT 1
    `).get(prefix + '%');
    
    let nextNum = 1;
    if (last) {
      const parts = last.po_number.split('-');
      nextNum = parseInt(parts[2]) + 1;
    }
    
    res.json({ po_number: `${prefix}${String(nextNum).padStart(4, '0')}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/purchase-orders', authenticate, requireAdmin, (req, res) => {
  try {
    const { po_number, supplier_id, status, order_date, expected_date, notes, items } = req.body;
    
    // Calculate totals
    let subtotal = 0;
    if (items && items.length > 0) {
      subtotal = items.reduce((sum, item) => sum + (item.quantity_ordered * item.unit_cost), 0);
    }
    const tax_total = 0; // Usually no tax on wholesale
    const shipping = 0;
    const grand_total = subtotal + tax_total + shipping;
    
    const result = db.prepare(`
      INSERT INTO purchase_orders (po_number, supplier_id, status, order_date, expected_date, subtotal, tax_total, shipping, grand_total, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(po_number, supplier_id, status || 'draft', order_date, expected_date, subtotal, tax_total, shipping, grand_total, notes);
    
    const poId = result.lastInsertRowid;
    
    // Insert line items
    if (items && items.length > 0) {
      const insertItem = db.prepare(`
        INSERT INTO purchase_order_items (purchase_order_id, inventory_id, part_number, description, quantity_ordered, unit_cost, total)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      items.forEach(item => {
        insertItem.run(poId, item.inventory_id || null, item.part_number, item.description, item.quantity_ordered, item.unit_cost, item.quantity_ordered * item.unit_cost);
      });
    }
    
    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId);
    res.status(201).json(po);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/purchase-orders/:id', authenticate, (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const { status, order_date, expected_date, received_date, shipping, notes, items } = req.body;
    
    // Get current PO status
    const currentPO = db.prepare('SELECT status FROM purchase_orders WHERE id = ?').get(req.params.id);
    if (!currentPO) return res.status(404).json({ error: 'Purchase order not found' });
    
    // Only admin can change status from draft to ordered/received
    let finalStatus = status;
    if (!isAdmin && status !== 'draft' && status !== currentPO.status) {
      return res.status(403).json({ error: 'Only admin can approve or receive purchase orders' });
    }
    
    // Recalculate totals if items provided
    let subtotal = 0;
    if (items && items.length > 0) {
      subtotal = items.reduce((sum, item) => sum + (item.quantity_ordered * item.unit_cost), 0);
    } else {
      const existing = db.prepare('SELECT subtotal FROM purchase_orders WHERE id = ?').get(req.params.id);
      subtotal = existing?.subtotal || 0;
    }
    const grand_total = subtotal + (shipping || 0);
    
    db.prepare(`
      UPDATE purchase_orders SET status=?, order_date=?, expected_date=?, received_date=?, shipping=?, subtotal=?, grand_total=?, notes=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(finalStatus, order_date, expected_date, received_date, shipping || 0, subtotal, grand_total, notes, req.params.id);
    
    // Update items if provided
    if (items && items.length > 0) {
      db.prepare('DELETE FROM purchase_order_items WHERE purchase_order_id = ?').run(req.params.id);
      
      const insertItem = db.prepare(`
        INSERT INTO purchase_order_items (purchase_order_id, inventory_id, part_number, description, quantity_ordered, quantity_received, unit_cost, total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      items.forEach(item => {
        insertItem.run(req.params.id, item.inventory_id || null, item.part_number, item.description, item.quantity_ordered, item.quantity_received || 0, item.unit_cost, item.quantity_ordered * item.unit_cost);
      });
    }
    
    // If status changed to 'received', update inventory quantities
    if (status === 'received') {
      const poItems = db.prepare('SELECT * FROM purchase_order_items WHERE purchase_order_id = ?').all(req.params.id);
      poItems.forEach(item => {
        if (item.inventory_id) {
          db.prepare(`
            UPDATE inventory SET 
              quantity_on_hand = quantity_on_hand + ?,
              quantity_on_order = MAX(0, quantity_on_order - ?),
              last_received = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(item.quantity_received || item.quantity_ordered, item.quantity_ordered, item.inventory_id);
        }
      });
      
      // Update PO received date
      db.prepare('UPDATE purchase_orders SET received_date = CURRENT_TIMESTAMP WHERE id = ?').run(req.params.id);
    }
    
    // If status changed to 'ordered', update inventory on_order quantities
    if (status === 'ordered') {
      const poItems = db.prepare('SELECT * FROM purchase_order_items WHERE purchase_order_id = ?').all(req.params.id);
      poItems.forEach(item => {
        if (item.inventory_id) {
          db.prepare(`
            UPDATE inventory SET 
              quantity_on_order = quantity_on_order + ?,
              last_ordered = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(item.quantity_ordered, item.inventory_id);
        }
      });
    }
    
    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id);
    res.json(po);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/purchase-orders/:id', authenticate, requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM purchase_order_items WHERE purchase_order_id = ?').run(req.params.id);
    db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Quick PO from low stock items
app.post('/api/purchase-orders/from-low-stock', (req, res) => {
  try {
    const { supplier_id } = req.body;
    
    // Get low stock items that have this supplier as preferred
    const lowStockItems = db.prepare(`
      SELECT i.*, sp.cost as supplier_cost, sp.supplier_part_number
      FROM inventory i
      JOIN supplier_parts sp ON i.id = sp.inventory_id
      WHERE sp.supplier_id = ? AND sp.is_preferred = 1
        AND i.quantity_on_hand <= i.reorder_point
        AND i.is_active = 1
    `).all(supplier_id);
    
    if (lowStockItems.length === 0) {
      return res.json({ items: [], message: 'No low stock items for this supplier' });
    }
    
    // Return suggested items for PO
    const items = lowStockItems.map(item => ({
      inventory_id: item.id,
      part_number: item.part_number,
      description: item.name,
      quantity_ordered: item.reorder_quantity,
      unit_cost: item.supplier_cost,
      current_stock: item.quantity_on_hand,
      reorder_point: item.reorder_point
    }));
    
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ SUPER ADMIN API ============
const SUPER_ADMIN_SECRET = process.env.SUPER_ADMIN_SECRET || 'tradeflo2026';

// Super Admin Authentication Middleware
const authenticateSuperAdmin = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  
  const token = authHeader.substring(7);
  const session = db.prepare(`
    SELECT * FROM super_admin_sessions 
    WHERE token = ? AND expires_at > datetime('now')
  `).get(token);
  
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired super admin session' });
  }
  
  req.isSuperAdmin = true;
  next();
};

// Super Admin Login
app.post('/api/super-admin/login', (req, res) => {
  try {
    const { password } = req.body;
    
    if (password !== SUPER_ADMIN_SECRET) {
      return res.status(401).json({ error: 'Invalid super admin password' });
    }
    
    // Create session token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24 hours
    
    db.prepare(`INSERT INTO super_admin_sessions (token, expires_at) VALUES (?, ?)`).run(token, expiresAt);
    
    // Log the action
    db.prepare(`INSERT INTO audit_logs (action, entity_type, ip_address) VALUES (?, ?, ?)`).run('super_admin_login', 'super_admin', req.ip);
    
    res.json({ token, expires_at: expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Super Admin Logout
app.post('/api/super-admin/logout', authenticateSuperAdmin, (req, res) => {
  try {
    const token = req.headers.authorization.substring(7);
    db.prepare(`DELETE FROM super_admin_sessions WHERE token = ?`).run(token);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Super Admin Dashboard Stats
app.get('/api/super-admin/stats', authenticateSuperAdmin, (req, res) => {
  try {
    const tenantStats = db.prepare(`
      SELECT 
        COUNT(*) as total_tenants,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_tenants,
        SUM(CASE WHEN status = 'trial' THEN 1 ELSE 0 END) as trial_tenants,
        SUM(CASE WHEN status = 'churned' THEN 1 ELSE 0 END) as churned_tenants,
        SUM(CASE WHEN health_score = 'healthy' THEN 1 ELSE 0 END) as healthy_tenants,
        SUM(CASE WHEN health_score = 'at_risk' THEN 1 ELSE 0 END) as at_risk_tenants,
        SUM(mrr) as total_mrr,
        SUM(users_count) as total_users,
        SUM(orders_this_month) as total_orders_this_month,
        SUM(total_revenue) as platform_revenue
      FROM tenants
    `).get();
    
    const verticalBreakdown = db.prepare(`
      SELECT vertical, COUNT(*) as count, SUM(mrr) as mrr, SUM(total_orders) as orders
      FROM tenants
      WHERE status = 'active'
      GROUP BY vertical
    `).all();
    
    const planBreakdown = db.prepare(`
      SELECT plan, COUNT(*) as count, SUM(mrr) as mrr
      FROM tenants
      WHERE status = 'active'
      GROUP BY plan
    `).all();
    
    // MRR History for trend chart
    const mrrHistory = db.prepare(`
      SELECT recorded_date, total_mrr, total_tenants, new_tenants, churned_tenants
      FROM mrr_history
      ORDER BY recorded_date ASC
    `).all();
    
    // Health breakdown
    const healthBreakdown = db.prepare(`
      SELECT health_score, COUNT(*) as count
      FROM tenants
      GROUP BY health_score
    `).all();
    
    // Recent activity
    const recentActivity = db.prepare(`
      SELECT action, entity_type, created_at 
      FROM audit_logs 
      ORDER BY created_at DESC 
      LIMIT 10
    `).all();
    
    // Get actual platform stats
    const platformStats = {
      total_customers: db.prepare('SELECT COUNT(*) as count FROM customers').get().count,
      total_orders: db.prepare('SELECT COUNT(*) as count FROM repair_orders').get().count,
      total_revenue: db.prepare('SELECT SUM(grand_total) as total FROM repair_orders WHERE payment_status = ?').get('paid').total || 0,
      total_inventory_items: db.prepare('SELECT COUNT(*) as count FROM inventory').get().count
    };
    
    // Calculate growth metrics
    const currentMrr = tenantStats.total_mrr || 0;
    const previousMrr = mrrHistory.length >= 2 ? mrrHistory[mrrHistory.length - 2]?.total_mrr || 0 : 0;
    const mrrGrowth = previousMrr > 0 ? ((currentMrr - previousMrr) / previousMrr * 100).toFixed(1) : 0;
    
    // INVESTOR METRICS
    const activeTenants = tenantStats.active_tenants || 1;
    const totalTenants = tenantStats.total_tenants || 1;
    const trialTenants = tenantStats.trial_tenants || 0;
    const churnedTenants = tenantStats.churned_tenants || 0;
    
    // Calculate churn rate (churned / (active + churned) over period)
    const churnRate = totalTenants > 0 ? ((churnedTenants / totalTenants) * 100).toFixed(1) : 0;
    
    // Average Revenue Per User (ARPU)
    const arpu = activeTenants > 0 ? Math.round(currentMrr / activeTenants) : 0;
    
    // Lifetime Value estimate (ARPU * avg lifetime months, assuming 24 month avg)
    const avgLifetimeMonths = 24;
    const ltv = arpu * avgLifetimeMonths;
    
    // Customer Acquisition Cost placeholder (would need actual data)
    const cac = 150; // Estimated
    const ltvCacRatio = cac > 0 ? (ltv / cac).toFixed(1) : 0;
    
    // Trial conversion rate (active / (active + trial)) - simplified
    const conversionRate = (activeTenants + trialTenants) > 0 
      ? ((activeTenants / (activeTenants + trialTenants + churnedTenants)) * 100).toFixed(0) 
      : 0;
    
    // Net Revenue Retention (simplified - would need monthly cohort data)
    // Using: (current MRR from existing customers) / (MRR from same customers last month)
    const nrr = previousMrr > 0 ? (((currentMrr) / previousMrr) * 100).toFixed(0) : 100;
    
    // Revenue by vertical for chart
    const revenueByVertical = db.prepare(`
      SELECT vertical, 
             SUM(mrr) as mrr, 
             COUNT(*) as tenants,
             SUM(total_revenue) as total_revenue
      FROM tenants 
      WHERE status = 'active'
      GROUP BY vertical
      ORDER BY mrr DESC
    `).all();
    
    // Monthly metrics for detailed chart
    const monthlyMetrics = mrrHistory.map((h, i) => {
      const prev = mrrHistory[i - 1];
      return {
        ...h,
        growth: prev ? (((h.total_mrr - prev.total_mrr) / prev.total_mrr) * 100).toFixed(1) : 0,
        net_new: (h.new_tenants || 0) - (h.churned_tenants || 0)
      };
    });
    
    res.json({
      tenants: tenantStats,
      verticals: verticalBreakdown,
      plans: planBreakdown,
      health: healthBreakdown,
      mrr_history: monthlyMetrics,
      platform: platformStats,
      recent_activity: recentActivity,
      arr: (tenantStats.total_mrr || 0) * 12,
      mrr_growth: parseFloat(mrrGrowth),
      // INVESTOR METRICS
      investor_metrics: {
        arpu: arpu,
        ltv: ltv,
        cac: cac,
        ltv_cac_ratio: parseFloat(ltvCacRatio),
        churn_rate: parseFloat(churnRate),
        conversion_rate: parseFloat(conversionRate),
        nrr: parseFloat(nrr),
        gross_margin: 85, // SaaS standard
        payback_months: cac > 0 ? Math.ceil(cac / arpu) : 0
      },
      revenue_by_vertical: revenueByVertical
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get All Tenants
app.get('/api/super-admin/tenants', authenticateSuperAdmin, (req, res) => {
  try {
    const { status, vertical, search } = req.query;
    let query = 'SELECT * FROM tenants WHERE 1=1';
    const params = [];
    
    if (status) {
      query += ' AND status = ?';
      params.push(status);
    }
    if (vertical) {
      query += ' AND vertical = ?';
      params.push(vertical);
    }
    if (search) {
      query += ' AND (name LIKE ? OR owner_email LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    
    query += ' ORDER BY created_at DESC';
    
    const tenants = db.prepare(query).all(...params);
    res.json(tenants);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Single Tenant
app.get('/api/super-admin/tenants/:id', authenticateSuperAdmin, (req, res) => {
  try {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }
    res.json(tenant);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create Tenant
app.post('/api/super-admin/tenants', authenticateSuperAdmin, (req, res) => {
  try {
    const { name, slug, vertical, plan, owner_name, owner_email, phone, city, state } = req.body;
    
    // Check slug uniqueness
    const existing = db.prepare('SELECT id FROM tenants WHERE slug = ?').get(slug);
    if (existing) {
      return res.status(400).json({ error: 'Tenant slug already exists' });
    }
    
    const mrr = plan === 'starter' ? 149 : plan === 'professional' ? 299 : plan === 'enterprise' ? 499 : 0;
    const trialEnds = plan === 'trial' ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString() : null;
    
    const result = db.prepare(`
      INSERT INTO tenants (name, slug, vertical, status, plan, owner_name, owner_email, phone, city, state, mrr, trial_ends_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, slug, vertical || 'auto', 'active', plan || 'professional', owner_name, owner_email, phone, city, state, mrr, trialEnds);
    
    // Log the action
    db.prepare(`INSERT INTO audit_logs (action, entity_type, entity_id, new_values) VALUES (?, ?, ?, ?)`).run('tenant_created', 'tenant', result.lastInsertRowid, JSON.stringify(req.body));
    
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(tenant);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update Tenant
app.put('/api/super-admin/tenants/:id', authenticateSuperAdmin, (req, res) => {
  try {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }
    
    const { name, vertical, status, plan, owner_name, owner_email, phone, city, state } = req.body;
    const mrr = plan === 'starter' ? 149 : plan === 'professional' ? 299 : plan === 'enterprise' ? 499 : tenant.mrr;
    
    db.prepare(`
      UPDATE tenants SET name = ?, vertical = ?, status = ?, plan = ?, owner_name = ?, owner_email = ?, phone = ?, city = ?, state = ?, mrr = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(name || tenant.name, vertical || tenant.vertical, status || tenant.status, plan || tenant.plan, owner_name || tenant.owner_name, owner_email || tenant.owner_email, phone || tenant.phone, city || tenant.city, state || tenant.state, mrr, req.params.id);
    
    // Log the action
    db.prepare(`INSERT INTO audit_logs (action, entity_type, entity_id, old_values, new_values) VALUES (?, ?, ?, ?, ?)`).run('tenant_updated', 'tenant', req.params.id, JSON.stringify(tenant), JSON.stringify(req.body));
    
    const updated = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete Tenant
app.delete('/api/super-admin/tenants/:id', authenticateSuperAdmin, (req, res) => {
  try {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }
    
    db.prepare('DELETE FROM tenants WHERE id = ?').run(req.params.id);
    
    // Log the action
    db.prepare(`INSERT INTO audit_logs (action, entity_type, entity_id, old_values) VALUES (?, ?, ?, ?)`).run('tenant_deleted', 'tenant', req.params.id, JSON.stringify(tenant));
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Impersonate Tenant (creates a temporary session)
app.post('/api/super-admin/tenants/:id/impersonate', authenticateSuperAdmin, (req, res) => {
  try {
    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }
    
    // Get or create admin user for this tenant
    let user = db.prepare('SELECT * FROM users WHERE role = ? LIMIT 1').get('admin');
    if (!user) {
      return res.status(400).json({ error: 'No admin user available' });
    }
    
    // Create impersonation session
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(); // 2 hours
    
    db.prepare(`INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)`).run(user.id, token, expiresAt);
    
    // Log the action
    db.prepare(`INSERT INTO audit_logs (tenant_id, action, entity_type, entity_id, new_values) VALUES (?, ?, ?, ?, ?)`).run(tenant.id, 'tenant_impersonation', 'tenant', tenant.id, JSON.stringify({ mode: req.body.mode || 'full' }));
    
    res.json({
      token,
      tenant,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        first_name: user.first_name,
        last_name: user.last_name
      },
      mode: req.body.mode || 'full',
      expires_at: expiresAt
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Audit Logs
app.get('/api/super-admin/audit-logs', authenticateSuperAdmin, (req, res) => {
  try {
    const { tenant_id, action, limit = 50 } = req.query;
    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];
    
    if (tenant_id) {
      query += ' AND tenant_id = ?';
      params.push(tenant_id);
    }
    if (action) {
      query += ' AND action = ?';
      params.push(action);
    }
    
    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(parseInt(limit));
    
    const logs = db.prepare(query).all(...params);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============ CUSTOMER PORTAL ============
// Generate portal access link for a customer (staff action)
app.post('/api/portal/generate', authenticate, (req, res) => {
  try {
    const { customer_id, expires_days = 30 } = req.body;
    
    if (!customer_id) {
      return res.status(400).json({ error: 'Customer ID required' });
    }
    
    // Verify customer exists
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer_id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    
    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + expires_days * 24 * 60 * 60 * 1000).toISOString();
    
    // Invalidate any existing tokens for this customer
    db.prepare('DELETE FROM portal_access_tokens WHERE customer_id = ?').run(customer_id);
    
    // Create new token
    db.prepare(`
      INSERT INTO portal_access_tokens (customer_id, token, expires_at, created_by)
      VALUES (?, ?, ?, ?)
    `).run(customer_id, token, expiresAt, req.user.id);
    
    res.json({
      success: true,
      portal_url: `/portal/${token}`,
      expires_at: expiresAt,
      customer: {
        id: customer.id,
        name: `${customer.first_name} ${customer.last_name}`,
        email: customer.email
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get portal access status for a customer
app.get('/api/portal/status/:customerId', authenticate, (req, res) => {
  try {
    const token = db.prepare(`
      SELECT * FROM portal_access_tokens 
      WHERE customer_id = ? AND expires_at > datetime('now')
      ORDER BY created_at DESC LIMIT 1
    `).get(req.params.customerId);
    
    if (token) {
      res.json({
        has_active_link: true,
        portal_url: `/portal/${token.token}`,
        expires_at: token.expires_at,
        access_count: token.access_count,
        last_accessed: token.accessed_at
      });
    } else {
      res.json({ has_active_link: false });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Revoke portal access for a customer
app.delete('/api/portal/revoke/:customerId', authenticate, (req, res) => {
  try {
    db.prepare('DELETE FROM portal_access_tokens WHERE customer_id = ?').run(req.params.customerId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public portal endpoint - validate token and get customer data
app.get('/api/portal/access/:token', (req, res) => {
  try {
    const access = db.prepare(`
      SELECT pat.*, c.first_name, c.last_name, c.email, c.phone, c.vertical,
             c.address, c.city, c.state, c.zip, c.company_name
      FROM portal_access_tokens pat
      JOIN customers c ON pat.customer_id = c.id
      WHERE pat.token = ? AND pat.expires_at > datetime('now')
    `).get(req.params.token);
    
    if (!access) {
      return res.status(401).json({ error: 'Invalid or expired portal link' });
    }
    
    // Update access tracking
    db.prepare(`
      UPDATE portal_access_tokens 
      SET accessed_at = CURRENT_TIMESTAMP, access_count = access_count + 1
      WHERE token = ?
    `).run(req.params.token);
    
    // Get customer's vehicles/assets
    const vehicles = db.prepare(`
      SELECT * FROM vehicles WHERE customer_id = ? ORDER BY created_at DESC
    `).all(access.customer_id);
    
    // Get work order history with line items
    const orders = db.prepare(`
      SELECT ro.*, v.year, v.make, v.model, v.license_plate
      FROM repair_orders ro
      LEFT JOIN vehicles v ON ro.vehicle_id = v.id
      WHERE ro.customer_id = ?
      ORDER BY ro.created_at DESC
    `).all(access.customer_id);
    
    // Get line items for each order
    const ordersWithItems = orders.map(order => {
      const items = db.prepare('SELECT * FROM order_line_items WHERE order_id = ?').all(order.id);
      return { ...order, line_items: items };
    });
    
    // Get upcoming appointments
    const appointments = db.prepare(`
      SELECT a.*, v.year, v.make, v.model
      FROM appointments a
      LEFT JOIN vehicles v ON a.vehicle_id = v.id
      WHERE a.customer_id = ? AND a.scheduled_date >= date('now')
      ORDER BY a.scheduled_date ASC, a.scheduled_time ASC
    `).all(access.customer_id);
    
    res.json({
      customer: {
        id: access.customer_id,
        first_name: access.first_name,
        last_name: access.last_name,
        email: access.email,
        phone: access.phone,
        address: access.address,
        city: access.city,
        state: access.state,
        zip: access.zip,
        company_name: access.company_name,
        vertical: access.vertical
      },
      vehicles,
      orders: ordersWithItems,
      appointments,
      portal_expires: access.expires_at
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve customer portal
app.get('/portal/:token', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/portal.html'));
});

// Serve admin console
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/admin.html'));
});

// Catch-all for SPA routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`🚗 TradeFlo Pro API running on http://localhost:${PORT}`);
});
