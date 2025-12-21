/**
 * Cart Routes
 * Handles shopping cart operations
 */
const express = require("express");
const router = express.Router();
const { globalCatalogDB, getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get user's cart
router.get("/:userId", asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  const cartResult = await regionalDB.query(
    `SELECT cart_id, product_id, quantity, added_at
     FROM shopping_cart WHERE user_id = $1 ORDER BY added_at DESC`,
    [userId]
  );

  // Get product details for each cart item
  const cartItems = await Promise.all(
    cartResult.rows.map(async (item) => {
      const [productResult, pricingResult] = await Promise.all([
        globalCatalogDB.query(
          `SELECT p.product_id, p.product_name, p.sku, b.brand_name, pm.media_url as image
           FROM products p
           LEFT JOIN brands b ON p.brand_id = b.brand_id
           LEFT JOIN product_media pm ON p.product_id = pm.product_id AND pm.is_primary = true
           WHERE p.product_id = $1`,
          [item.product_id]
        ),
        regionalDB.query(
          `SELECT regional_price, currency, tax_rate, discount_percentage
           FROM regional_pricing WHERE product_id = $1 AND is_active = true
           ORDER BY effective_from DESC LIMIT 1`,
          [item.product_id]
        ),
      ]);

      return {
        ...item,
        product: productResult.rows[0] || null,
        pricing: pricingResult.rows[0] || null,
      };
    })
  );

  res.json({ success: true, cart_items: cartItems });
}));

// Add item to cart
router.post("/", asyncHandler(async (req, res) => {
  const { user_id, product_id, quantity = 1, region = "na" } = req.body;

  if (!user_id || !product_id) {
    throw new AppError("user_id and product_id are required", 400);
  }

  const regionalDB = getRegionalDB(region);

  // Upsert cart item
  const result = await regionalDB.query(
    `INSERT INTO shopping_cart (user_id, product_id, quantity)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product_id) 
     DO UPDATE SET quantity = shopping_cart.quantity + $3, updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [user_id, product_id, quantity]
  );

  res.json({ success: true, message: "Item added to cart", cart_item: result.rows[0] });
}));

// Update cart item quantity
router.put("/:cartId", asyncHandler(async (req, res) => {
  const { cartId } = req.params;
  const { quantity } = req.body;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  if (quantity <= 0) {
    await regionalDB.query("DELETE FROM shopping_cart WHERE cart_id = $1", [cartId]);
    return res.json({ success: true, message: "Item removed from cart" });
  }

  const result = await regionalDB.query(
    `UPDATE shopping_cart SET quantity = $1, updated_at = CURRENT_TIMESTAMP
     WHERE cart_id = $2 RETURNING *`,
    [quantity, cartId]
  );

  res.json({ success: true, cart_item: result.rows[0] });
}));

// Remove item from cart
router.delete("/:cartId", asyncHandler(async (req, res) => {
  const { cartId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  await regionalDB.query("DELETE FROM shopping_cart WHERE cart_id = $1", [cartId]);
  res.json({ success: true, message: "Item removed from cart" });
}));

module.exports = router;
