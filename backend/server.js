/**
 * Zelda Shopping Spree - Backend API Server
 * Modular Express.js server with PostgreSQL multi-database support
 */
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");

// Configuration
const { globalCatalogDB, regionalDBS, getRegionalDB, closeAllConnections } = require("./config/database");
const { errorHandler } = require("./middleware/errorHandler");

// Route imports
const productRoutes = require("./routes/products");
const authRoutes = require("./routes/auth");
const cartRoutes = require("./routes/cart");
const orderRoutes = require("./routes/orders");
const vendorRoutes = require("./routes/vendor");
const adminRoutes = require("./routes/admin");
const replicationRoutes = require("./routes/replication");

const app = express();
const PORT = process.env.PORT || 3000;

// ========== MIDDLEWARE ==========
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Request logging (development)
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// ========== HEALTH CHECK ==========
app.get("/health", (req, res) => {
  res.json({ status: "OK", message: "Zelda Shopping Spree API is running" });
});

// ========== API ROUTES ==========

// Product routes: /api/products/*
app.use("/api/products", productRoutes);

// Legacy routes for brands/categories (backward compatibility)
app.get("/api/brands", async (req, res) => {
  try {
    const result = await globalCatalogDB.query(
      "SELECT * FROM brands WHERE is_active = true ORDER BY brand_name"
    );
    res.json({ success: true, brands: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get("/api/categories", async (req, res) => {
  try {
    const result = await globalCatalogDB.query(
      "SELECT * FROM categories WHERE is_active = true ORDER BY display_order, category_name"
    );
    res.json({ success: true, categories: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Legacy route for reviews (backward compatibility)
app.get("/api/reviews/:productId", async (req, res) => {
  const { productId } = req.params;
  const region = req.query.region || "na";
  try {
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
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Auth routes: /api/auth/*
app.use("/api/auth", authRoutes);

// Cart routes: /api/cart/*
app.use("/api/cart", cartRoutes);

// Order routes: /api/orders/*
app.use("/api/orders", orderRoutes);

// Vendor routes: /api/vendor/*
app.use("/api/vendor", vendorRoutes);

// Admin routes: /api/admin/*
app.use("/api/admin", adminRoutes);

// Replication routes: /api/replication/*
app.use("/api/replication", replicationRoutes);

// Database stats endpoint
app.get("/api/stats", async (req, res) => {
  try {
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
  } catch (error) {
    console.error("Error fetching stats:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========== ERROR HANDLING ==========
app.use(errorHandler);

// ========== 404 HANDLER ==========
app.use((req, res) => {
  res.status(404).json({ success: false, error: "Endpoint not found" });
});

// ========== GRACEFUL SHUTDOWN ==========
const shutdown = async () => {
  console.log("\nShutting down gracefully...");
  await closeAllConnections();
  process.exit(0);
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

// ========== START SERVER ==========
app.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`🎮 Zelda Shopping Spree API Server`);
  console.log(`========================================`);
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🗄️  Databases: Global Catalog + 3 Regional (NA, EU, APAC)`);
  console.log(`========================================\n`);
});
