-- Optional MySQL 8.0 Development Seed Script for Aarini Sarees
USE aarini_sarees;

INSERT IGNORE INTO roles (name, description) VALUES
  ('super_admin', 'Full boutique system administrator'),
  ('admin', 'Store catalog and order manager'),
  ('manager', 'Fulfillment and customer care lead'),
  ('customer', 'Registered saree shopper');

INSERT IGNORE INTO categories (name, slug, description, display_order) VALUES
  ('Banarasi Silk', 'banarasi-silk', 'Heirloom kadwa and brocade weaves from Varanasi', 1),
  ('Kanchipuram Silk', 'kanchipuram-silk', 'Pure mulberry korvai temple weaves from Tamil Nadu', 2),
  ('Paithani Silk', 'paithani-silk', 'Hand-tapestried Yeola peacock and muniya pallus', 3),
  ('Chanderi Silk', 'chanderi-silk', 'Gossamer silk-cotton weaves with delicate zari butis', 4),
  ('Tussar Silk', 'tussar-silk', 'Rich natural gold handloom Bhagalpuri Tussar drapes', 5),
  ('Bridal Edit', 'bridal-edit', 'Ceremonial wedding sarees crafted with real gold zari', 6);

INSERT IGNORE INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, is_active) VALUES
  ('AARINI10', '10% off on festive silk orders above Rs. 5,000', 'percentage', 10.00, 5000.00, 3000.00, 1),
  ('BRIDAL2000', 'Flat Rs. 2,000 off on bridal orders above Rs. 15,000', 'fixed', 2000.00, 15000.00, 2000.00, 1),
  ('WELCOME500', 'Flat Rs. 500 welcome gift on orders above Rs. 4,000', 'fixed', 500.00, 4000.00, 500.00, 1);
