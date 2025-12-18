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

// ==== VENDOR ENDPOINTS ====

// Get vendor's products
app.get("/api/vendor/:vendorId/products", async (req, res) => {
  try {
    const { vendorId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    // Get vendor products with product details from local replica
    const vendorProductsQuery = `
      SELECT vp.*, p.product_name, p.sku, b.brand_name, c.category_name,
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
      ORDER BY p.product_name
    `;
    const result = await regionalDB.query(vendorProductsQuery, [vendorId]);

    res.json({ success: true, products: result.rows, region });
  } catch (error) {
    console.error("Error fetching vendor products:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get vendor sales summary
app.get("/api/vendor/:vendorId/sales", async (req, res) => {
  try {
    const { vendorId } = req.params;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    // Get sales for vendor's products
    const salesQuery = `
      SELECT vp.product_id, p.product_name,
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
      ORDER BY total_revenue DESC NULLS LAST
    `;
    const result = await regionalDB.query(salesQuery, [vendorId]);

    // Calculate totals
    const totals = result.rows.reduce((acc, row) => ({
      total_orders: acc.total_orders + parseInt(row.total_orders || 0),
      total_units: acc.total_units + parseInt(row.total_units_sold || 0),
      total_revenue: acc.total_revenue + parseFloat(row.total_revenue || 0),
      total_earnings: acc.total_earnings + parseFloat(row.vendor_earnings || 0)
    }), { total_orders: 0, total_units: 0, total_revenue: 0, total_earnings: 0 });

    res.json({ 
      success: true, 
      sales: result.rows,
      totals,
      region 
    });
  } catch (error) {
    console.error("Error fetching vendor sales:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update inventory for a vendor's product (Scenario 2: Write operation to regional DB)
app.put("/api/vendor/:vendorId/inventory/:productId", async (req, res) => {
  try {
    const { vendorId, productId } = req.params;
    const { quantity } = req.body;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    // Verify vendor owns this product
    const ownershipCheck = await regionalDB.query(
      `SELECT * FROM vendor_products WHERE vendor_user_id = $1 AND product_id = $2 AND is_active = true`,
      [vendorId, productId]
    );

    if (ownershipCheck.rows.length === 0) {
      return res.status(403).json({ 
        success: false, 
        error: "You don't have permission to update this product's inventory" 
      });
    }

    // Update inventory (upsert)
    const updateQuery = `
      INSERT INTO inventory (warehouse_id, product_id, quantity_available, last_restocked, updated_at)
      VALUES (1, $1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT (product_id) WHERE warehouse_id = 1
      DO UPDATE SET quantity_available = $2, last_restocked = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `;
    
    // First try to update existing
    const existingInventory = await regionalDB.query(
      `SELECT * FROM inventory WHERE product_id = $1`,
      [productId]
    );

    let result;
    if (existingInventory.rows.length > 0) {
      result = await regionalDB.query(
        `UPDATE inventory SET quantity_available = $1, last_restocked = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP 
         WHERE product_id = $2 RETURNING *`,
        [quantity, productId]
      );
    } else {
      result = await regionalDB.query(
        `INSERT INTO inventory (warehouse_id, product_id, quantity_available, last_restocked, updated_at)
         VALUES (1, $1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING *`,
        [productId, quantity]
      );
    }

    res.json({ 
      success: true, 
      message: `Inventory updated to ${quantity} units`,
      inventory: result.rows[0],
      region 
    });
  } catch (error) {
    console.error("Error updating inventory:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update regional pricing for a vendor's product (Scenario 2: Write operation to regional DB)
app.put("/api/vendor/:vendorId/pricing/:productId", async (req, res) => {
  try {
    const { vendorId, productId } = req.params;
    const { price, discount_percentage } = req.body;
    const region = req.query.region || "na";

    const regionalDB = getRegionalDB(region);

    // Verify vendor owns this product
    const ownershipCheck = await regionalDB.query(
      `SELECT * FROM vendor_products WHERE vendor_user_id = $1 AND product_id = $2 AND is_active = true`,
      [vendorId, productId]
    );

    if (ownershipCheck.rows.length === 0) {
      return res.status(403).json({ 
        success: false, 
        error: "You don't have permission to update this product's pricing" 
      });
    }

    // Get existing pricing to preserve currency
    const existingPricing = await regionalDB.query(
      `SELECT * FROM regional_pricing WHERE product_id = $1 AND is_active = true`,
      [productId]
    );

    let result;
    if (existingPricing.rows.length > 0) {
      const updateFields = [];
      const values = [];
      let paramIndex = 1;

      if (price !== undefined) {
        updateFields.push(`regional_price = $${paramIndex}`);
        values.push(price);
        paramIndex++;
      }
      if (discount_percentage !== undefined) {
        updateFields.push(`discount_percentage = $${paramIndex}`);
        values.push(discount_percentage);
        paramIndex++;
      }
      
      values.push(productId);
      
      result = await regionalDB.query(
        `UPDATE regional_pricing SET ${updateFields.join(', ')}, effective_from = CURRENT_TIMESTAMP 
         WHERE product_id = $${paramIndex} AND is_active = true RETURNING *`,
        values
      );
    } else {
      // Insert new pricing
      const currency = region === 'eu' ? 'EUR' : region === 'apac' ? 'JPY' : 'USD';
      result = await regionalDB.query(
        `INSERT INTO regional_pricing (product_id, regional_price, currency, discount_percentage, is_active)
         VALUES ($1, $2, $3, $4, true) RETURNING *`,
        [productId, price, currency, discount_percentage || 0]
      );
    }

    res.json({ 
      success: true, 
      message: `Pricing updated successfully`,
      pricing: result.rows[0],
      region 
    });
  } catch (error) {
    console.error("Error updating pricing:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==== REPLICATION / SYNC ENDPOINTS ====

// Get catalog sync status across regions
app.get("/api/admin/catalog-status", async (req, res) => {
  try {
    const status = {
      global_catalog: {},
      regions: {}
    };

    // Get global catalog counts
    const globalCounts = await Promise.all([
      globalCatalogDB.query("SELECT COUNT(*) as count FROM products WHERE is_active = true"),
      globalCatalogDB.query("SELECT COUNT(*) as count FROM brands WHERE is_active = true"),
      globalCatalogDB.query("SELECT COUNT(*) as count FROM categories WHERE is_active = true"),
      globalCatalogDB.query("SELECT MAX(updated_at) as last_update FROM products"),
    ]);

    status.global_catalog = {
      products: parseInt(globalCounts[0].rows[0].count),
      brands: parseInt(globalCounts[1].rows[0].count),
      categories: parseInt(globalCounts[2].rows[0].count),
      last_update: globalCounts[3].rows[0].last_update
    };

    // Get regional replica counts and sync times
    for (const [region, db] of Object.entries(regionalDBS)) {
      try {
        const regionalCounts = await Promise.all([
          db.query("SELECT COUNT(*) as count FROM products"),
          db.query("SELECT COUNT(*) as count FROM brands"),
          db.query("SELECT COUNT(*) as count FROM categories"),
          db.query("SELECT MAX(synced_at) as last_sync FROM products"),
        ]);

        status.regions[region] = {
          products: parseInt(regionalCounts[0].rows[0].count),
          brands: parseInt(regionalCounts[1].rows[0].count),
          categories: parseInt(regionalCounts[2].rows[0].count),
          last_sync: regionalCounts[3].rows[0].last_sync,
          in_sync: parseInt(regionalCounts[0].rows[0].count) === status.global_catalog.products
        };
      } catch (err) {
        status.regions[region] = { error: err.message };
      }
    }

    res.json({ success: true, status });
  } catch (error) {
    console.error("Error fetching catalog status:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Sync catalog to a specific region (Manual sync demonstration)
app.post("/api/admin/sync-catalog/:region", async (req, res) => {
  try {
    const { region } = req.params;
    const regionalDB = getRegionalDB(region);

    if (!regionalDB) {
      return res.status(400).json({ success: false, error: "Invalid region" });
    }

    const syncResults = {
      brands: 0,
      categories: 0,
      products: 0,
      product_media: 0
    };

    // Sync brands
    const brandsResult = await globalCatalogDB.query(
      "SELECT * FROM brands WHERE is_active = true"
    );
    for (const brand of brandsResult.rows) {
      await regionalDB.query(`
        INSERT INTO brands (brand_id, brand_name, description, country_of_origin, website_url, is_active, synced_at)
        VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
        ON CONFLICT (brand_id) DO UPDATE SET
          brand_name = EXCLUDED.brand_name,
          description = EXCLUDED.description,
          country_of_origin = EXCLUDED.country_of_origin,
          website_url = EXCLUDED.website_url,
          is_active = EXCLUDED.is_active,
          synced_at = CURRENT_TIMESTAMP
      `, [brand.brand_id, brand.brand_name, brand.description, brand.country_of_origin, brand.website_url, brand.is_active]);
      syncResults.brands++;
    }

    // Sync categories
    const categoriesResult = await globalCatalogDB.query(
      "SELECT * FROM categories WHERE is_active = true"
    );
    for (const cat of categoriesResult.rows) {
      await regionalDB.query(`
        INSERT INTO categories (category_id, category_name, parent_category_id, description, display_order, is_active, synced_at)
        VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
        ON CONFLICT (category_id) DO UPDATE SET
          category_name = EXCLUDED.category_name,
          parent_category_id = EXCLUDED.parent_category_id,
          description = EXCLUDED.description,
          display_order = EXCLUDED.display_order,
          is_active = EXCLUDED.is_active,
          synced_at = CURRENT_TIMESTAMP
      `, [cat.category_id, cat.category_name, cat.parent_category_id, cat.description, cat.display_order, cat.is_active]);
      syncResults.categories++;
    }

    // Sync products (without base_price - that's in regional_pricing)
    const productsResult = await globalCatalogDB.query(
      "SELECT * FROM products WHERE is_active = true"
    );
    for (const prod of productsResult.rows) {
      await regionalDB.query(`
        INSERT INTO products (product_id, sku, brand_id, category_id, product_name, weight_kg, dimensions_cm, global_rating, review_count, is_active, synced_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP)
        ON CONFLICT (product_id) DO UPDATE SET
          sku = EXCLUDED.sku,
          brand_id = EXCLUDED.brand_id,
          category_id = EXCLUDED.category_id,
          product_name = EXCLUDED.product_name,
          weight_kg = EXCLUDED.weight_kg,
          dimensions_cm = EXCLUDED.dimensions_cm,
          global_rating = EXCLUDED.global_rating,
          review_count = EXCLUDED.review_count,
          is_active = EXCLUDED.is_active,
          synced_at = CURRENT_TIMESTAMP
      `, [prod.product_id, prod.sku, prod.brand_id, prod.category_id, prod.product_name, prod.weight_kg, prod.dimensions_cm, prod.global_rating, prod.review_count, prod.is_active]);
      syncResults.products++;
    }

    // Sync product_media
    const mediaResult = await globalCatalogDB.query(
      "SELECT * FROM product_media"
    );
    for (const media of mediaResult.rows) {
      await regionalDB.query(`
        INSERT INTO product_media (media_id, product_id, media_type, media_url, thumbnail_url, display_order, is_primary, synced_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
        ON CONFLICT (media_id) DO UPDATE SET
          product_id = EXCLUDED.product_id,
          media_type = EXCLUDED.media_type,
          media_url = EXCLUDED.media_url,
          thumbnail_url = EXCLUDED.thumbnail_url,
          display_order = EXCLUDED.display_order,
          is_primary = EXCLUDED.is_primary,
          synced_at = CURRENT_TIMESTAMP
      `, [media.media_id, media.product_id, media.media_type, media.media_url, media.thumbnail_url, media.display_order, media.is_primary]);
      syncResults.product_media++;
    }

    res.json({ 
      success: true, 
      message: `Catalog synced to ${region.toUpperCase()} region`,
      synced: syncResults,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error("Error syncing catalog:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Simulate a catalog change in global (for demonstration)
app.post("/api/admin/demo/update-product", async (req, res) => {
  try {
    const { product_id, new_rating } = req.body;

    if (!product_id) {
      return res.status(400).json({ success: false, error: "product_id is required" });
    }

    // Update product in global catalog
    const result = await globalCatalogDB.query(`
      UPDATE products 
      SET global_rating = $1, updated_at = CURRENT_TIMESTAMP
      WHERE product_id = $2
      RETURNING product_id, product_name, global_rating, updated_at
    `, [new_rating || (Math.random() * 2 + 3).toFixed(1), product_id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: "Product not found" });
    }

    res.json({
      success: true,
      message: "Product updated in Global Catalog. Regional replicas are now OUT OF SYNC until next sync.",
      product: result.rows[0]
    });
  } catch (error) {
    console.error("Error updating product:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Compare a product across all regions (show consistency/drift)
app.get("/api/admin/compare-product/:productId", async (req, res) => {
  try {
    const { productId } = req.params;
    const comparison = {
      global: null,
      regions: {}
    };

    // Get from global
    const globalResult = await globalCatalogDB.query(
      "SELECT product_id, product_name, global_rating, review_count, updated_at FROM products WHERE product_id = $1",
      [productId]
    );
    comparison.global = globalResult.rows[0] || null;

    // Get from each region
    for (const [region, db] of Object.entries(regionalDBS)) {
      try {
        const regionalResult = await db.query(
          "SELECT product_id, product_name, global_rating, review_count, synced_at FROM products WHERE product_id = $1",
          [productId]
        );
        const regionalData = regionalResult.rows[0] || null;
        comparison.regions[region] = {
          ...regionalData,
          in_sync: regionalData && comparison.global 
            ? regionalData.global_rating === comparison.global.global_rating 
            : false
        };
      } catch (err) {
        comparison.regions[region] = { error: err.message };
      }
    }

    res.json({ success: true, comparison });
  } catch (error) {
    console.error("Error comparing product:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==== TWO-SPEED REPLICATION ENDPOINTS ====

// Search product by SKU across all databases (Federated Query)
app.get("/api/replication/product", async (req, res) => {
  try {
    const { sku } = req.query;
    
    if (!sku) {
      return res.status(400).json({ success: false, error: "SKU is required" });
    }

    const result = {
      sku,
      global: null,
      regions: {}
    };

    // Query Global Catalog
    const globalQuery = `
      SELECT p.product_id, p.sku, p.product_name, p.brand_id, p.category_id,
             p.is_active, p.global_rating, p.review_count, p.base_price,
             p.updated_at,
             b.brand_name, c.category_name
      FROM products p
      LEFT JOIN brands b ON p.brand_id = b.brand_id
      LEFT JOIN categories c ON p.category_id = c.category_id
      WHERE p.sku = $1
    `;
    const globalResult = await globalCatalogDB.query(globalQuery, [sku]);
    result.global = globalResult.rows[0] || null;

    // Query each regional database
    for (const [region, db] of Object.entries(regionalDBS)) {
      try {
        const regionalQuery = `
          SELECT p.product_id, p.sku, p.product_name, p.brand_id, p.category_id,
                 p.is_active, p.global_rating, p.review_count,
                 p.synced_at,
                 b.brand_name, c.category_name,
                 rp.regional_price, rp.currency, rp.discount_percentage,
                 inv.quantity_available as inventory
          FROM products p
          LEFT JOIN brands b ON p.brand_id = b.brand_id
          LEFT JOIN categories c ON p.category_id = c.category_id
          LEFT JOIN regional_pricing rp ON p.product_id = rp.product_id AND rp.is_active = true
          LEFT JOIN inventory inv ON p.product_id = inv.product_id
          WHERE p.sku = $1
        `;
        const regionalResult = await db.query(regionalQuery, [sku]);
        const regionalData = regionalResult.rows[0] || null;
        
        result.regions[region] = regionalData ? {
          ...regionalData,
          // Check sync status for different field types
          critical_in_sync: regionalData && result.global 
            ? (regionalData.product_name === result.global.product_name && 
               regionalData.is_active === result.global.is_active)
            : false,
          noncritical_in_sync: regionalData && result.global
            ? (parseFloat(regionalData.global_rating) === parseFloat(result.global.global_rating) &&
               parseInt(regionalData.review_count) === parseInt(result.global.review_count))
            : false
        } : null;
      } catch (err) {
        result.regions[region] = { error: err.message };
      }
    }

    res.json({ success: true, result });
  } catch (error) {
    console.error("Error in federated product query:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update CRITICAL fields (immediate sync to all regions - Strict Track)
app.post("/api/replication/update-critical", async (req, res) => {
  try {
    const { product_id, product_name, is_active } = req.body;

    if (!product_id) {
      return res.status(400).json({ success: false, error: "product_id is required" });
    }

    // Build dynamic update query
    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (product_name !== undefined) {
      updates.push(`product_name = $${paramIndex}`);
      values.push(product_name);
      paramIndex++;
    }
    if (is_active !== undefined) {
      updates.push(`is_active = $${paramIndex}`);
      values.push(is_active);
      paramIndex++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, error: "No critical fields to update" });
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(product_id);

    // 1. Update Global Catalog
    const globalUpdateQuery = `
      UPDATE products 
      SET ${updates.join(', ')}
      WHERE product_id = $${paramIndex}
      RETURNING *
    `;
    const globalResult = await globalCatalogDB.query(globalUpdateQuery, values);

    if (globalResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: "Product not found in Global Catalog" });
    }

    const updatedProduct = globalResult.rows[0];

    // 2. IMMEDIATELY sync to ALL regional databases (Strict Track - Eager Replication)
    const syncResults = {};
    for (const [region, db] of Object.entries(regionalDBS)) {
      try {
        await db.query(`
          UPDATE products 
          SET product_name = $1, is_active = $2, synced_at = CURRENT_TIMESTAMP
          WHERE product_id = $3
        `, [updatedProduct.product_name, updatedProduct.is_active, product_id]);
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
  } catch (error) {
    console.error("Error updating critical fields:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update NON-CRITICAL fields (Global only - regions sync later - Fast Track)
app.post("/api/replication/update-noncritical", async (req, res) => {
  try {
    const { product_id, global_rating, review_count } = req.body;

    if (!product_id) {
      return res.status(400).json({ success: false, error: "product_id is required" });
    }

    // Build dynamic update query
    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (global_rating !== undefined) {
      updates.push(`global_rating = $${paramIndex}`);
      values.push(global_rating);
      paramIndex++;
    }
    if (review_count !== undefined) {
      updates.push(`review_count = $${paramIndex}`);
      values.push(review_count);
      paramIndex++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, error: "No non-critical fields to update" });
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(product_id);

    // Update ONLY Global Catalog (not regional - that's the "eventual" part)
    const globalUpdateQuery = `
      UPDATE products 
      SET ${updates.join(', ')}
      WHERE product_id = $${paramIndex}
      RETURNING *
    `;
    const globalResult = await globalCatalogDB.query(globalUpdateQuery, values);

    if (globalResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: "Product not found in Global Catalog" });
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
  } catch (error) {
    console.error("Error updating non-critical fields:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Manual sync for non-critical data (Eventual Consistency trigger)
app.post("/api/replication/sync-noncritical/:region", async (req, res) => {
  try {
    const { region } = req.params;
    const regionalDB = getRegionalDB(region);

    if (!regionalDB) {
      return res.status(400).json({ success: false, error: "Invalid region" });
    }

    // Get all products from global with non-critical fields
    const globalProducts = await globalCatalogDB.query(`
      SELECT product_id, global_rating, review_count FROM products
    `);

    let synced = 0;
    for (const product of globalProducts.rows) {
      await regionalDB.query(`
        UPDATE products 
        SET global_rating = $1, review_count = $2, synced_at = CURRENT_TIMESTAMP
        WHERE product_id = $3
      `, [product.global_rating, product.review_count, product.product_id]);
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
  } catch (error) {
    console.error("Error syncing non-critical data:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get list of all SKUs for dropdown
app.get("/api/replication/skus", async (req, res) => {
  try {
    const result = await globalCatalogDB.query(`
      SELECT product_id, sku, product_name 
      FROM products 
      WHERE is_active = true 
      ORDER BY sku
    `);
    res.json({ success: true, products: result.rows });
  } catch (error) {
    console.error("Error fetching SKUs:", error);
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
