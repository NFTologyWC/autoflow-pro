const Database = require('better-sqlite3');
const path = require('path');

// Create database in data directory
const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../data/autoflow.db');
const fs = require('fs');
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

// Create all tables
const schema = `
-- Customers table
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT,
  phone_secondary TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  company_name TEXT,
  date_of_birth DATE,
  drivers_license TEXT,
  referral_source TEXT,
  marketing_opt_in INTEGER DEFAULT 1,
  total_spent REAL DEFAULT 0,
  visit_count INTEGER DEFAULT 0,
  notes TEXT,
  preferred_contact TEXT DEFAULT 'phone',
  vertical TEXT DEFAULT 'auto',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Vehicles table
CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  year INTEGER,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  trim TEXT,
  vin TEXT UNIQUE,
  license_plate TEXT,
  color TEXT,
  engine TEXT,
  transmission TEXT,
  mileage INTEGER,
  notes TEXT,
  vertical TEXT DEFAULT 'auto',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

-- Repair Orders table
CREATE TABLE IF NOT EXISTS repair_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT UNIQUE NOT NULL,
  customer_id INTEGER NOT NULL,
  vehicle_id INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',
  priority TEXT DEFAULT 'normal',
  description TEXT,
  diagnosis TEXT,
  technician TEXT,
  estimated_completion DATETIME,
  actual_completion DATETIME,
  labor_hours REAL DEFAULT 0,
  labor_rate REAL DEFAULT 95.00,
  parts_total REAL DEFAULT 0,
  labor_total REAL DEFAULT 0,
  tax_rate REAL DEFAULT 0.08,
  tax_total REAL DEFAULT 0,
  discount REAL DEFAULT 0,
  grand_total REAL DEFAULT 0,
  payment_status TEXT DEFAULT 'unpaid',
  payment_method TEXT,
  notes TEXT,
  vertical TEXT DEFAULT 'auto',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);

-- Repair Order Line Items
CREATE TABLE IF NOT EXISTS order_line_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity REAL DEFAULT 1,
  unit_price REAL NOT NULL,
  total REAL NOT NULL,
  part_number TEXT,
  labor_hours REAL,
  technician TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES repair_orders(id) ON DELETE CASCADE
);

-- Inventory table
CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  part_number TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  subcategory TEXT,
  manufacturer TEXT,
  manufacturer_part_number TEXT,
  supplier TEXT,
  supplier_part_number TEXT,
  upc_barcode TEXT,
  image_url TEXT,
  cost REAL DEFAULT 0,
  price REAL DEFAULT 0,
  core_charge REAL DEFAULT 0,
  quantity_on_hand INTEGER DEFAULT 0,
  quantity_reserved INTEGER DEFAULT 0,
  quantity_on_order INTEGER DEFAULT 0,
  reorder_point INTEGER DEFAULT 5,
  reorder_quantity INTEGER DEFAULT 10,
  min_stock INTEGER DEFAULT 0,
  max_stock INTEGER DEFAULT 100,
  bin_location TEXT,
  warehouse_location TEXT,
  weight_lbs REAL,
  warranty_months INTEGER,
  compatible_vehicles TEXT,
  notes TEXT,
  is_active INTEGER DEFAULT 1,
  vertical TEXT DEFAULT 'auto',
  last_ordered DATETIME,
  last_received DATETIME,
  last_sold DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Appointments table
CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  vehicle_id INTEGER,
  title TEXT NOT NULL,
  description TEXT,
  scheduled_date DATE NOT NULL,
  scheduled_time TIME NOT NULL,
  duration_minutes INTEGER DEFAULT 60,
  status TEXT DEFAULT 'scheduled',
  reminder_sent INTEGER DEFAULT 0,
  notes TEXT,
  vertical TEXT DEFAULT 'auto',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id)
);

-- Messages table for SMS/Email tracking
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  direction TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT DEFAULT 'sent',
  sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  read_at DATETIME,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);

-- Message Templates
CREATE TABLE IF NOT EXISTS message_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT DEFAULT 'general',
  subject TEXT,
  body TEXT NOT NULL,
  variables TEXT,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Services catalog
CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  base_price REAL,
  estimated_hours REAL,
  parts_included TEXT,
  active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Technicians
CREATE TABLE IF NOT EXISTS technicians (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  specialties TEXT,
  hourly_rate REAL DEFAULT 95.00,
  active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- QuickBooks sync log
CREATE TABLE IF NOT EXISTS quickbooks_sync (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  qb_id TEXT,
  sync_status TEXT,
  last_synced DATETIME,
  error_message TEXT
);

-- Suppliers table
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT UNIQUE,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  fax TEXT,
  website TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  account_number TEXT,
  payment_terms TEXT DEFAULT 'Net 30',
  tax_id TEXT,
  notes TEXT,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Purchase Orders table
CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_number TEXT UNIQUE NOT NULL,
  supplier_id INTEGER NOT NULL,
  status TEXT DEFAULT 'draft',
  order_date DATE,
  expected_date DATE,
  received_date DATE,
  subtotal REAL DEFAULT 0,
  tax_rate REAL DEFAULT 0,
  tax_total REAL DEFAULT 0,
  shipping REAL DEFAULT 0,
  grand_total REAL DEFAULT 0,
  notes TEXT,
  created_by TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

-- Purchase Order Line Items
CREATE TABLE IF NOT EXISTS purchase_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_order_id INTEGER NOT NULL,
  inventory_id INTEGER,
  part_number TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity_ordered INTEGER NOT NULL,
  quantity_received INTEGER DEFAULT 0,
  unit_cost REAL NOT NULL,
  total REAL NOT NULL,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (inventory_id) REFERENCES inventory(id)
);

-- Supplier Parts (link parts to multiple suppliers with pricing)
CREATE TABLE IF NOT EXISTS supplier_parts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id INTEGER NOT NULL,
  inventory_id INTEGER NOT NULL,
  supplier_part_number TEXT,
  cost REAL NOT NULL,
  lead_time_days INTEGER DEFAULT 1,
  min_order_qty INTEGER DEFAULT 1,
  is_preferred INTEGER DEFAULT 0,
  last_ordered DATE,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
  FOREIGN KEY (inventory_id) REFERENCES inventory(id) ON DELETE CASCADE,
  UNIQUE(supplier_id, inventory_id)
);

-- Users table for authentication
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  email TEXT UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee',
  is_active INTEGER DEFAULT 1,
  last_login DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token TEXT UNIQUE NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Tenants table (for Super Admin multi-tenant management)
CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  vertical TEXT DEFAULT 'auto',
  status TEXT DEFAULT 'active',
  plan TEXT DEFAULT 'professional',
  owner_name TEXT,
  owner_email TEXT,
  phone TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip TEXT,
  logo_url TEXT,
  settings TEXT,
  mrr REAL DEFAULT 0,
  trial_ends_at DATETIME,
  -- Health metrics
  last_active_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  users_count INTEGER DEFAULT 1,
  orders_this_month INTEGER DEFAULT 0,
  total_orders INTEGER DEFAULT 0,
  total_revenue REAL DEFAULT 0,
  health_score TEXT DEFAULT 'healthy',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- MRR History (for trend charts)
CREATE TABLE IF NOT EXISTS mrr_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recorded_date DATE NOT NULL,
  total_mrr REAL DEFAULT 0,
  total_tenants INTEGER DEFAULT 0,
  new_tenants INTEGER DEFAULT 0,
  churned_tenants INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Super Admin Sessions (separate from tenant sessions)
CREATE TABLE IF NOT EXISTS super_admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT UNIQUE NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Audit Log (for enterprise compliance)
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  old_values TEXT,
  new_values TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Order Photos (for job documentation, audits, proof of work)
CREATE TABLE IF NOT EXISTS order_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  filename TEXT NOT NULL,
  original_name TEXT,
  mime_type TEXT DEFAULT 'image/jpeg',
  file_size INTEGER,
  caption TEXT,
  photo_type TEXT DEFAULT 'general',
  taken_by TEXT,
  data BLOB NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES repair_orders(id) ON DELETE CASCADE
);

-- Customer Portal Access Tokens (for read-only service history access)
CREATE TABLE IF NOT EXISTS portal_access_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  token TEXT UNIQUE NOT NULL,
  expires_at DATETIME NOT NULL,
  created_by INTEGER,
  accessed_at DATETIME,
  access_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_vehicles_customer ON vehicles(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON repair_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_vehicle ON repair_orders(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON repair_orders(status);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_inventory_part ON inventory(part_number);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_orders(status);
CREATE INDEX IF NOT EXISTS idx_supplier_parts ON supplier_parts(supplier_id, inventory_id);
CREATE INDEX IF NOT EXISTS idx_customers_vertical ON customers(vertical);
CREATE INDEX IF NOT EXISTS idx_vehicles_vertical ON vehicles(vertical);
CREATE INDEX IF NOT EXISTS idx_orders_vertical ON repair_orders(vertical);
CREATE INDEX IF NOT EXISTS idx_inventory_vertical ON inventory(vertical);
CREATE INDEX IF NOT EXISTS idx_appointments_vertical ON appointments(vertical);
CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_vertical ON tenants(vertical);
CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant ON audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_order_photos_order ON order_photos(order_id);
CREATE INDEX IF NOT EXISTS idx_portal_tokens_customer ON portal_access_tokens(customer_id);
CREATE INDEX IF NOT EXISTS idx_portal_tokens_token ON portal_access_tokens(token);
`;

db.exec(schema);

module.exports = db;
