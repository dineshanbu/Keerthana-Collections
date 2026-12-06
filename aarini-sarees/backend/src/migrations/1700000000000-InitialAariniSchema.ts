import fs from 'fs';
import path from 'path';
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialAariniSchema1700000000000 implements MigrationInterface {
  name = 'InitialAariniSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    const statements = sql
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--') && !s.toUpperCase().startsWith('CREATE DATABASE') && !s.toUpperCase().startsWith('USE '));

    for (const stmt of statements) {
      await queryRunner.query(stmt);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 0');
    const tables = [
      'admin_audit_logs', 'site_settings', 'refunds', 'return_requests', 'support_messages',
      'support_tickets', 'notification_preferences', 'notification_deliveries', 'notification_templates',
      'notifications', 'content_pages', 'testimonials', 'banners', 'reviews', 'invoices',
      'shipment_tracking', 'shipments', 'payment_webhook_events', 'payment_transactions', 'payments',
      'order_status_history', 'order_addresses', 'order_items', 'coupon_usage', 'orders', 'coupons',
      'wishlist_items', 'wishlists', 'cart_items', 'carts', 'inventory_transactions', 'inventory',
      'product_attribute_values', 'product_attributes', 'product_variants', 'product_images',
      'product_collections', 'products', 'collections', 'categories', 'addresses', 'password_reset_tokens',
      'otp_verifications', 'refresh_tokens', 'role_permissions', 'user_roles', 'users', 'permissions', 'roles',
    ];
    for (const t of tables) {
      await queryRunner.query(`DROP TABLE IF EXISTS ${t}`);
    }
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}
