/**
 * Replication Routes
 * Handles two-speed replication demo (Strict/Eager and Fast/Lazy tracks)
 */
const express = require("express");
const router = express.Router();
const { globalCatalogDB, regionalDBS, getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get all SKUs for dropdown
router.get("/skus", asyncHandler(async (req, res) => {
  const result = await globalCatalogDB.query(
    `SELECT product_id, sku, product_name FROM products 
     WHERE is_active = true ORDER BY sku`
  );
  res.json({ success: true, products: result.rows });
}));

// Federated query - search product across all databases
router.get("/product", asyncHandler(async (req, res) => {
  const { sku } = req.query;

  if (!sku) {
    throw new AppError("SKU is required", 400);
  }

  const result = { sku, global: null, regions: {} };

  // Query Global Catalog
  const globalResult = await globalCatalogDB.query(
    `SELECT p.product_id, p.sku, p.product_name, p.brand_id, p.category_id,
            p.is_active, p.global_rating, p.review_count, p.base_price, p.updated_at,
            b.brand_name, c.category_name
     FROM products p
     LEFT JOIN brands b ON p.brand_id = b.brand_id
     LEFT JOIN categories c ON p.category_id = c.category_id
     WHERE p.sku = $1`,
    [sku]
  );
  result.global = globalResult.rows[0] || null;

  // Query each regional database
  for (const [region, db] of Object.entries(regionalDBS)) {
    try {
      const regionalResult = await db.query(
        `SELECT p.product_id, p.sku, p.product_name, p.brand_id, p.category_id,
                p.is_active, p.global_rating, p.review_count, p.synced_at,
                b.brand_name, c.category_name,
                rp.regional_price, rp.currency, rp.discount_percentage,
                inv.quantity_available as inventory
         FROM products p
         LEFT JOIN brands b ON p.brand_id = b.brand_id
         LEFT JOIN categories c ON p.category_id = c.category_id
         LEFT JOIN regional_pricing rp ON p.product_id = rp.product_id AND rp.is_active = true
         LEFT JOIN inventory inv ON p.product_id = inv.product_id
         WHERE p.sku = $1`,
        [sku]
      );

      const data = regionalResult.rows[0] || null;
      result.regions[region] = data ? {
        ...data,
        critical_in_sync: data && result.global
          ? (data.product_name === result.global.product_name && data.is_active === result.global.is_active)
          : false,
        noncritical_in_sync: data && result.global
          ? (parseFloat(data.global_rating) === parseFloat(result.global.global_rating) &&
             parseInt(data.review_count) === parseInt(result.global.review_count))
          : false
      } : null;
    } catch (err) {
      result.regions[region] = { error: err.message };
    }
  }

  res.json({ success: true, result });
}));

// Update CRITICAL fields (immediate sync - Strict Track)
router.post("/update-critical", asyncHandler(async (req, res) => {
  const { product_id, product_name, is_active } = req.body;

  if (!product_id) {
    throw new AppError("product_id is required", 400);
  }

  const updates = [];
  const values = [];
  let idx = 1;

  if (product_name !== undefined) {
    updates.push(`product_name = $${idx++}`);
    values.push(product_name);
  }
  if (is_active !== undefined) {
    updates.push(`is_active = $${idx++}`);
    values.push(is_active);
  }

  if (updates.length === 0) {
    throw new AppError("No critical fields to update", 400);
  }

  updates.push("updated_at = CURRENT_TIMESTAMP");
  values.push(product_id);

  // Update Global Catalog
  const globalResult = await globalCatalogDB.query(
    `UPDATE products SET ${updates.join(', ')} WHERE product_id = $${idx} RETURNING *`,
    values
  );

  if (globalResult.rowCount === 0) {
    throw new AppError("Product not found in Global Catalog", 404);
  }

  const updatedProduct = globalResult.rows[0];

  // IMMEDIATELY sync to ALL regional databases (Eager Replication)
  const syncResults = {};
  for (const [region, db] of Object.entries(regionalDBS)) {
    try {
      await db.query(
        `UPDATE products SET product_name = $1, is_active = $2, synced_at = CURRENT_TIMESTAMP
         WHERE product_id = $3`,
        [updatedProduct.product_name, updatedProduct.is_active, product_id]
      );
      syncResults[region] = { synced: true, timestamp: new Date().toISOString() };
    } catch (err) {
      syncResults[region] = { synced: false, error: err.message };
    }
  }

  res.json({
    success: true,
    message: "⚡ STRICT TRACK: Critical data updated in Global and IMMEDIATELY synced to all regions",
    replication_type: "eager",
    product: updatedProduct,
    sync_results: syncResults
  });
}));

// Update NON-CRITICAL fields (Global only - Fast Track)
router.post("/update-noncritical", asyncHandler(async (req, res) => {
  const { product_id, global_rating, review_count } = req.body;

  if (!product_id) {
    throw new AppError("product_id is required", 400);
  }

  const updates = [];
  const values = [];
  let idx = 1;

  if (global_rating !== undefined) {
    updates.push(`global_rating = $${idx++}`);
    values.push(global_rating);
  }
  if (review_count !== undefined) {
    updates.push(`review_count = $${idx++}`);
    values.push(review_count);
  }

  if (updates.length === 0) {
    throw new AppError("No non-critical fields to update", 400);
  }

  updates.push("updated_at = CURRENT_TIMESTAMP");
  values.push(product_id);

  // Update ONLY Global Catalog (not regional - that's the "eventual" part)
  const globalResult = await globalCatalogDB.query(
    `UPDATE products SET ${updates.join(', ')} WHERE product_id = $${idx} RETURNING *`,
    values
  );

  if (globalResult.rowCount === 0) {
    throw new AppError("Product not found in Global Catalog", 404);
  }

  res.json({
    success: true,
    message: "⏳ FAST TRACK: Non-critical data updated in Global ONLY. Regional replicas are now OUT OF SYNC until manually triggered.",
    replication_type: "lazy",
    product: globalResult.rows[0],
    sync_status: {
      na: { synced: false, message: "Awaiting manual sync" },
      eu: { synced: false, message: "Awaiting manual sync" },
      apac: { synced: false, message: "Awaiting manual sync" }
    }
  });
}));

// Manual sync for non-critical data (Eventual Consistency trigger)
router.post("/sync-noncritical/:region", asyncHandler(async (req, res) => {
  const { region } = req.params;
  const regionalDB = getRegionalDB(region);

  if (!regionalDB) {
    throw new AppError("Invalid region", 400);
  }

  const globalProducts = await globalCatalogDB.query(
    "SELECT product_id, global_rating, review_count FROM products"
  );

  let synced = 0;
  for (const product of globalProducts.rows) {
    await regionalDB.query(
      `UPDATE products SET global_rating = $1, review_count = $2, synced_at = CURRENT_TIMESTAMP
       WHERE product_id = $3`,
      [product.global_rating, product.review_count, product.product_id]
    );
    synced++;
  }

  res.json({
    success: true,
    message: `⏳ FAST TRACK: Non-critical data synced to ${region.toUpperCase()} (${synced} products)`,
    replication_type: "lazy",
    region,
    products_synced: synced,
    timestamp: new Date().toISOString()
  });
}));

// Test trigger - attempt direct update (should fail)
router.post("/test-trigger/direct", asyncHandler(async (req, res) => {
  const { region, product_id } = req.body;
  const regionalDB = getRegionalDB(region || 'na');
  const pid = product_id || 1;

  if (!regionalDB) {
    throw new AppError("Invalid region", 400);
  }

  const sqlQuery = `UPDATE products SET product_name = 'X' WHERE id = ${pid};`;

  try {
    // Attempt direct update WITHOUT synced_at - trigger should block this
    await regionalDB.query(
      `UPDATE products SET product_name = 'TRIGGER-TEST-BLOCKED' WHERE product_id = $1`,
      [pid]
    );
    
    // If we get here, trigger didn't work (shouldn't happen)
    res.json({
      success: true,
      blocked: false,
      query_executed: sqlQuery,
      message: "⚠️ Update succeeded - trigger may not be active"
    });
  } catch (err) {
    // Expected! Trigger blocked the update
    res.json({
      success: true,
      blocked: true,
      query_executed: sqlQuery,
      trigger_name: "check_sync_update()",
      error_message: err.message,
      message: "🛡️ TRIGGER BLOCKED: Direct modification prevented!"
    });
  }
}));

// Test trigger - attempt sync update (should succeed)
router.post("/test-trigger/sync", asyncHandler(async (req, res) => {
  const { region, product_id } = req.body;
  const regionalDB = getRegionalDB(region || 'na');
  const pid = product_id || 1;

  if (!regionalDB) {
    throw new AppError("Invalid region", 400);
  }

  // Get current product name from global
  const globalResult = await globalCatalogDB.query(
    `SELECT product_name FROM products WHERE product_id = $1`,
    [pid]
  );

  if (globalResult.rowCount === 0) {
    throw new AppError("Product not found", 404);
  }

  const originalName = globalResult.rows[0].product_name;
  const sqlQuery = `UPDATE products SET product_name = 'X', synced_at = NOW() WHERE id = ${pid};`;

  // Update WITH synced_at - trigger should allow this
  await regionalDB.query(
    `UPDATE products SET product_name = $1, synced_at = CURRENT_TIMESTAMP WHERE product_id = $2`,
    [originalName, pid]
  );

  res.json({
    success: true,
    blocked: false,
    query_executed: sqlQuery,
    message: "✅ SYNC UPDATE ALLOWED: Update with synced_at succeeded!",
    explanation: "Trigger allows updates when synced_at is modified (indicates legitimate sync operation)"
  });
}));

// Get list of triggers in a region
router.get("/triggers/:region", asyncHandler(async (req, res) => {
  const { region } = req.params;
  const regionalDB = getRegionalDB(region);

  if (!regionalDB) {
    throw new AppError("Invalid region", 400);
  }

  const result = await regionalDB.query(`
    SELECT trigger_name, event_manipulation, event_object_table 
    FROM information_schema.triggers 
    WHERE trigger_schema = 'public' 
    ORDER BY event_object_table, event_manipulation
  `);

  res.json({
    success: true,
    region,
    trigger_count: result.rowCount,
    triggers: result.rows
  });
}));

module.exports = router;
