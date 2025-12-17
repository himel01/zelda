const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Database connection pools
const globalCatalogDB = new Pool({
  host: process.env.GLOBAL_DB_HOST,
  port: process.env.GLOBAL_DB_PORT,
  database: process.env.GLOBAL_DB_NAME,
  user: process.env.GLOBAL_DB_USER,
  password: process.env.GLOBAL_DB_PASSWORD,
});

const regionalDBS = {
  na: new Pool({
    host: process.env.NA_DB_HOST,
    port: process.env.NA_DB_PORT,
    database: process.env.NA_DB_NAME,
    user: process.env.NA_DB_USER,
    password: process.env.NA_DB_PASSWORD,
  }),
  eu: new Pool({
    host: process.env.EU_DB_HOST,
    port: process.env.EU_DB_PORT,
    database: process.env.EU_DB_NAME,
    user: process.env.EU_DB_USER,
    password: process.env.EU_DB_PASSWORD,
  }),
  apac: new Pool({
    host: process.env.APAC_DB_HOST,
    port: process.env.APAC_DB_PORT,
    database: process.env.APAC_DB_NAME,
    user: process.env.APAC_DB_USER,
    password: process.env.APAC_DB_PASSWORD,
  }),
};

// Helper function to get regional database
function getRegionalDB(region) {
  const regionLower = region?.toLowerCase();
  return regionalDBS[regionLower] || regionalDBS.na;
}

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "OK", message: "Zelda Shopping Spree API is running" });
});

// ==== GLOBAL CATALOG ENDPOINTS ====

// Get all products (from global catalog)
app.get("/api/products", async (req, res) => {
  try {
    const { category, brand, search, limit = 50, offset = 0 } = req.query;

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
    let paramCount = 1;

    if (category) {
      query += ` AND c.category_name ILIKE $${paramCount++}`;
      params.push(`%${category}%`);
    }

    if (brand) {
      query += ` AND b.brand_name ILIKE $${paramCount++}`;
      params.push(`%${brand}%`);
    }

    if (search) {
      query += ` AND p.product_name ILIKE $${paramCount++}`;
      params.push(`%${search}%`);
    }

    query += ` ORDER BY p.product_id LIMIT $${paramCount++} OFFSET $${paramCount}`;
    params.push(limit, offset);

    const result = await globalCatalogDB.query(query, params);
    res.json({ success: true, products: result.rows, count: result.rowCount });
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get single product details
app.get("/api/products/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const region = req.query.region || "na";

    // Get product from global catalog
    const productQuery = `
            SELECT p.*, b.brand_name, b.description as brand_description,
                   c.category_name, c.description as category_description
            FROM products p
            LEFT JOIN brands b ON p.brand_id = b.brand_id
            LEFT JOIN categories c ON p.category_id = c.category_id
            WHERE p.product_id = $1
        `;
    const productResult = await globalCatalogDB.query(productQuery, [id]);

    if (productResult.rowCount === 0) {
      return res
        .status(404)
        .json({ success: false, error: "Product not found" });
    }

    // Get product media
    const mediaQuery = `
            SELECT * FROM product_media
            WHERE product_id = $1
            ORDER BY display_order
        `;
    const mediaResult = await globalCatalogDB.query(mediaQuery, [id]);

    // Get product attributes
    const attributesQuery = `
            SELECT * FROM product_attributes
            WHERE product_id = $1
        `;
    const attributesResult = await globalCatalogDB.query(attributesQuery, [id]);

    // Get regional pricing
    const regionalDB = getRegionalDB(region);
    const pricingQuery = `
            SELECT * FROM regional_pricing
            WHERE product_id = $1 AND is_active = true
            ORDER BY effective_from DESC
            LIMIT 1
        `;
    const pricingResult = await regionalDB.query(pricingQuery, [id]);

    // Get inventory from regional warehouse
    const inventoryQuery = `
            SELECT SUM(quantity_available) as total_available
            FROM inventory
            WHERE product_id = $1
        `;
    const inventoryResult = await regionalDB.query(inventoryQuery, [id]);

    const product = {
      ...productResult.rows[0],
      media: mediaResult.rows,
      attributes: attributesResult.rows,
      regional_pricing: pricingResult.rows[0] || null,
      inventory: inventoryResult.rows[0] || { total_available: 0 },
    };

    res.json({ success: true, product });
  } catch (error) {
    console.error("Error fetching product details:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get brands
app.get("/api/brands", async (req, res) => {
  try {
    const result = await globalCatalogDB.query(
      "SELECT * FROM brands WHERE is_active = true ORDER BY brand_name"
    );
    res.json({ success: true, brands: result.rows });
  } catch (error) {
    console.error("Error fetching brands:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get categories
app.get("/api/categories", async (req, res) => {
  try {
    const result = await globalCatalogDB.query(
      "SELECT * FROM categories WHERE is_active = true ORDER BY display_order, category_name"
    );
    res.json({ success: true, categories: result.rows });
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==== REGIONAL USER ENDPOINTS ====

// Get all users for a region (for login dropdown)
app.get("/api/auth/users", async (req, res) => {
  try {
    const region = req.query.region || "na";
    const regionalDB = getRegionalDB(region);

    const result = await regionalDB.query(
      `SELECT user_id, email, first_name, last_name, user_type 
       FROM users 
       WHERE is_active = true 
       ORDER BY user_type, first_name`
    );

    res.json({ success: true, users: result.rows, region });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get user by email or user_id (login simulation)
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, user_id, region = "na" } = req.body;

    if (!email && !user_id) {
      return res
        .status(400)
        .json({ success: false, error: "Email or user_id is required" });
    }

    const regionalDB = getRegionalDB(region);
    
    let result;
    if (user_id) {
      result = await regionalDB.query(
        "SELECT user_id, email, first_name, last_name, user_type FROM users WHERE user_id = $1 AND is_active = true",
        [user_id]
      );
    } else {
      result = await regionalDB.query(
        "SELECT user_id, email, first_name, last_name, user_type FROM users WHERE email = $1 AND is_active = true",
        [email]
      );
    }

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    res.json({ success: true, user: result.rows[0], region });
  } catch (error) {
    console.error("Error during login:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get user shopping cart
app.get("/api/cart/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    // Get cart items with product details
    const cartQuery = `
            SELECT sc.cart_id, sc.product_id, sc.quantity, sc.added_at
            FROM shopping_cart sc
            WHERE sc.user_id = $1
            ORDER BY sc.added_at DESC
        `;
    const cartResult = await regionalDB.query(cartQuery, [userId]);

    // For each cart item, get product details from global catalog
    const cartItems = await Promise.all(
      cartResult.rows.map(async (item) => {
        const productQuery = `
                SELECT p.product_id, p.product_name, p.sku, b.brand_name,
                       pm.media_url as image
                FROM products p
                LEFT JOIN brands b ON p.brand_id = b.brand_id
                LEFT JOIN product_media pm ON p.product_id = pm.product_id AND pm.is_primary = true
                WHERE p.product_id = $1
            `;
        const productResult = await globalCatalogDB.query(productQuery, [
          item.product_id,
        ]);

        // Get regional pricing
        const pricingQuery = `
                SELECT regional_price, currency, tax_rate, discount_percentage
                FROM regional_pricing
                WHERE product_id = $1 AND is_active = true
                ORDER BY effective_from DESC
                LIMIT 1
            `;
        const pricingResult = await regionalDB.query(pricingQuery, [
          item.product_id,
        ]);

        return {
          ...item,
          product: productResult.rows[0] || null,
          pricing: pricingResult.rows[0] || null,
        };
      })
    );

    res.json({ success: true, cart_items: cartItems });
  } catch (error) {
    console.error("Error fetching cart:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Add to cart
app.post("/api/cart", async (req, res) => {
  try {
    const { user_id, product_id, quantity = 1, region = "na" } = req.body;

    if (!user_id || !product_id) {
      return res
        .status(400)
        .json({ success: false, error: "user_id and product_id are required" });
    }

    const regionalDB = getRegionalDB(region);

    // Check if item already in cart
    const checkQuery = `
            SELECT * FROM shopping_cart
            WHERE user_id = $1 AND product_id = $2
        `;
    const checkResult = await regionalDB.query(checkQuery, [
      user_id,
      product_id,
    ]);

    if (checkResult.rowCount > 0) {
      // Update quantity
      const updateQuery = `
                UPDATE shopping_cart
                SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP
                WHERE user_id = $2 AND product_id = $3
                RETURNING *
            `;
      const result = await regionalDB.query(updateQuery, [
        quantity,
        user_id,
        product_id,
      ]);
      return res.json({
        success: true,
        message: "Cart updated",
        cart_item: result.rows[0],
      });
    } else {
      // Insert new item
      const insertQuery = `
                INSERT INTO shopping_cart (user_id, product_id, quantity)
                VALUES ($1, $2, $3)
                RETURNING *
            `;
      const result = await regionalDB.query(insertQuery, [
        user_id,
        product_id,
        quantity,
      ]);
      return res.json({
        success: true,
        message: "Item added to cart",
        cart_item: result.rows[0],
      });
    }
  } catch (error) {
    console.error("Error adding to cart:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Remove from cart
app.delete("/api/cart/:cartId", async (req, res) => {
  try {
    const { cartId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);
    await regionalDB.query("DELETE FROM shopping_cart WHERE cart_id = $1", [
      cartId,
    ]);

    res.json({ success: true, message: "Item removed from cart" });
  } catch (error) {
    console.error("Error removing from cart:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get user orders
app.get("/api/orders/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    const ordersQuery = `
            SELECT o.*, 
                   COUNT(oi.order_item_id) as item_count
            FROM orders o
            LEFT JOIN order_items oi ON o.order_id = oi.order_id
            WHERE o.user_id = $1
            GROUP BY o.order_id
            ORDER BY o.order_date DESC
        `;
    const result = await regionalDB.query(ordersQuery, [userId]);

    res.json({ success: true, orders: result.rows });
  } catch (error) {
    console.error("Error fetching orders:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get order details
app.get("/api/orders/detail/:orderId", async (req, res) => {
  try {
    const { orderId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    // Get order header
    const orderQuery = `
            SELECT o.*, 
                   sa.address_line1 as ship_address1, sa.address_line2 as ship_address2,
                   sa.city as ship_city, sa.state_province as ship_state, 
                   sa.postal_code as ship_postal, sa.country as ship_country
            FROM orders o
            LEFT JOIN addresses sa ON o.shipping_address_id = sa.address_id
            WHERE o.order_id = $1
        `;
    const orderResult = await regionalDB.query(orderQuery, [orderId]);

    if (orderResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: "Order not found" });
    }

    // Get order items
    const itemsQuery = `
            SELECT * FROM order_items
            WHERE order_id = $1
            ORDER BY order_item_id
        `;
    const itemsResult = await regionalDB.query(itemsQuery, [orderId]);

    // Get payment info
    const paymentQuery = `
            SELECT * FROM payments
            WHERE order_id = $1
        `;
    const paymentResult = await regionalDB.query(paymentQuery, [orderId]);

    const order = {
      ...orderResult.rows[0],
      items: itemsResult.rows,
      payment: paymentResult.rows[0] || null,
    };

    res.json({ success: true, order });
  } catch (error) {
    console.error("Error fetching order details:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create order (simplified - no payment processing)
app.post("/api/orders", async (req, res) => {
  try {
    const {
      user_id,
      region = "na",
      shipping_address_id,
      billing_address_id,
    } = req.body;

    if (!user_id || !shipping_address_id) {
      return res.status(400).json({
        success: false,
        error: "user_id and shipping_address_id are required",
      });
    }

    const regionalDB = getRegionalDB(region);

    // Get cart items
    const cartQuery = `
            SELECT sc.*, 
                   rp.regional_price, rp.currency, rp.tax_rate
            FROM shopping_cart sc
            JOIN regional_pricing rp ON sc.product_id = rp.product_id
            WHERE sc.user_id = $1 AND rp.is_active = true
        `;
    const cartResult = await regionalDB.query(cartQuery, [user_id]);

    if (cartResult.rowCount === 0) {
      return res.status(400).json({ success: false, error: "Cart is empty" });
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

    // Generate order number
    const orderNumber = `ORD-${region.toUpperCase()}-${Date.now()}`;

    // Create order
    const orderQuery = `
            INSERT INTO orders (
                user_id, order_number, order_status, 
                shipping_address_id, billing_address_id,
                subtotal, tax_amount, shipping_cost, total_amount,
                currency, payment_status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING *
        `;
    const orderResult = await regionalDB.query(orderQuery, [
      user_id,
      orderNumber,
      "pending",
      shipping_address_id,
      billing_address_id || shipping_address_id,
      subtotal,
      tax_amount,
      shipping_cost,
      total_amount,
      cartResult.rows[0].currency,
      "pending",
    ]);

    const order_id = orderResult.rows[0].order_id;

    // Create order items
    for (const cartItem of cartResult.rows) {
      // Get product details
      const productResult = await globalCatalogDB.query(
        "SELECT product_name, sku FROM products WHERE product_id = $1",
        [cartItem.product_id]
      );

      const itemTotal = cartItem.regional_price * cartItem.quantity;
      const itemTax = (itemTotal * cartItem.tax_rate) / 100;

      await regionalDB.query(
        `
                INSERT INTO order_items (
                    order_id, product_id, product_name, sku,
                    quantity, unit_price, tax_amount, total_price
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            `,
        [
          order_id,
          cartItem.product_id,
          productResult.rows[0].product_name,
          productResult.rows[0].sku,
          cartItem.quantity,
          cartItem.regional_price,
          itemTax,
          itemTotal + itemTax,
        ]
      );
    }

    // Clear cart
    await regionalDB.query("DELETE FROM shopping_cart WHERE user_id = $1", [
      user_id,
    ]);

    res.json({
      success: true,
      message: "Order created successfully",
      order: orderResult.rows[0],
    });
  } catch (error) {
    console.error("Error creating order:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get product reviews
app.get("/api/reviews/:productId", async (req, res) => {
  try {
    const { productId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    const reviewsQuery = `
            SELECT r.*, u.first_name, u.last_name
            FROM reviews r
            JOIN users u ON r.user_id = u.user_id
            WHERE r.product_id = $1 AND r.is_published = true
            ORDER BY r.created_at DESC
            LIMIT 50
        `;
    const result = await regionalDB.query(reviewsQuery, [productId]);

    res.json({ success: true, reviews: result.rows });
  } catch (error) {
    console.error("Error fetching reviews:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==== DATABASE STATUS ENDPOINTS ====

// Get database statistics
app.get("/api/stats", async (req, res) => {
  try {
    const stats = {};

    // Global catalog stats
    const globalStats = await Promise.all([
      globalCatalogDB.query("SELECT COUNT(*) as count FROM products"),
      globalCatalogDB.query("SELECT COUNT(*) as count FROM brands"),
      globalCatalogDB.query("SELECT COUNT(*) as count FROM categories"),
    ]);

    stats.global_catalog = {
      products: parseInt(globalStats[0].rows[0].count),
      brands: parseInt(globalStats[1].rows[0].count),
      categories: parseInt(globalStats[2].rows[0].count),
    };

    // Regional stats
    for (const [region, db] of Object.entries(regionalDBS)) {
      const regionalStats = await Promise.all([
        db.query("SELECT COUNT(*) as count FROM users"),
        db.query("SELECT COUNT(*) as count FROM orders"),
        db.query("SELECT COUNT(*) as count FROM order_items"),
        db.query("SELECT COUNT(*) as count FROM reviews"),
      ]);

      stats[region] = {
        users: parseInt(regionalStats[0].rows[0].count),
        orders: parseInt(regionalStats[1].rows[0].count),
        order_items: parseInt(regionalStats[2].rows[0].count),
        reviews: parseInt(regionalStats[3].rows[0].count),
      };
    }

    res.json({ success: true, stats });
  } catch (error) {
    console.error("Error fetching stats:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Zelda Shopping Spree API running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("SIGTERM received, closing database connections...");
  await globalCatalogDB.end();
  await regionalDBS.na.end();
  await regionalDBS.eu.end();
  await regionalDBS.apac.end();
  process.exit(0);
});
