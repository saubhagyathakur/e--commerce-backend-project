import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import { generateId } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';
import { createDatabase, withTransaction } from './connection.js';
import { initializeSchema } from './schema.js';

async function seed() {
  const db = createDatabase(config.DATABASE_PATH);
  initializeSchema(db);

  const adminPasswordHash = await bcrypt.hash('Admin123!', 10);
  const customerPasswordHash = await bcrypt.hash('Customer123!', 10);

  withTransaction(db, () => {
    // 1. Users
    const existingAdmin = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get('admin@store.local') as { id: string } | undefined;
    const adminId = existingAdmin?.id ?? generateId();
    if (!existingAdmin) {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, name, phone, role, is_active)
         VALUES (?, ?, ?, ?, ?, 'admin', 1)`,
      ).run(adminId, 'admin@store.local', adminPasswordHash, 'Store Admin', '+1-555-0100');
    }

    const existingCustomer = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get('customer@store.local') as { id: string } | undefined;
    const customerId = existingCustomer?.id ?? generateId();
    if (!existingCustomer) {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, name, phone, role, is_active)
         VALUES (?, ?, ?, ?, ?, 'customer', 1)`,
      ).run(customerId, 'customer@store.local', customerPasswordHash, 'Alex Rivera', '+1-555-0199');

      db.prepare(
        `INSERT INTO addresses (id, user_id, label, recipient_name, phone, line1, city, state, postal_code, country, is_default)
         VALUES (?, ?, 'Home', 'Alex Rivera', '+1-555-0199', '742 Evergreen Terrace', 'Austin', 'TX', '78701', 'US', 1)`,
      ).run(generateId(), customerId);
    }

    // 2. Categories
    const categoriesData = [
      { name: 'Electronics', slug: 'electronics', description: 'Audio, accessories, and smart devices' },
      { name: 'Apparel', slug: 'apparel', description: 'Everyday essentials and outerwear' },
      { name: 'Home & Office', slug: 'home-office', description: 'Ergonomic workspace gear and lighting' },
    ];

    const categoryMap = new Map<string, string>();
    for (const cat of categoriesData) {
      const existing = db.prepare('SELECT id FROM categories WHERE slug = ?').get(cat.slug) as
        | { id: string }
        | undefined;
      if (existing) {
        categoryMap.set(cat.slug, existing.id);
      } else {
        const id = generateId();
        db.prepare(
          `INSERT INTO categories (id, name, slug, description, is_active)
           VALUES (?, ?, ?, ?, 1)`,
        ).run(id, cat.name, cat.slug, cat.description);
        categoryMap.set(cat.slug, id);
      }
    }

    // 3. Products
    const productsData = [
      {
        categorySlug: 'electronics',
        sku: 'ELEC-HEAD-001',
        name: 'Studio ANC Wireless Headphones',
        slug: 'studio-anc-wireless-headphones',
        description: 'Active noise cancelling over-ear headphones with 40-hour battery life and USB-C fast charging.',
        priceCents: 14999,
        compareAtPriceCents: 17999,
        stockQuantity: 35,
        tags: ['audio', 'wireless', 'anc'],
      },
      {
        categorySlug: 'electronics',
        sku: 'ELEC-KEYB-002',
        name: 'Tactile Mechanical Keyboard 75%',
        slug: 'tactile-mechanical-keyboard-75',
        description: 'Hot-swappable aluminum mechanical keyboard with PBT keycaps and tri-mode wireless.',
        priceCents: 11900,
        compareAtPriceCents: null,
        stockQuantity: 20,
        tags: ['keyboard', 'mechanical', 'workspace'],
      },
      {
        categorySlug: 'apparel',
        sku: 'APPR-HOOD-001',
        name: 'Heavyweight Organic Cotton Hoodie',
        slug: 'heavyweight-organic-cotton-hoodie',
        description: '420gsm French terry organic cotton hoodie with relaxed fit and reinforced seams.',
        priceCents: 6800,
        compareAtPriceCents: 8500,
        stockQuantity: 50,
        tags: ['cotton', 'hoodie', 'basics'],
      },
      {
        categorySlug: 'home-office',
        sku: 'HOME-LAMP-001',
        name: 'Architect LED Desk Lamp',
        slug: 'architect-led-desk-lamp',
        description: 'Stepless dimming CRI 95+ LED desk lamp with wireless phone charging pad.',
        priceCents: 5499,
        compareAtPriceCents: null,
        stockQuantity: 4,
        tags: ['lighting', 'desk', 'led'],
      },
    ];

    for (const p of productsData) {
      const existing = db.prepare('SELECT id FROM products WHERE sku = ?').get(p.sku);
      if (!existing) {
        db.prepare(
          `INSERT INTO products (
             id, category_id, sku, name, slug, description,
             price_cents, compare_at_price_cents, stock_quantity, low_stock_threshold,
             images_json, tags_json, is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 5, '[]', ?, 1)`,
        ).run(
          generateId(),
          categoryMap.get(p.categorySlug) ?? null,
          p.sku,
          p.name,
          p.slug,
          p.description,
          p.priceCents,
          p.compareAtPriceCents,
          p.stockQuantity,
          JSON.stringify(p.tags),
        );
      }
    }

    // 4. Coupons
    const coupons = [
      {
        code: 'WELCOME15',
        description: '15% off orders over $50 (max $30 discount)',
        discountType: 'percentage',
        discountValue: 15,
        maxDiscountCents: 3000,
        minOrderCents: 5000,
      },
      {
        code: 'SAVE10',
        description: '$10 off orders over $40',
        discountType: 'fixed',
        discountValue: 1000,
        maxDiscountCents: null,
        minOrderCents: 4000,
      },
    ];

    for (const c of coupons) {
      const existing = db.prepare('SELECT id FROM coupons WHERE code = ?').get(c.code);
      if (!existing) {
        db.prepare(
          `INSERT INTO coupons (
             id, code, description, discount_type, discount_value,
             max_discount_cents, min_order_cents, is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        ).run(
          generateId(),
          c.code,
          c.description,
          c.discountType,
          c.discountValue,
          c.maxDiscountCents,
          c.minOrderCents,
        );
      }
    }
  });

  db.close();
  logger.info('seed_completed', {
    adminEmail: 'admin@store.local',
    customerEmail: 'customer@store.local',
  });
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
