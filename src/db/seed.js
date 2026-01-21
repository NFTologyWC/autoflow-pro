const db = require('./schema');
const bcrypt = require('bcryptjs');

// Check if already seeded
const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
if (existingUsers.count > 0) {
  console.log('Database already seeded, skipping...');
  process.exit(0);
}

console.log('Seeding BUSY SHOP demo data...\n');

// =============================================================================
// HELPERS
// =============================================================================
const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString();
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// =============================================================================
// USERS & TECHNICIANS
// =============================================================================
const pwHash = bcrypt.hashSync('admin123', 10);
const empHash = bcrypt.hashSync('employee123', 10);

db.prepare(`INSERT INTO users (username, password_hash, email, first_name, last_name, role) VALUES (?, ?, ?, ?, ?, ?)`).run('admin', pwHash, 'admin@tradeflo.com', 'Will', 'Reynolds', 'admin');
db.prepare(`INSERT INTO users (username, password_hash, email, first_name, last_name, role) VALUES (?, ?, ?, ?, ?, ?)`).run('mike', empHash, 'mike@tradeflo.com', 'Mike', 'Johnson', 'employee');
db.prepare(`INSERT INTO users (username, password_hash, email, first_name, last_name, role) VALUES (?, ?, ?, ?, ?, ?)`).run('sarah', empHash, 'sarah@tradeflo.com', 'Sarah', 'Williams', 'employee');

const techData = [
  ['Mike Johnson', 'mike@shop.com', '555-0101', 'Engine, Brakes', 95],
  ['Carlos Rodriguez', 'carlos@shop.com', '555-0102', 'Transmission', 105],
  ['James Mitchell', 'james@shop.com', '555-0201', 'AC Systems', 110],
  ['Robert Chen', 'robert@shop.com', '555-0202', 'Furnaces', 100],
  ['David Martinez', 'david@shop.com', '555-0301', 'Water Heaters', 95],
  ['Kevin Brown', 'kevin@shop.com', '555-0302', 'Drain Cleaning', 105],
  ['Thomas Wilson', 'thomas@shop.com', '555-0401', 'Panel Upgrades', 115],
  ['Ryan Taylor', 'ryan@shop.com', '555-0402', 'EV Chargers', 120],
  ['Jose Garcia', 'jose@shop.com', '555-0501', 'Lawn Care', 65],
  ['Marcus Thompson', 'marcus@shop.com', '555-0502', 'Tree Service', 75],
];
techData.forEach(t => db.prepare(`INSERT INTO technicians (name, email, phone, specialties, hourly_rate) VALUES (?, ?, ?, ?, ?)`).run(...t));

// =============================================================================
// PREPARED STATEMENTS
// =============================================================================
const insCustomer = db.prepare(`INSERT INTO customers (first_name, last_name, email, phone, address, city, state, zip, company_name, notes, vertical, visit_count, total_spent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insVehicle = db.prepare(`INSERT INTO vehicles (customer_id, year, make, model, trim, vin, license_plate, color, engine, transmission, mileage, vertical) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insOrder = db.prepare(`INSERT INTO repair_orders (order_number, customer_id, vehicle_id, status, priority, description, diagnosis, technician, labor_hours, labor_rate, parts_total, labor_total, tax_rate, tax_total, grand_total, payment_status, payment_method, vertical, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insLineItem = db.prepare(`INSERT INTO order_line_items (order_id, type, description, quantity, unit_price, total) VALUES (?, ?, ?, ?, ?, ?)`);
const insAppt = db.prepare(`INSERT INTO appointments (customer_id, vehicle_id, title, description, scheduled_date, scheduled_time, duration_minutes, status, vertical) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insInventory = db.prepare(`INSERT INTO inventory (part_number, name, category, manufacturer, cost, price, quantity_on_hand, reorder_point, vertical) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);

let orderNum = 10000;

// =============================================================================
// GENERATE VERTICAL DATA - EACH VERTICAL GETS FULL BUSY SHOP
// =============================================================================

const verticals = {
  auto: {
    city: 'Austin', state: 'TX', laborRate: 95,
    techs: ['Mike Johnson', 'Carlos Rodriguez'],
    customers: [
      { first: 'Williams', last: 'Construction', company: 'Williams Construction LLC', notes: 'Fleet - 5 trucks. Net 30.', visits: 8 },
      { first: 'John', last: 'Smith', notes: 'Loyal customer. Prefers synthetic.', visits: 6 },
      { first: 'Emily', last: 'Davis', notes: 'Family - 2 vehicles.', visits: 5 },
      { first: 'Express', last: 'Delivery', company: 'Express Delivery Co', notes: 'Fleet - 6 vans. Priority.', visits: 7 },
      { first: 'Michael', last: 'Chen', company: 'TechStartup Inc', notes: 'Tesla owner.', visits: 3 },
      { first: 'Sarah', last: 'Johnson', notes: 'Budget conscious.', visits: 4 },
      { first: 'Robert', last: 'Anderson', company: 'Anderson Law', notes: 'Mercedes owner.', visits: 5 },
      { first: 'Maria', last: 'Garcia', notes: 'Single mom. Flexible.', visits: 4 },
      { first: 'David', last: 'Wilson', notes: 'Classic car guy.', visits: 3 },
      { first: 'Jennifer', last: 'Brown', notes: 'Teacher. After school.', visits: 4 },
      { first: 'James', last: 'Miller', company: 'Miller Landscaping', notes: 'Work truck.', visits: 3 },
      { first: 'Linda', last: 'Taylor', notes: 'Retired. Flexible.', visits: 2 },
    ],
    vehicles: [
      [0, 2022, 'Ford', 'F-250', 'XLT', 'White', '6.7L Diesel', 67000],
      [0, 2021, 'Ford', 'F-150', 'XLT', 'White', '3.5L EcoBoost', 82000],
      [0, 2020, 'Ford', 'Transit', '250', 'White', '3.5L V6', 95000],
      [1, 2021, 'Toyota', 'Camry', 'SE', 'Silver', '2.5L 4-Cyl', 48000],
      [2, 2020, 'Honda', 'CR-V', 'EX-L', 'Blue', '1.5L Turbo', 55000],
      [2, 2019, 'Honda', 'Accord', 'Sport', 'Black', '1.5L Turbo', 62000],
      [3, 2021, 'Ford', 'Transit Connect', 'XL', 'White', '2.0L 4-Cyl', 78000],
      [3, 2021, 'Ford', 'Transit Connect', 'XL', 'White', '2.0L 4-Cyl', 81000],
      [3, 2020, 'Ram', 'ProMaster City', 'Base', 'White', '2.4L 4-Cyl', 92000],
      [4, 2023, 'Tesla', 'Model 3', 'Long Range', 'Red', 'Electric', 18000],
      [5, 2017, 'Nissan', 'Altima', '2.5 S', 'Gray', '2.5L 4-Cyl', 98000],
      [6, 2022, 'Mercedes', 'E350', '4MATIC', 'Black', '2.0L Turbo', 32000],
      [7, 2018, 'Toyota', 'RAV4', 'XLE', 'Red', '2.5L 4-Cyl', 75000],
      [8, 1967, 'Ford', 'Mustang', 'GT', 'Blue', '289 V8', 89000],
      [8, 2020, 'Chevy', 'Silverado', '1500 LT', 'Black', '5.3L V8', 45000],
      [9, 2019, 'Subaru', 'Outback', 'Premium', 'Green', '2.5L Boxer', 58000],
      [10, 2021, 'Toyota', 'Tacoma', 'SR5', 'White', '3.5L V6', 52000],
      [11, 2020, 'Lexus', 'RX350', 'Base', 'Silver', '3.5L V6', 38000],
    ],
    services: [
      ['Full synthetic oil change', 'Completed 5W-30 synthetic. Filter replaced. Fluids topped.', 0.5, 65],
      ['Conventional oil change', 'Oil and filter changed. Multi-point inspection normal.', 0.5, 45],
      ['Tire rotation and balance', 'Rotated all four. Balanced front. Tread good.', 0.5, 0],
      ['Front brake pads', 'Replaced front pads. Rotors within spec.', 1.5, 145],
      ['Complete brake service', 'All pads replaced. Rotors resurfaced. Fluid flush.', 3.0, 380],
      ['Check engine light - P0420', 'Catalyst efficiency code. Recommend inspection.', 1.0, 0],
      ['AC recharge', 'Evacuated and recharged. 1.5 lbs R-134a.', 1.5, 85],
      ['Battery replacement', 'New battery installed. Charging system good.', 0.5, 185],
      ['Transmission service', 'Fluid drained and filled. Filter replaced.', 1.5, 180],
      ['60K mile service', 'Spark plugs, filters, fluids, belts. Complete.', 4.0, 380],
      ['Timing belt replacement', 'Belt, tensioner, water pump. Good for 100K.', 5.0, 520],
      ['Wheel alignment', 'Four-wheel alignment. Specs in range.', 1.0, 0],
    ],
    inventory: [
      ['OIL-5W30', 'Synthetic Oil 5W-30 5qt', 'Fluids', 'Mobil 1', 28, 45, 24, 10],
      ['FLT-OIL-T', 'Oil Filter Toyota', 'Filters', 'Denso', 6.5, 13, 15, 8],
      ['FLT-OIL-H', 'Oil Filter Honda', 'Filters', 'Fram', 5.5, 12, 12, 8],
      ['BRK-PAD-F', 'Ceramic Brake Pads Front', 'Brakes', 'Wagner', 35, 65, 3, 6], // LOW
      ['BRK-PAD-R', 'Brake Pads Rear', 'Brakes', 'Wagner', 30, 55, 8, 4],
      ['BRK-ROT', 'Brake Rotor Front', 'Brakes', 'ACDelco', 45, 75, 6, 4],
      ['BAT-AGM', 'AGM Battery H6', 'Electrical', 'Optima', 180, 275, 1, 2], // LOW
      ['SPK-IR', 'Iridium Spark Plugs 4pk', 'Ignition', 'NGK', 32, 56, 10, 6],
    ],
    apptTitles: ['Oil Change', 'Brake Inspection', 'Check Engine Light', '60K Service', 'AC Service'],
  },
  
  hvac: {
    city: 'Phoenix', state: 'AZ', laborRate: 110,
    techs: ['James Mitchell', 'Robert Chen'],
    customers: [
      { first: 'Thompson', last: 'Properties', company: 'Thompson Properties LLC', notes: 'Property mgmt - 12 units.', visits: 10 },
      { first: 'Martinez', last: 'Restaurant', company: 'Martinez Restaurant Group', notes: 'Restaurant HVAC critical.', visits: 8 },
      { first: 'Sunset', last: 'Apartments', company: 'Sunset Apartments LLC', notes: '24-unit complex. Quarterly PM.', visits: 9 },
      { first: 'Robert', last: 'Anderson', notes: 'Annual maintenance plan.', visits: 5 },
      { first: 'Jennifer', last: 'Martinez', notes: 'Older system - replacement soon.', visits: 4 },
      { first: 'William', last: 'Thompson', notes: 'Senior. Fixed income.', visits: 3 },
      { first: 'Lisa', last: 'Garcia', notes: 'New homeowner.', visits: 3 },
      { first: 'David', last: 'Kim', company: 'Kim Dental', notes: 'Dental office - critical.', visits: 6 },
      { first: 'Carol', last: 'White', notes: 'Elderly couple.', visits: 4 },
      { first: 'First', last: 'Baptist Church', company: 'First Baptist Church', notes: '15-ton RTU.', visits: 5 },
      { first: 'Valley', last: 'Medical', company: 'Valley Medical Clinic', notes: 'Medical facility.', visits: 4 },
    ],
    vehicles: [
      [0, 2019, 'Carrier', '24ACC636', '3-Ton', 'Gray', '36,000 BTU', 0],
      [0, 2018, 'Trane', 'XR15', '4-Ton', 'Gray', '48,000 BTU', 0],
      [0, 2020, 'Carrier', '24ACC648', '4-Ton', 'Gray', '48,000 BTU', 0],
      [1, 2021, 'Lennox', 'XC21', '5-Ton', 'Gray', '60,000 BTU', 0],
      [1, 2019, 'Carrier', '50XC', '7.5-Ton', 'Gray', '90,000 BTU', 0],
      [2, 2018, 'Carrier', 'Commercial', 'RTU-1', 'Gray', '120,000 BTU', 0],
      [2, 2018, 'Carrier', 'Commercial', 'RTU-2', 'Gray', '120,000 BTU', 0],
      [3, 2020, 'Trane', 'XR15', '3-Ton', 'Gray', '36,000 BTU', 0],
      [4, 2012, 'Rheem', 'RAPM', '3-Ton', 'Rust', '36,000 BTU', 0],
      [5, 2015, 'Goodman', 'GSX13', '2.5-Ton', 'Gray', '30,000 BTU', 0],
      [6, 2022, 'Carrier', 'Infinity', '3-Ton', 'Gray', '36,000 BTU', 0],
      [7, 2020, 'Daikin', 'DX20VC', '4-Ton', 'Gray', '48,000 BTU', 0],
      [8, 2016, 'Lennox', 'XC14', '2.5-Ton', 'Gray', '30,000 BTU', 0],
      [9, 2019, 'Trane', 'Voyager', '15-Ton', 'Gray', '180,000 BTU', 0],
      [10, 2017, 'Carrier', '50XC', '5-Ton', 'Gray', '60,000 BTU', 0],
    ],
    services: [
      ['Spring AC tune-up', 'Cleaned coils, checked refrigerant, tested electrical.', 1.5, 35],
      ['Fall heating tune-up', 'Cleaned burners, checked heat exchanger. CO passed.', 1.5, 25],
      ['AC not cooling - low ref', 'Found leak at valve. Repaired. Added 2 lbs R-410A.', 2.0, 145],
      ['Furnace not igniting', 'Replaced hot surface ignitor. Heating normal.', 1.0, 85],
      ['Condenser fan motor', 'Motor seized. Replaced OEM. Capacitor good.', 1.5, 195],
      ['Thermostat replacement', 'Installed Honeywell T6 Pro WiFi.', 1.0, 165],
      ['Capacitor replacement', 'Dual run cap failed. Replaced 45/5 MFD.', 0.75, 45],
      ['Blower motor replacement', 'Blower noisy, high amps. Replaced.', 2.0, 285],
      ['Refrigerant leak repair', 'Leak at evap coil. Repaired and recharged.', 3.0, 220],
      ['Commercial PM quarterly', 'PM on RTU. Filters, belts, refrigerant.', 2.0, 85],
    ],
    inventory: [
      ['REF-410A', 'R-410A Refrigerant 25lb', 'Refrigerants', 'Chemours', 125, 225, 4, 3],
      ['FLT-MERV13', 'MERV 13 Filter 20x25x4', 'Filters', 'Honeywell', 18, 35, 18, 10],
      ['CAP-45/5', 'Dual Run Cap 45/5 MFD', 'Electrical', 'Supco', 12, 35, 6, 4],
      ['IGN-HSI', 'Hot Surface Ignitor', 'Ignition', 'White-Rodgers', 28, 65, 2, 3], // LOW
      ['MTR-COND', 'Condenser Fan Motor 1/4HP', 'Motors', 'US Motors', 95, 175, 3, 2],
      ['TSTAT-WIFI', 'WiFi Thermostat T6', 'Controls', 'Honeywell', 85, 165, 4, 2],
      ['FLT-20x20', 'Filter 20x20x1', 'Filters', 'Honeywell', 5, 12, 25, 15],
    ],
    apptTitles: ['Spring Tune-up', 'AC Repair', 'New System Quote', 'PM Service', 'Heating Check'],
  },
  
  plumbing: {
    city: 'Denver', state: 'CO', laborRate: 95,
    techs: ['David Martinez', 'Kevin Brown'],
    customers: [
      { first: 'Lee', last: 'Restaurant Group', company: 'Lee Restaurant Group', notes: 'Monthly grease trap. 3 locations.', visits: 9 },
      { first: 'Wilson', last: 'Property Mgmt', company: 'Wilson Property Mgmt', notes: 'Manages 8 units. Fast turnaround.', visits: 8 },
      { first: 'Metro', last: 'Office Complex', company: 'Metro Office Complex', notes: '12-story. After hours OK.', visits: 7 },
      { first: 'Amanda', last: 'Brown', notes: '1950s home. Cast iron drains.', visits: 5 },
      { first: 'Michelle', last: 'Taylor', notes: 'Slab leak history. Repipe candidate.', visits: 4 },
      { first: 'Oak', last: 'Elementary', company: 'Oak Elementary School', notes: 'School - work during breaks.', visits: 4 },
      { first: 'James', last: 'Martinez', notes: 'DIYer. Calls when stuck.', visits: 3 },
      { first: 'Sarah', last: 'Kim', notes: 'Rental owner - 2 units.', visits: 5 },
      { first: 'Christopher', last: 'Lee', notes: 'New construction warranty.', visits: 2 },
      { first: 'Linda', last: 'Chen', notes: 'Condo association president.', visits: 3 },
      { first: 'Riverside', last: 'Apartments', company: 'Riverside Apartments', notes: '48 units. Emergency contract.', visits: 6 },
    ],
    vehicles: [
      [0, 1995, 'Commercial', 'Restaurant', 'Main', 'n/a', 'Copper Supply', 0],
      [0, 2005, 'Commercial', 'Restaurant', 'East', 'n/a', 'Copper Supply', 0],
      [0, 2010, 'Commercial', 'Restaurant', 'West', 'n/a', 'PEX Supply', 0],
      [1, 1985, 'Residential', 'Duplex', '4-plex', 'n/a', 'Copper/Galv', 0],
      [1, 1990, 'Residential', '4-plex', 'Units A-D', 'n/a', 'Copper', 0],
      [2, 2000, 'Commercial', 'Office Tower', '12 floors', 'n/a', 'Copper', 0],
      [3, 1952, 'Residential', 'Single Family', '1,800 sqft', 'n/a', 'Galvanized', 0],
      [4, 1978, 'Residential', 'Ranch', '2,100 sqft', 'n/a', 'Copper/Galv', 0],
      [5, 1975, 'Commercial', 'School', '45,000 sqft', 'n/a', 'Copper', 0],
      [6, 2010, 'Residential', 'Single Family', '2,400 sqft', 'n/a', 'PEX', 0],
      [7, 1988, 'Residential', 'Duplex', 'Units A/B', 'n/a', 'Copper', 0],
      [7, 1992, 'Residential', 'Single Family', '1,600 sqft', 'n/a', 'Copper', 0],
      [8, 2024, 'Residential', 'New Build', '3,200 sqft', 'n/a', 'PEX', 0],
      [9, 2015, 'Residential', 'Condo', '#205', 'n/a', 'PEX', 0],
      [10, 1998, 'Commercial', 'Apartments', '48 units', 'n/a', 'Copper', 0],
    ],
    services: [
      ['Clogged kitchen sink', 'Cleared grease buildup. Recommend enzyme monthly.', 1.0, 0],
      ['Main line backup', 'Camera found roots at 45ft. Hydro-jetted clear.', 3.0, 0],
      ['Toilet running', 'Replaced flapper and fill valve. Adjusted float.', 0.75, 45],
      ['Faucet replacement', 'Removed old. Installed customer Delta.', 1.0, 0],
      ['Water heater - no hot', 'Replaced elements and thermostats. Flushed.', 2.0, 125],
      ['Tankless WH install', 'Installed Rinnai RU199. Upgraded gas line.', 6.0, 2100],
      ['Garbage disposal install', 'Replaced with InSinkErator Badger 5.', 1.0, 145],
      ['Leak under sink', 'P-trap corroded. Replaced with PVC.', 0.75, 25],
      ['Grease trap pumping', 'Pumped 200 gal trap. Cleaned baffles.', 1.5, 0],
      ['Slab leak detection', 'Located leak in hot line. Recommend reroute.', 2.0, 0],
      ['Water line reroute', 'Rerouted hot through attic. Abandoned slab.', 8.0, 420],
    ],
    inventory: [
      ['WH-ELEM', 'Water Heater Element 4500W', 'Water Heaters', 'Camco', 18, 45, 6, 4],
      ['FLPR-UNI', 'Universal Toilet Flapper', 'Toilet Parts', 'Korky', 4.5, 12, 20, 12],
      ['PEX-1/2', 'PEX Tubing 1/2" x 100ft', 'Pipe', 'SharkBite', 45, 85, 4, 3],
      ['SHRKBT', 'SharkBite Coupling 1/2"', 'Fittings', 'SharkBite', 6, 14, 25, 15],
      ['DISP-1/2', 'Garbage Disposal 1/2HP', 'Appliances', 'InSinkErator', 95, 175, 1, 2], // LOW
      ['PTRAP', 'P-Trap 1-1/2" PVC', 'Fittings', 'Charlotte', 3, 8, 15, 10],
      ['WAX-RING', 'Wax Ring with Flange', 'Toilet Parts', 'Korky', 4, 10, 12, 8],
    ],
    apptTitles: ['Drain Cleaning', 'Water Heater Quote', 'Leak Repair', 'Camera Inspection', 'Grease Trap'],
  },
  
  electrical: {
    city: 'Seattle', state: 'WA', laborRate: 115,
    techs: ['Thomas Wilson', 'Ryan Taylor'],
    customers: [
      { first: 'Jackson', last: 'Manufacturing', company: 'Jackson Manufacturing', notes: '400A 3-phase. Annual thermo.', visits: 6 },
      { first: 'Valley', last: 'Medical', company: 'Valley Medical Clinic', notes: 'Medical - code critical.', visits: 5 },
      { first: 'Metro', last: 'Data Center', company: 'Metro Data Center', notes: 'Critical power. Generator.', visits: 5 },
      { first: 'James', last: 'Miller', notes: 'Tesla owner. EV charger.', visits: 4 },
      { first: 'Patricia', last: 'Moore', notes: 'Kitchen remodel project.', visits: 5 },
      { first: 'Richard', last: 'Jackson', notes: 'FPE panel - SAFETY.', visits: 3 },
      { first: 'Barbara', last: 'White', notes: 'Generator installed. PM.', visits: 4 },
      { first: 'Sunrise', last: 'Church', company: 'Sunrise Community Church', notes: 'LED upgrade project.', visits: 5 },
      { first: 'Thomas', last: 'Anderson', notes: 'Older home. Aluminum wire.', visits: 3 },
      { first: 'Nancy', last: 'Garcia', notes: 'Pool equipment.', visits: 3 },
      { first: 'Green', last: 'Tech Office', company: 'Green Tech Inc', notes: 'EV charging stations.', visits: 4 },
    ],
    vehicles: [
      [0, 1995, 'GE', 'Industrial', '400A 3-Phase', 'n/a', '400A Service', 0],
      [0, 2020, 'Square D', 'I-Line', '225A Sub', 'n/a', '225A Sub-feed', 0],
      [1, 2015, 'Square D', 'NQ', '400A', 'n/a', '400A Service', 0],
      [2, 2018, 'Eaton', 'PRL1A', '800A', 'n/a', '800A Service', 0],
      [3, 2018, 'Square D', 'Homeline', '200A', 'n/a', '200A Service', 0],
      [4, 2010, 'Eaton', 'CH', '150A', 'n/a', '150A Service', 0],
      [5, 1978, 'Federal Pacific', 'Stab-Lok', '100A', 'DANGER', '100A Service', 0],
      [6, 2022, 'Square D', 'QO', '200A+ATS', 'n/a', '200A + Generator', 0],
      [7, 1990, 'GE', 'Commercial', '400A', 'n/a', '400A Service', 0],
      [8, 1972, 'Pushmatic', 'Residential', '100A', 'n/a', '100A Service', 0],
      [9, 2000, 'Siemens', 'Residential', '200A', 'n/a', '200A Service', 0],
      [10, 2020, 'Square D', 'Homeline', '200A', 'n/a', '200A Service', 0],
    ],
    services: [
      ['EV charger install', 'Installed 50A circuit. NEMA 14-50 in garage.', 4.0, 485],
      ['Recessed lights - 6 cans', 'Installed 6 LED cans on dimmer.', 4.0, 380],
      ['Panel upgrade 100A-200A', 'Replaced FPE with Square D. New meter.', 8.0, 1850],
      ['Outlets not working', 'Traced to tripped GFCI. Reset and tested.', 0.5, 0],
      ['Ceiling fan install', 'Installed fan with remote. New box.', 1.5, 45],
      ['Dedicated circuit', 'Ran new 20A for home office equipment.', 2.0, 95],
      ['GFCI outlets kitchen', 'Replaced standard with GFCI. Code.', 1.5, 85],
      ['Generator annual PM', 'Oil change, plugs, load test 75%.', 2.0, 145],
      ['Whole-home surge', 'Installed Square D surge at panel.', 1.0, 185],
      ['Thermography scan', 'Scanned panels. Found hot connection.', 2.0, 0],
      ['LED retrofit parking', 'Replaced 8 HID with LED.', 6.0, 1200],
    ],
    inventory: [
      ['BRK-20A', 'Breaker 20A Single Pole', 'Breakers', 'Square D', 6.5, 15, 24, 15],
      ['BRK-50A', 'Breaker 50A Double Pole', 'Breakers', 'Square D', 18, 38, 6, 4],
      ['GFCI-20', 'GFCI Receptacle 20A', 'Devices', 'Leviton', 14, 28, 12, 8],
      ['WIRE-12-2', 'Romex 12/2 250ft', 'Wire', 'Southwire', 125, 195, 1, 2], // LOW
      ['LED-CAN', 'LED Recessed 4" IC', 'Lighting', 'Halo', 22, 45, 18, 6],
      ['DIMMER', 'LED Dimmer 600W', 'Devices', 'Lutron', 28, 55, 8, 4],
      ['SURGE', 'Whole Home Surge', 'Protection', 'Square D', 85, 165, 3, 2],
    ],
    apptTitles: ['Panel Upgrade Quote', 'EV Charger Install', 'Generator PM', 'Lighting Install', 'Thermography'],
  },
  
  landscaping: {
    city: 'Portland', state: 'OR', laborRate: 65,
    techs: ['Jose Garcia', 'Marcus Thompson'],
    customers: [
      { first: 'Lewis', last: 'Office Park', company: 'Lewis Office Park LLC', notes: 'Weekly mowing. 5 acres.', visits: 12 },
      { first: 'Valley', last: 'Shopping', company: 'Valley Shopping Center', notes: 'Weekly. Parking islands.', visits: 12 },
      { first: 'Riverside', last: 'Apartments', company: 'Riverside Apartments', notes: '48-unit. Weekly service.', visits: 10 },
      { first: 'Sunset', last: 'HOA', company: 'Sunset Hills HOA', notes: 'Common area bi-weekly.', visits: 8 },
      { first: 'Nancy', last: 'Clark', notes: '1.5 acre estate. High standards.', visits: 8 },
      { first: 'City', last: 'Parks', company: 'City Parks Dept', notes: 'Government. Net 45.', visits: 9 },
      { first: 'Thomas', last: 'Harris', notes: 'Patio complete. Irrigation issues.', visits: 4 },
      { first: 'Karen', last: 'Robinson', notes: 'New homeowner. Overgrown.', visits: 3 },
      { first: 'Michael', last: 'Brown', notes: 'Bi-weekly mowing.', visits: 6 },
      { first: 'Jennifer', last: 'Lee', notes: 'Irrigation system install.', visits: 3 },
      { first: 'First', last: 'Baptist', company: 'First Baptist Church', notes: 'Weekly grounds.', visits: 8 },
    ],
    vehicles: [
      [0, 2010, 'Commercial', 'Office Park', '5 Acres', 'n/a', 'Central Irrigation', 0],
      [1, 2000, 'Commercial', 'Retail', '3 Acres', 'n/a', 'Commercial Irrig', 0],
      [2, 1998, 'Commercial', 'Apartments', '2 Acres', 'n/a', 'Central Irrigation', 0],
      [3, 2005, 'HOA', 'Common Areas', '3.5 Acres', 'n/a', 'Multi-Zone', 0],
      [4, 1995, 'Residential', 'Estate', '1.5 Acres', 'n/a', 'Smart Irrigation', 0],
      [5, 1985, 'Municipal', 'Parks', '10 Acres', 'n/a', 'City Water', 0],
      [6, 2000, 'Residential', 'Single Family', '0.25 Acre', 'n/a', 'Basic Drip', 0],
      [7, 2015, 'Residential', 'Townhouse', '0.1 Acre', 'n/a', 'Drip System', 0],
      [8, 2008, 'Residential', 'Single Family', '0.3 Acre', 'n/a', 'Basic Sprinkler', 0],
      [9, 2020, 'Residential', 'Single Family', '0.25 Acre', 'n/a', 'New Install', 0],
      [10, 2000, 'Commercial', 'Church', '1 Acre', 'n/a', 'Sprinkler', 0],
    ],
    services: [
      ['Weekly lawn maint', 'Mowed, edged, blew walkways.', 1.0, 0],
      ['Weekly full service', 'Mowed, edged, trimmed, blew, weeded.', 2.0, 0],
      ['Bi-weekly mowing', 'Mowed and edged. Applied weed control.', 1.25, 25],
      ['Spring cleanup', 'Cleared debris, pruned, mulch 6 yards.', 6.0, 330],
      ['Fall cleanup', 'Cleared leaves from lawn, beds, gutters.', 4.0, 0],
      ['Mulch installation', 'Installed 8 yards hardwood mulch.', 4.0, 440],
      ['Irrigation repair', 'Replaced 4 broken heads. Adjusted.', 1.0, 48],
      ['Controller replacement', 'Installed Rachio smart controller.', 2.0, 245],
      ['Tree trimming', 'Trimmed 3 oaks. Cleared from structure.', 4.0, 0],
      ['Flower planting', 'Planted 200 annuals. Fertilized.', 4.0, 280],
      ['Sod installation', 'Installed 2000 sqft Bermuda sod.', 10.0, 650],
    ],
    inventory: [
      ['MULCH-HD', 'Hardwood Mulch per yard', 'Materials', 'Local', 28, 55, 35, 20],
      ['SOD-BERM', 'Bermuda Sod 500sqft', 'Turf', 'Green Farms', 175, 325, 2, 2], // LOW
      ['IRR-HEAD', 'Pop-up Sprinkler 4"', 'Irrigation', 'Rain Bird', 4.5, 12, 30, 20],
      ['IRR-VALVE', 'Irrigation Valve 1"', 'Irrigation', 'Hunter', 22, 48, 6, 4],
      ['FERT-10', 'Fertilizer 10-10-10 50lb', 'Chemicals', 'Scotts', 25, 48, 8, 6],
      ['ANNUALS', 'Annual Flowers flat', 'Plants', 'Local', 15, 32, 10, 8],
    ],
    apptTitles: ['Weekly Service', 'Spring Cleanup', 'Irrigation Check', 'Mulch Install', 'Tree Trimming'],
  },
};

// =============================================================================
// GENERATE DATA FOR EACH VERTICAL
// =============================================================================

Object.entries(verticals).forEach(([vKey, v]) => {
  console.log(`Creating ${vKey.toUpperCase()}...`);
  
  // Insert customers
  const custIds = [];
  v.customers.forEach((c, i) => {
    const email = `${c.first.toLowerCase()}.${c.last.toLowerCase()}@${vKey}.demo`;
    insCustomer.run(c.first, c.last, email, `555-${vKey.length}${String(i).padStart(3, '0')}`, `${100 + i} Main St`, v.city, v.state, '00000', c.company || null, c.notes, vKey, c.visits, 0, daysAgo(rand(200, 400)));
    custIds.push(db.prepare('SELECT last_insert_rowid() as id').get().id);
  });
  
  // Insert vehicles
  const vehMap = {}; // custIdx -> [vehIds]
  v.vehicles.forEach((veh, i) => {
    const [custIdx, year, make, model, trim, color, engine, miles] = veh;
    const custId = custIds[custIdx];
    const vin = `${vKey.toUpperCase()}-${String(i).padStart(4, '0')}`;
    const plate = `${vKey.substring(0,2).toUpperCase()}-${String(i).padStart(3, '0')}`;
    insVehicle.run(custId, year, make, model, trim, vin, plate, color, engine, 'N/A', miles, vKey);
    const vehId = db.prepare('SELECT last_insert_rowid() as id').get().id;
    if (!vehMap[custIdx]) vehMap[custIdx] = [];
    vehMap[custIdx].push(vehId);
  });
  
  // Generate orders - create a BUSY pipeline with CLEAR GROWTH TREND
  // More orders in recent weeks = upward revenue trend for charts
  const spentByCust = {};
  
  // First, generate base orders per customer (historical)
  custIds.forEach((cid, custIdx) => {
    spentByCust[cid] = 0;
    const visits = v.customers[custIdx].visits;
    const vehIds = vehMap[custIdx] || [];
    if (vehIds.length === 0) return;
    
    for (let i = 0; i < visits; i++) {
      const vehId = vehIds[i % vehIds.length];
      const svc = v.services[i % v.services.length];
      // Spread orders over 45 days with GROWTH pattern
      // More recent = more orders (showing business growth)
      // i=0 is oldest order, i=visits-1 is most recent
      const orderProgress = i / Math.max(visits - 1, 1); // 0 to 1, 1 = most recent
      let age;
      if (orderProgress >= 0.7) {
        // Most recent 30% of orders -> last 10 days
        age = rand(0, 10);
      } else if (orderProgress >= 0.4) {
        // Middle 30% -> 11-25 days ago
        age = rand(11, 25);
      } else {
        // Oldest 40% -> 26-50 days ago
        age = rand(26, 50);
      }
      const date = daysAgo(age);
      
      // Status distribution: most recent orders more likely pending/in-progress
      let status, payStatus, payMethod;
      if (i >= visits - 2) {
        // Last 2 orders per customer have chance of being active
        const r = rand(1, 10);
        if (r <= 3) { status = 'pending'; payStatus = 'unpaid'; payMethod = null; }
        else if (r <= 5) { status = 'in_progress'; payStatus = 'unpaid'; payMethod = null; }
        else if (r <= 7) { status = 'completed'; payStatus = 'unpaid'; payMethod = null; }
        else { status = 'completed'; payStatus = 'paid'; payMethod = pick(['credit_card', 'check']); }
      } else {
        status = 'completed';
        payStatus = 'paid';
        payMethod = pick(['credit_card', 'credit_card', 'check', 'cash']);
      }
      
      const laborTotal = svc[2] * v.laborRate;
      const partsTotal = Math.max(0, svc[3] + rand(-10, 30));
      const taxTotal = (laborTotal + partsTotal) * 0.0825;
      const grandTotal = laborTotal + partsTotal + taxTotal;
      
      orderNum++;
      const orderNo = `${vKey.substring(0,2).toUpperCase()}-${orderNum}`;
      insOrder.run(orderNo, cid, vehId, status, pick(['normal', 'normal', 'high', 'low']), svc[0], svc[1], pick(v.techs), svc[2], v.laborRate, partsTotal, laborTotal, 0.0825, taxTotal, grandTotal, payStatus, payMethod, vKey, date, date);
      
      const orderId = db.prepare('SELECT last_insert_rowid() as id').get().id;
      insLineItem.run(orderId, 'labor', svc[0], svc[2], v.laborRate, laborTotal);
      if (partsTotal > 0) insLineItem.run(orderId, 'parts', 'Parts and materials', 1, partsTotal, partsTotal);
      
      if (payStatus === 'paid') spentByCust[cid] += grandTotal;
    }
  });
  
  // ADD GROWTH ORDERS - Extra orders in recent weeks to show upward trend
  // This simulates a growing business with increasing activity
  const growthCustomers = db.prepare(`SELECT id FROM customers WHERE vertical = ? ORDER BY RANDOM() LIMIT 6`).all(vKey);
  growthCustomers.forEach((gc, gi) => {
    const vehId = db.prepare(`SELECT id FROM vehicles WHERE customer_id = ? LIMIT 1`).get(gc.id)?.id;
    if (!vehId) return;
    
    // Add 2-3 recent completed orders per selected customer
    const numGrowthOrders = rand(2, 3);
    for (let g = 0; g < numGrowthOrders; g++) {
      const svc = v.services[rand(0, v.services.length - 1)];
      const age = rand(0, 12); // All in last 2 weeks
      const date = daysAgo(age);
      
      const laborTotal = svc[2] * v.laborRate;
      const partsTotal = Math.max(0, svc[3] + rand(0, 50)); // Slightly higher parts for growth
      const taxTotal = (laborTotal + partsTotal) * 0.0825;
      const grandTotal = laborTotal + partsTotal + taxTotal;
      
      orderNum++;
      const orderNo = `${vKey.substring(0,2).toUpperCase()}-${orderNum}`;
      insOrder.run(orderNo, gc.id, vehId, 'completed', 'normal', svc[0], svc[1], pick(v.techs), svc[2], v.laborRate, partsTotal, laborTotal, 0.0825, taxTotal, grandTotal, 'paid', pick(['credit_card', 'check']), vKey, date, date);
      
      const orderId = db.prepare('SELECT last_insert_rowid() as id').get().id;
      insLineItem.run(orderId, 'labor', svc[0], svc[2], v.laborRate, laborTotal);
      if (partsTotal > 0) insLineItem.run(orderId, 'parts', 'Parts and materials', 1, partsTotal, partsTotal);
      
      if (!spentByCust[gc.id]) spentByCust[gc.id] = 0;
      spentByCust[gc.id] += grandTotal;
    }
  });
  
  // Update customer totals
  Object.entries(spentByCust).forEach(([cid, spent]) => {
    db.prepare('UPDATE customers SET total_spent = ? WHERE id = ?').run(spent, cid);
  });
  
  // Appointments - 5-6 per vertical for full schedule
  const apptCusts = db.prepare(`SELECT c.id as cid, v.id as vid FROM customers c JOIN vehicles v ON v.customer_id = c.id WHERE c.vertical = ? ORDER BY RANDOM() LIMIT 6`).all(vKey);
  apptCusts.forEach((a, i) => {
    const future = new Date();
    future.setDate(future.getDate() + rand(1, 10));
    insAppt.run(a.cid, a.vid, v.apptTitles[i % v.apptTitles.length], 'Scheduled', future.toISOString().split('T')[0], pick(['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00']), 60, 'scheduled', vKey);
  });
  
  // Inventory
  v.inventory.forEach(inv => insInventory.run(...inv, vKey));
});

// =============================================================================
// MESSAGE TEMPLATES & SUPPLIERS
// =============================================================================
const templates = [
  ['Appointment Reminder', 'sms', 'appointments', null, 'Hi {{customer_name}}, reminder: appointment tomorrow at {{time}}. Reply YES to confirm.'],
  ['Service Complete', 'sms', 'service', null, 'Hi {{customer_name}}, your service is complete! Total: ${{total}}. Thank you!'],
  ['Invoice Email', 'email', 'invoices', 'Invoice {{order_number}}', 'Invoice attached. Total: ${{total}}.'],
  ['Payment Receipt', 'email', 'payments', 'Payment Received', 'Payment of ${{amount}} received. Thank you!'],
  ['Review Request', 'sms', 'marketing', null, 'How was your service? Leave a review for 10% off!'],
];
templates.forEach(t => db.prepare(`INSERT INTO message_templates (name, type, category, subject, body) VALUES (?, ?, ?, ?, ?)`).run(...t));

const suppliers = [
  ['AutoZone Commercial', 'AZ', 'Mike Stevens', 'az@demo.com', '555-8001', 'Net 30'],
  ['NAPA Auto Parts', 'NAPA', 'Jennifer Walsh', 'napa@demo.com', '555-8002', 'Net 30'],
  ['Johnstone Supply', 'JOHN', 'Robert Mills', 'john@demo.com', '555-8003', 'Net 30'],
  ['Ferguson Plumbing', 'FERG', 'David Chen', 'ferg@demo.com', '555-8004', 'Net 30'],
  ['Graybar Electric', 'GRAY', 'Sarah Johnson', 'gray@demo.com', '555-8005', 'Net 30'],
  ['SiteOne Landscape', 'SITE', 'Marcus Green', 'site@demo.com', '555-8006', 'Net 30'],
];
suppliers.forEach(s => db.prepare(`INSERT INTO suppliers (name, code, contact_name, email, phone, payment_terms) VALUES (?, ?, ?, ?, ?, ?)`).run(...s));

// =============================================================================
// SUPER ADMIN TENANTS
// =============================================================================
console.log('Creating Super Admin tenants...');

const tenants = [
  ["Johnson's Auto Repair", 'johnsons-auto', 'auto', 'active', 'professional', 'Robert Johnson', 'robert@demo.com', 'Austin', 'TX', 299, 4, 47, 892, 156840, 'healthy', 0],
  ['CoolBreeze HVAC', 'coolbreeze', 'hvac', 'active', 'professional', 'Maria Santos', 'maria@demo.com', 'Dallas', 'TX', 299, 3, 38, 512, 98500, 'healthy', 0],
  ['BrightSpark Electric', 'brightspark', 'electrical', 'active', 'professional', 'Linda Chen', 'linda@demo.com', 'San Antonio', 'TX', 299, 5, 52, 623, 134200, 'healthy', 0],
  ['GreenScape Pro', 'greenscape', 'landscaping', 'active', 'enterprise', 'Carlos Martinez', 'carlos@demo.com', 'Austin', 'TX', 499, 12, 156, 2245, 387600, 'healthy', 0],
  ['Premier Auto', 'premier', 'auto', 'active', 'enterprise', 'William Davis', 'william@demo.com', 'Fort Worth', 'TX', 499, 8, 89, 1134, 248500, 'healthy', 0],
  ['QuickFlow Plumbing', 'quickflow', 'plumbing', 'active', 'starter', 'James Wilson', 'james@demo.com', 'Houston', 'TX', 149, 2, 4, 67, 12350, 'at_risk', 8],
  ['AllFlow Plumbing', 'allflow', 'plumbing', 'active', 'professional', 'Michael Taylor', 'michael@demo.com', 'Irving', 'TX', 299, 3, 6, 156, 34200, 'at_risk', 12],
  ['ArcticAir HVAC', 'arcticair', 'hvac', 'trial', 'professional', 'Jennifer Brown', 'jennifer@demo.com', 'Plano', 'TX', 0, 1, 8, 8, 1450, 'new', 2],
  ['Lone Star Electric', 'lonestar', 'electrical', 'trial', 'professional', 'David Kim', 'david@demo.com', 'Frisco', 'TX', 0, 2, 12, 12, 2800, 'new', 1],
  ['Hill Country Lawn', 'hillcountry', 'landscaping', 'trial', 'starter', 'Tom Williams', 'tom@demo.com', 'Round Rock', 'TX', 0, 1, 5, 5, 650, 'new', 0],
  ['Budget Auto Fix', 'budget', 'auto', 'churned', 'starter', 'Rick Thompson', 'rick@demo.com', 'Waco', 'TX', 0, 1, 0, 23, 3200, 'churned', 45],
];
tenants.forEach(t => {
  const [name, slug, vert, status, plan, owner, email, city, state, mrr, users, ordersMonth, ordersTotal, rev, health, daysAgo] = t;
  const trialEnds = status === 'trial' ? new Date(Date.now() + 14 * 86400000).toISOString() : null;
  const lastActive = new Date(Date.now() - daysAgo * 86400000).toISOString();
  db.prepare(`INSERT INTO tenants (name, slug, vertical, status, plan, owner_name, owner_email, phone, city, state, mrr, trial_ends_at, last_active_at, users_count, orders_this_month, total_orders, total_revenue, health_score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(name, slug, vert, status, plan, owner, email, '555-0000', city, state, mrr, trialEnds, lastActive, users, ordersMonth, ordersTotal, rev, health);
});

// MRR History
const mrrHist = [
  [11, 448, 3, 3, 0], [10, 747, 4, 2, 1], [9, 896, 5, 1, 0], [8, 1195, 6, 2, 1],
  [7, 1344, 6, 1, 1], [6, 1643, 7, 2, 1], [5, 1941, 8, 2, 1], [4, 2240, 9, 2, 1],
  [3, 2390, 9, 1, 1], [2, 2689, 10, 2, 1], [1, 2838, 10, 1, 1], [0, 2841, 11, 3, 2],
];
mrrHist.forEach(h => {
  const d = new Date();
  d.setMonth(d.getMonth() - h[0]);
  db.prepare(`INSERT INTO mrr_history (recorded_date, total_mrr, total_tenants, new_tenants, churned_tenants) VALUES (?, ?, ?, ?, ?)`).run(d.toISOString().split('T')[0], h[1], h[2], h[3], h[4]);
});

// =============================================================================
// FINAL REPORT
// =============================================================================
console.log('\n' + '='.repeat(65));
console.log('  BUSY SHOP DEMO DATA LOADED');
console.log('='.repeat(65) + '\n');

['auto', 'hvac', 'plumbing', 'electrical', 'landscaping'].forEach(v => {
  const c = db.prepare('SELECT COUNT(*) as n FROM customers WHERE vertical = ?').get(v).n;
  const vh = db.prepare('SELECT COUNT(*) as n FROM vehicles WHERE vertical = ?').get(v).n;
  const o = db.prepare('SELECT COUNT(*) as n FROM repair_orders WHERE vertical = ?').get(v).n;
  const p = db.prepare('SELECT COUNT(*) as n FROM repair_orders WHERE vertical = ? AND status = ?').get(v, 'pending').n;
  const ip = db.prepare('SELECT COUNT(*) as n FROM repair_orders WHERE vertical = ? AND status = ?').get(v, 'in_progress').n;
  const up = db.prepare('SELECT COUNT(*) as n FROM repair_orders WHERE vertical = ? AND payment_status = ? AND status = ?').get(v, 'unpaid', 'completed').n;
  const ap = db.prepare('SELECT COUNT(*) as n FROM appointments WHERE vertical = ?').get(v).n;
  const ls = db.prepare('SELECT COUNT(*) as n FROM inventory WHERE vertical = ? AND quantity_on_hand <= reorder_point').get(v).n;
  console.log(`${v.toUpperCase().padEnd(12)} │ ${c} customers │ ${vh} assets │ ${o} orders │ ${p} pending │ ${ip} in-progress │ ${up} unpaid │ ${ap} appts │ ${ls} low stock`);
});

console.log('\n' + '='.repeat(65));
console.log('  admin / admin123  │  /admin → tradeflo2026');
console.log('='.repeat(65) + '\n');
