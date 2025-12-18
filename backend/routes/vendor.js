/**
 * Vendor Routes
 * Handles vendor dashboard, inventory, and pricing management
 */
const express = require("express");
const router = express.Router();
const { getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get vendor's products
router.get("/:vendorId/products", asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  const result = await regionalDB.query(
    `SELECT vp.*, p.product_name, p.sku, b.brand_name, c.category_name,
            pm.media_url as primary_image,
            rp.regional_price, rp.currency, rp.discount_percentage,
            inv.quantity_available as inventory
     FROM vendor_products vp
     JOIN products p ON vp.product_id = p.product_id
     LEFT JOIN brands b ON p.brand_id = b.brand_id
     LEFT JOIN categories c ON p.category_id = c.category_id
     LEFT JOIN product_media pm ON p.product_id = pm.product_id AND pm.is_primary = true
     LEFT JOIN regional_pricing rp ON p.product_id = rp.product_id AND rp.is_active = true
     LEFT JOIN inventory inv ON p.product_id = inv.product_id
     WHERE vp.vendor_user_id = $1 AND vp.is_active = true
     ORDER BY p.product_name`,
    [vendorId]
  );

  res.json({ success: true, products: result.rows, region });
}));

// Get vendor sales summary
router.get("/:vendorId/sales", asyncHandler(async (req, res) => {
  const { vendorId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  const result = await regionalDB.query(
    `SELECT vp.product_id, p.product_name,
            COUNT(DISTINCT oi.order_id) as total_orders,
            SUM(oi.quantity) as total_units_sold,
            SUM(oi.total_price) as total_revenue,
            vp.commission_rate,
            SUM(oi.total_price * vp.commission_rate / 100) as vendor_earnings
     FROM vendor_products vp
     JOIN products p ON vp.product_id = p.product_id
     LEFT JOIN order_items oi ON vp.product_id = oi.product_id
     WHERE vp.vendor_user_id = $1 AND vp.is_active = true
     GROUP BY vp.product_id, p.product_name, vp.commission_rate
     ORDER BY total_revenue DESC NULLS LAST`,
    [vendorId]
  );

  const totals = result.rows.reduce((acc, row) => ({
    total_orders: acc.total_orders + parseInt(row.total_orders || 0),
    total_units: acc.total_units + parseInt(row.total_units_sold || 0),
    total_revenue: acc.total_revenue + parseFloat(row.total_revenue || 0),
    total_earnings: acc.total_earnings + parseFloat(row.vendor_earnings || 0)
  }), { total_orders: 0, total_units: 0, total_revenue: 0, total_earnings: 0 });

  res.json({ success: true, sales: result.rows, totals, region });
}));

// Update inventory
router.put("/:vendorId/inventory/:productId", asyncHandler(async (req, res) => {
  const { vendorId, productId } = req.params;
  const { quantity } = req.body;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  // Verify vendor ownership
  const ownership = await regionalDB.query(
    `SELECT * FROM vendor_products WHERE vendor_user_id = $1 AND product_id = $2 AND is_active = true`,
    [vendorId, productId]
  );

  if (ownership.rows.length === 0) {
    throw new AppError("You don't have permission to update this product's inventory", 403);
  }

  // Update or insert inventory
  const existing = await regionalDB.query(
    "SELECT * FROM inventory WHERE product_id = $1",
    [productId]
  );

  let result;
  if (existing.rows.length > 0) {
    result = await regionalDB.query(
      `UPDATE inventory SET quantity_available = $1, last_restocked = CURRENT_TIMESTAMP, 
       updated_at = CURRENT_TIMESTAMP WHERE product_id = $2 RETURNING *`,
      [quantity, productId]
    );
  } else {
    result = await regionalDB.query(
      `INSERT INTO inventory (warehouse_id, product_id, quantity_available, last_restocked, updated_at)
       VALUES (1, $1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING *`,
      [productId, quantity]
    );
  }

  res.json({ success: true, message: `Inventory updated to ${quantity} units`, inventory: result.rows[0], region });
}));

// Update pricing
router.put("/:vendorId/pricing/:productId", asyncHandler(async (req, res) => {
  const { vendorId, productId } = req.params;
  const { price, discount_percentage } = req.body;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  // Verify vendor ownership
  const ownership = await regionalDB.query(
    `SELECT * FROM vendor_products WHERE vendor_user_id = $1 AND product_id = $2 AND is_active = true`,
    [vendorId, productId]
  );

  if (ownership.rows.length === 0) {
    throw new AppError("You don't have permission to update this product's pricing", 403);
  }

  // Get existing pricing
  const existing = await regionalDB.query(
    "SELECT * FROM regional_pricing WHERE product_id = $1 AND is_active = true",
    [productId]
  );

  let result;
  if (existing.rows.length > 0) {
    const updates = [];
    const values = [];
    let idx = 1;

    if (price !== undefined) {
      updates.push(`regional_price = $${idx++}`);
      values.push(price);
    }
    if (discount_percentage !== undefined) {
      updates.push(`discount_percentage = $${idx++}`);
      values.push(discount_percentage);
    }

    values.push(productId);
    result = await regionalDB.query(
      `UPDATE regional_pricing SET ${updates.join(', ')}, effective_from = CURRENT_TIMESTAMP 
       WHERE product_id = $${idx} AND is_active = true RETURNING *`,
      values
    );
  } else {
    const currency = region === 'eu' ? 'EUR' : region === 'apac' ? 'JPY' : 'USD';
    result = await regionalDB.query(
      `INSERT INTO regional_pricing (product_id, regional_price, currency, discount_percentage, is_active)
       VALUES ($1, $2, $3, $4, true) RETURNING *`,
      [productId, price, currency, discount_percentage || 0]
    );
  }

  res.json({ success: true, message: "Pricing updated successfully", pricing: result.rows[0], region });
}));

module.exports = router;
