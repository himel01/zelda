/**
 * Product Routes
 * Handles product listing, details, brands, and categories
 */
const express = require("express");
const router = express.Router();
const { globalCatalogDB, getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get all products with pagination and filtering
router.get("/", asyncHandler(async (req, res) => {
  const { brand_id, category_id, search, limit = 50, offset = 0 } = req.query;

  let query = `
    SELECT p.*, b.brand_name, c.category_name,
           pm.media_url as primary_image
    FROM products p
    LEFT JOIN brands b ON p.brand_id = b.brand_id
    LEFT JOIN categories c ON p.category_id = c.category_id
    LEFT JOIN product_media pm ON p.product_id = pm.product_id AND pm.is_primary = true
    WHERE p.is_active = true
  `;
  const params = [];
  let paramIndex = 1;

  if (brand_id) {
    query += ` AND p.brand_id = $${paramIndex}`;
    params.push(brand_id);
    paramIndex++;
  }
  if (category_id) {
    query += ` AND p.category_id = $${paramIndex}`;
    params.push(category_id);
    paramIndex++;
  }
  if (search) {
    query += ` AND (p.product_name ILIKE $${paramIndex} OR p.sku ILIKE $${paramIndex})`;
    params.push(`%${search}%`);
    paramIndex++;
  }

  query += ` ORDER BY p.product_id LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit, offset);

  const result = await globalCatalogDB.query(query, params);
  res.json({ success: true, products: result.rows, count: result.rowCount });
}));

// Get product by ID with full details
router.get("/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  // Get product details from global catalog
  const productQuery = `
    SELECT p.*, b.brand_name, b.description as brand_description,
           c.category_name, c.description as category_description
    FROM products p
    LEFT JOIN brands b ON p.brand_id = b.brand_id
    LEFT JOIN categories c ON p.category_id = c.category_id
    WHERE p.product_id = $1 AND p.is_active = true
  `;
  const productResult = await globalCatalogDB.query(productQuery, [id]);

  if (productResult.rowCount === 0) {
    throw new AppError("Product not found", 404);
  }

  // Get media, attributes, pricing, inventory in parallel
  const [mediaResult, attributesResult, pricingResult, inventoryResult] = await Promise.all([
    globalCatalogDB.query(
      "SELECT * FROM product_media WHERE product_id = $1 ORDER BY display_order",
      [id]
    ),
    globalCatalogDB.query(
      "SELECT * FROM product_attributes WHERE product_id = $1",
      [id]
    ),
    regionalDB.query(
      `SELECT * FROM regional_pricing WHERE product_id = $1 AND is_active = true 
       ORDER BY effective_from DESC LIMIT 1`,
      [id]
    ),
    regionalDB.query(
      "SELECT SUM(quantity_available) as total_available FROM inventory WHERE product_id = $1",
      [id]
    ),
  ]);

  res.json({
    success: true,
    product: {
      ...productResult.rows[0],
      media: mediaResult.rows,
      attributes: attributesResult.rows,
      regional_pricing: pricingResult.rows[0] || null,
      inventory: inventoryResult.rows[0] || { total_available: 0 },
    },
  });
}));

// Get all brands
router.get("/meta/brands", asyncHandler(async (req, res) => {
  const result = await globalCatalogDB.query(
    "SELECT * FROM brands WHERE is_active = true ORDER BY brand_name"
  );
  res.json({ success: true, brands: result.rows });
}));

// Get all categories
router.get("/meta/categories", asyncHandler(async (req, res) => {
  const result = await globalCatalogDB.query(
    "SELECT * FROM categories WHERE is_active = true ORDER BY display_order, category_name"
  );
  res.json({ success: true, categories: result.rows });
}));

// Get product reviews
router.get("/:productId/reviews", asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  const result = await regionalDB.query(
    `SELECT r.*, u.first_name, u.last_name
     FROM reviews r
     JOIN users u ON r.user_id = u.user_id
     WHERE r.product_id = $1 AND r.is_published = true
     ORDER BY r.created_at DESC LIMIT 50`,
    [productId]
  );

  res.json({ success: true, reviews: result.rows });
}));

module.exports = router;
