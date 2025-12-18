/**
 * Order Routes
 * Handles order listing, details, and creation
 */
const express = require("express");
const router = express.Router();
const { globalCatalogDB, getRegionalDB } = require("../config/database");
const { asyncHandler, AppError } = require("../middleware/errorHandler");

// Get user's orders
router.get("/:userId", asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  const result = await regionalDB.query(
    `SELECT o.*, COUNT(oi.order_item_id) as item_count
     FROM orders o
     LEFT JOIN order_items oi ON o.order_id = oi.order_id
     WHERE o.user_id = $1
     GROUP BY o.order_id
     ORDER BY o.order_date DESC`,
    [userId]
  );

  res.json({ success: true, orders: result.rows });
}));

// Get order details
router.get("/detail/:orderId", asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const region = req.query.region || "na";
  const regionalDB = getRegionalDB(region);

  // Get order with shipping address
  const orderResult = await regionalDB.query(
    `SELECT o.*, 
            a.address_line1 as ship_address1, a.address_line2 as ship_address2,
            a.city as ship_city, a.state_province as ship_state,
            a.postal_code as ship_postal, a.country as ship_country
     FROM orders o
     LEFT JOIN addresses a ON o.shipping_address_id = a.address_id
     WHERE o.order_id = $1`,
    [orderId]
  );

  if (orderResult.rowCount === 0) {
    throw new AppError("Order not found", 404);
  }

  // Get order items
  const itemsResult = await regionalDB.query(
    "SELECT * FROM order_items WHERE order_id = $1",
    [orderId]
  );

  res.json({
    success: true,
    order: { ...orderResult.rows[0], items: itemsResult.rows },
  });
}));

// Create new order from cart
router.post("/", asyncHandler(async (req, res) => {
  const { user_id, shipping_address_id, billing_address_id, region = "na" } = req.body;

  if (!user_id || !shipping_address_id) {
    throw new AppError("user_id and shipping_address_id are required", 400);
  }

  const regionalDB = getRegionalDB(region);

  // Get cart items with pricing
  const cartResult = await regionalDB.query(
    `SELECT sc.*, rp.regional_price, rp.currency, rp.tax_rate
     FROM shopping_cart sc
     JOIN regional_pricing rp ON sc.product_id = rp.product_id
     WHERE sc.user_id = $1 AND rp.is_active = true`,
    [user_id]
  );

  if (cartResult.rowCount === 0) {
    throw new AppError("Cart is empty", 400);
  }

  // Calculate totals
  let subtotal = 0;
  let tax_amount = 0;
  cartResult.rows.forEach((item) => {
    const itemTotal = item.regional_price * item.quantity;
    subtotal += itemTotal;
    tax_amount += (itemTotal * item.tax_rate) / 100;
  });

  const shipping_cost = subtotal > 500 ? 0 : 15;
  const total_amount = subtotal + tax_amount + shipping_cost;
  const orderNumber = `ORD-${region.toUpperCase()}-${Date.now()}`;

  // Create order
  const orderResult = await regionalDB.query(
    `INSERT INTO orders (user_id, order_number, order_status, 
      shipping_address_id, billing_address_id,
      subtotal, tax_amount, shipping_cost, total_amount, currency, payment_status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    [user_id, orderNumber, "pending", shipping_address_id, 
     billing_address_id || shipping_address_id, subtotal, tax_amount, 
     shipping_cost, total_amount, cartResult.rows[0].currency, "pending"]
  );

  const order_id = orderResult.rows[0].order_id;

  // Create order items
  for (const cartItem of cartResult.rows) {
    const productResult = await globalCatalogDB.query(
      "SELECT product_name, sku FROM products WHERE product_id = $1",
      [cartItem.product_id]
    );

    const itemTotal = cartItem.regional_price * cartItem.quantity;
    const itemTax = (itemTotal * cartItem.tax_rate) / 100;

    await regionalDB.query(
      `INSERT INTO order_items (order_id, product_id, product_name, sku,
        quantity, unit_price, tax_amount, total_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [order_id, cartItem.product_id, productResult.rows[0].product_name,
       productResult.rows[0].sku, cartItem.quantity, cartItem.regional_price,
       itemTax, itemTotal + itemTax]
    );
  }

  // Clear cart
  await regionalDB.query("DELETE FROM shopping_cart WHERE user_id = $1", [user_id]);

  res.json({ success: true, message: "Order created successfully", order: orderResult.rows[0] });
}));

module.exports = router;
