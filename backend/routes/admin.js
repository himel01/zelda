/**
 * Admin Routes
 * Handles catalog sync, status monitoring, and statistics
 */
const express = require("express");
const router = express.Router();
const { globalCatalogDB, regionalDBS, getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get catalog sync status across regions
router.get("/catalog-status", asyncHandler(async (req, res) => {
  const status = { global_catalog: {}, regions: {} };

  // Global catalog counts
  const [products, brands, categories, lastUpdate] = await Promise.all([
    globalCatalogDB.query("SELECT COUNT(*) as count FROM products WHERE is_active = true"),
    globalCatalogDB.query("SELECT COUNT(*) as count FROM brands WHERE is_active = true"),
    globalCatalogDB.query("SELECT COUNT(*) as count FROM categories WHERE is_active = true"),
    globalCatalogDB.query("SELECT MAX(updated_at) as last_update FROM products"),
  ]);

  status.global_catalog = {
    products: parseInt(products.rows[0].count),
    brands: parseInt(brands.rows[0].count),
    categories: parseInt(categories.rows[0].count),
    last_update: lastUpdate.rows[0].last_update
  };

  // Regional replica counts
  for (const [region, db] of Object.entries(regionalDBS)) {
    try {
      const [rProducts, rBrands, rCategories, rLastSync] = await Promise.all([
        db.query("SELECT COUNT(*) as count FROM products"),
        db.query("SELECT COUNT(*) as count FROM brands"),
        db.query("SELECT COUNT(*) as count FROM categories"),
        db.query("SELECT MAX(synced_at) as last_sync FROM products"),
      ]);

      status.regions[region] = {
        products: parseInt(rProducts.rows[0].count),
        brands: parseInt(rBrands.rows[0].count),
        categories: parseInt(rCategories.rows[0].count),
        last_sync: rLastSync.rows[0].last_sync,
        in_sync: parseInt(rProducts.rows[0].count) === status.global_catalog.products
      };
    } catch (err) {
      status.regions[region] = { error: err.message };
    }
  }

  res.json({ success: true, status });
}));

// Sync catalog to a specific region
router.post("/sync-catalog/:region", asyncHandler(async (req, res) => {
  const { region } = req.params;
  const regionalDB = getRegionalDB(region);

  if (!regionalDB) {
    throw new AppError("Invalid region", 400);
  }

  const syncResults = { brands: 0, categories: 0, products: 0, product_media: 0 };

  // Sync brands
  const brands = await globalCatalogDB.query("SELECT * FROM brands WHERE is_active = true");
  for (const b of brands.rows) {
    await regionalDB.query(`
      INSERT INTO brands (brand_id, brand_name, description, country_of_origin, website_url, is_active, synced_at)
      VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
      ON CONFLICT (brand_id) DO UPDATE SET
        brand_name = EXCLUDED.brand_name, description = EXCLUDED.description,
        country_of_origin = EXCLUDED.country_of_origin, website_url = EXCLUDED.website_url,
        is_active = EXCLUDED.is_active, synced_at = CURRENT_TIMESTAMP
    `, [b.brand_id, b.brand_name, b.description, b.country_of_origin, b.website_url, b.is_active]);
    syncResults.brands++;
  }

  // Sync categories
  const categories = await globalCatalogDB.query("SELECT * FROM categories WHERE is_active = true");
  for (const c of categories.rows) {
    await regionalDB.query(`
      INSERT INTO categories (category_id, category_name, parent_category_id, description, display_order, is_active, synced_at)
      VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
      ON CONFLICT (category_id) DO UPDATE SET
        category_name = EXCLUDED.category_name, parent_category_id = EXCLUDED.parent_category_id,
        description = EXCLUDED.description, display_order = EXCLUDED.display_order,
        is_active = EXCLUDED.is_active, synced_at = CURRENT_TIMESTAMP
    `, [c.category_id, c.category_name, c.parent_category_id, c.description, c.display_order, c.is_active]);
    syncResults.categories++;
  }

  // Sync products
  const products = await globalCatalogDB.query("SELECT * FROM products WHERE is_active = true");
  for (const p of products.rows) {
    await regionalDB.query(`
      INSERT INTO products (product_id, sku, brand_id, category_id, product_name, weight_kg, dimensions_cm, global_rating, review_count, is_active, synced_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP)
      ON CONFLICT (product_id) DO UPDATE SET
        sku = EXCLUDED.sku, brand_id = EXCLUDED.brand_id, category_id = EXCLUDED.category_id,
        product_name = EXCLUDED.product_name, weight_kg = EXCLUDED.weight_kg, dimensions_cm = EXCLUDED.dimensions_cm,
        global_rating = EXCLUDED.global_rating, review_count = EXCLUDED.review_count,
        is_active = EXCLUDED.is_active, synced_at = CURRENT_TIMESTAMP
    `, [p.product_id, p.sku, p.brand_id, p.category_id, p.product_name, p.weight_kg, p.dimensions_cm, p.global_rating, p.review_count, p.is_active]);
    syncResults.products++;
  }

  // Sync product_media
  const media = await globalCatalogDB.query("SELECT * FROM product_media");
  for (const m of media.rows) {
    await regionalDB.query(`
      INSERT INTO product_media (media_id, product_id, media_type, media_url, thumbnail_url, display_order, is_primary, synced_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      ON CONFLICT (media_id) DO UPDATE SET
        product_id = EXCLUDED.product_id, media_type = EXCLUDED.media_type, media_url = EXCLUDED.media_url,
        thumbnail_url = EXCLUDED.thumbnail_url, display_order = EXCLUDED.display_order,
        is_primary = EXCLUDED.is_primary, synced_at = CURRENT_TIMESTAMP
    `, [m.media_id, m.product_id, m.media_type, m.media_url, m.thumbnail_url, m.display_order, m.is_primary]);
    syncResults.product_media++;
  }

  res.json({
    success: true,
    message: `Catalog synced to ${region.toUpperCase()} region`,
    synced: syncResults,
    timestamp: new Date().toISOString()
  });
}));

// Get database statistics
router.get("/stats", asyncHandler(async (req, res) => {
  const stats = {};

  // Global catalog stats
  const [products, brands, categories] = await Promise.all([
    globalCatalogDB.query("SELECT COUNT(*) as count FROM products"),
    globalCatalogDB.query("SELECT COUNT(*) as count FROM brands"),
    globalCatalogDB.query("SELECT COUNT(*) as count FROM categories"),
  ]);

  stats.global_catalog = {
    products: parseInt(products.rows[0].count),
    brands: parseInt(brands.rows[0].count),
    categories: parseInt(categories.rows[0].count),
  };

  // Regional stats
  for (const [region, db] of Object.entries(regionalDBS)) {
    const [users, orders, order_items, reviews] = await Promise.all([
      db.query("SELECT COUNT(*) as count FROM users"),
      db.query("SELECT COUNT(*) as count FROM orders"),
      db.query("SELECT COUNT(*) as count FROM order_items"),
      db.query("SELECT COUNT(*) as count FROM reviews"),
    ]);

    stats[region] = {
      users: parseInt(users.rows[0].count),
      orders: parseInt(orders.rows[0].count),
      order_items: parseInt(order_items.rows[0].count),
      reviews: parseInt(reviews.rows[0].count),
    };
  }

  res.json({ success: true, stats });
}));

// Demo: Update product in global (for sync demonstration)
router.post("/demo/update-product", asyncHandler(async (req, res) => {
  const { product_id, new_rating } = req.body;

  if (!product_id) {
    throw new AppError("product_id is required", 400);
  }

  const result = await globalCatalogDB.query(
    `UPDATE products 
     SET global_rating = $1, updated_at = CURRENT_TIMESTAMP
     WHERE product_id = $2
     RETURNING product_id, product_name, global_rating, updated_at`,
    [new_rating || (Math.random() * 2 + 3).toFixed(1), product_id]
  );

  if (result.rowCount === 0) {
    throw new AppError("Product not found", 404);
  }

  res.json({
    success: true,
    message: "Product updated in Global Catalog. Regional replicas are now OUT OF SYNC until next sync.",
    product: result.rows[0]
  });
}));

// Compare product across all regions
router.get("/compare-product/:productId", asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const comparison = { global: null, regions: {} };

  // Get from global
  const globalResult = await globalCatalogDB.query(
    "SELECT product_id, product_name, global_rating, review_count, updated_at FROM products WHERE product_id = $1",
    [productId]
  );
  comparison.global = globalResult.rows[0] || null;

  // Get from each region
  for (const [region, db] of Object.entries(regionalDBS)) {
    try {
      const result = await db.query(
        "SELECT product_id, product_name, global_rating, review_count, synced_at FROM products WHERE product_id = $1",
        [productId]
      );
      const data = result.rows[0] || null;
      comparison.regions[region] = {
        ...data,
        in_sync: data && comparison.global
          ? data.global_rating === comparison.global.global_rating
          : false
      };
    } catch (err) {
      comparison.regions[region] = { error: err.message };
    }
  }

  res.json({ success: true, comparison });
}));

module.exports = router;
