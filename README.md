# 🛍️ Zelda Shopping Spree

A production-ready distributed database prototype for a global e-commerce marketplace platform.

## Platform Overview

**Zelda is a global e-commerce marketplace similar to Amazon**, where multiple vendors can list and sell products to customers worldwide. The platform hosts thousands of brands across categories like electronics, fashion, and home goods. Vendors manage their own inventory and regional pricing, while Zelda handles the platform infrastructure, customer experience, and regional fulfillment.

### Key Stakeholders (Personas)

| Persona | Role | Description |
|---------|------|-------------|
| **Customer** | Shopper | Browses products, manages cart, places orders |
| **Vendor** | Seller | Manages product inventory and regional pricing |
| **Employee** | Operations | Monitors cross-region data, manages replication |

## Architecture

The system uses **4 separate PostgreSQL 15 databases** demonstrating distributed database concepts:

```
┌─────────────────────────────────────────────────────────────────┐
│                     GLOBAL CATALOG DB                           │
│              (Products, Brands, Categories, Media)              │
│                   Shared across all regions                     │
│                        Port: 5432                               │
└─────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              │               │               │
              ▼               ▼               ▼
      ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
      │  REGIONAL   │ │  REGIONAL   │ │  REGIONAL   │
      │     NA      │ │     EU      │ │    APAC     │
      │  Port:5433  │ │  Port:5434  │ │  Port:5435  │
      │             │ │             │ │             │
      │ • Users     │ │ • Users     │ │ • Users     │
      │ • Orders    │ │ • Orders    │ │ • Orders    │
      │ • Payments  │ │ • Payments  │ │ • Payments  │
      │ • Inventory │ │ • Inventory │ │ • Inventory │
      │ • Pricing   │ │ • Pricing   │ │ • Pricing   │
      │ • Cart      │ │ • Cart      │ │ • Cart      │
      └─────────────┘ └─────────────┘ └─────────────┘
```

### How Global and Local Schemas Connect

The global catalog and regional databases are connected through the `product_id` reference:

| Global Catalog | Regional DBs | Connection |
|----------------|--------------|------------|
| `products.product_id` | `regional_pricing.product_id` | Product pricing per region |
| `products.product_id` | `inventory.product_id` | Stock levels per warehouse |
| `products.product_id` | `order_items.product_id` | Products in customer orders |

**Note:** Since PostgreSQL cannot create foreign keys across database instances, this connection is maintained at the **application level**. The backend API queries the global catalog for product info and the appropriate regional database for pricing/inventory, then combines the results.

### Regional Data Separation & Overlapping IDs

Each regional database has **independent auto-incrementing IDs**. This means:

| Region | user_id = 1 | order_id = 1 |
|--------|-------------|--------------|
| NA | John Smith | ORD-NA-20241201-001 |
| EU | Hans Mueller | ORD-EU-20241201-001 |
| APAC | Kenji Tanaka | ORD-APAC-20241201-001 |

**Three different people all have `user_id = 1`!**

**Solution for Global Analytics:**

To uniquely identify records across regions, we use a **composite key pattern**:
- `(region, user_id)` - uniquely identifies a user globally
- `(region, order_id)` - uniquely identifies an order globally

Additionally, `order_number` includes a region prefix (e.g., `ORD-NA-xxx`, `ORD-EU-xxx`) for human-readable uniqueness.

## Database Contents

| Database | Tables | Purpose |
|----------|--------|---------|
| Global Catalog | 6 | Products, brands, categories, media |
| Regional NA | 12 | Users, orders, payments, inventory, addresses, cart, reviews, pricing |
| Regional EU | 12 | Same structure as NA, different data |
| Regional APAC | 12 | Same structure as NA, different data |

Each database includes:
- **50 products** in the global catalog
- **50 regional pricing entries** per region (with different prices, currencies, and tax rates)
- **30+ users, orders, and other entities** per region

## Requirements

- **Docker Desktop** installed and running
- **Git** (to clone the repository)
- No other dependencies required - everything runs in containers!

## Quick Start (Fresh Setup)

### 1. Clone the Repository

```bash
git clone https://github.com/himel01/zelda.git
cd zelda
```

### 2. Start All Services

```bash
docker-compose up -d
```

This single command:
- Pulls PostgreSQL 15 image
- Builds the backend and frontend Docker images
- Creates 4 databases with all tables and seed data
- Starts the API server and React frontend
- Sets up networking between all services

### 3. Wait for Health Checks

The first startup takes 2-3 minutes. Check status:

```bash
docker ps
```

Wait until all containers show `healthy` status:

| Container | Port | Status |
|-----------|------|--------|
| global-catalog-db | 5432 | healthy |
| regional-na-db | 5433 | healthy |
| regional-eu-db | 5434 | healthy |
| regional-apac-db | 5435 | healthy |
| backend-api | 3000 | running |
| frontend-app | 3001 | running |

### 4. Verify Backend

```bash
curl http://localhost:3000/health
```

Should return: `{"status":"ok","databases":{"global":"connected",...}}`

### 5. Open the Application

Open http://localhost:3001 in your browser.

## User Scenarios

### Scenario 1: Customer Shopping

1. Select a **region** (NA/EU/APAC)
2. Login as a **customer** user
3. Browse products with regional pricing
4. Add items to cart
5. Proceed to checkout and place order
6. View order history in Orders tab

**Demonstrates:** Read from global catalog + regional pricing/inventory, write to regional orders

### Scenario 2: Vendor Management

1. Select a region and login as a **vendor**
2. Automatically redirected to **Vendor Dashboard**
3. View products with inventory levels
4. Update stock quantities
5. Modify regional pricing and discounts

**Demonstrates:** Write operations to regional database (inventory, pricing)

### Scenario 3: Cross-Region View (Employee)

1. Login as an **employee**
2. Automatically redirected to **Replication Demo**
3. Search for a product by SKU
4. View product data from all 3 regions side-by-side
5. Update global product info or sync regional data
6. **Test Trigger Protection** - Verify database triggers that protect replicated data

**Demonstrates:** Federated query pattern across distributed databases, trigger-based data protection

## Key Features

### Regional Pricing with Tax Rates

Each region has its own pricing, currency, and tax rates stored in the `regional_pricing` table:

| Region | Currency | Tax Rate | Example |
|--------|----------|----------|---------|
| NA | USD | 8.5% | $299.99 + $25.50 tax |
| EU | EUR | 19% | €269.99 + €51.30 tax |
| APAC | USD | 10% | $289.99 + $29.00 tax |

The UI displays a **region indicator banner** showing the current region's flag, name, currency, and database source.

### PostgreSQL Triggers for Replicated Data

The system uses **12 PostgreSQL triggers** to protect replicated data from accidental modification:

| Table | Trigger | Purpose |
|-------|---------|---------|
| products | before_update_products | Blocks direct updates |
| brands | before_update_brands | Blocks direct updates |
| categories | before_update_categories | Blocks direct updates |
| product_media | before_update_product_media | Blocks direct updates |

**How Triggers Work:**
- **Direct Update** (blocked): `UPDATE products SET product_name = 'X' WHERE id = 1;`
- **Sync Update** (allowed): `UPDATE products SET product_name = 'X', synced_at = NOW() WHERE id = 1;`

The trigger function `check_sync_update()` checks if `synced_at` is being modified. If not, the update is rejected to prevent accidental overwrites of replicated data.

## Stopping & Resetting

```bash
# Stop all containers (data preserved)
docker-compose down

# Stop and remove all data (complete fresh start)
docker-compose down -v
docker-compose up -d
```

## Project Structure

```
zelda/
├── backend/                  # Node.js + Express API
│   ├── server.js            # Main entry point
│   ├── config/
│   │   └── database.js      # 4 DB connection pools
│   ├── middleware/
│   │   └── errorHandler.js  # Centralized error handling
│   ├── routes/
│   │   ├── products.js      # Global catalog APIs
│   │   ├── cart.js          # Regional cart operations
│   │   ├── orders.js        # Regional order operations
│   │   ├── vendor.js        # Vendor dashboard APIs
│   │   ├── replication.js   # Cross-region demo APIs
│   │   ├── auth.js          # User authentication
│   │   └── admin.js         # Admin operations
│   ├── Dockerfile
│   └── .dockerignore
├── frontend/                 # React Application
│   ├── src/
│   │   ├── App.js           # Main app with routing
│   │   ├── components/
│   │   │   ├── LoginScreen.js      # User login & region selection
│   │   │   ├── ProductList.js      # Product catalog with region banner
│   │   │   ├── ShoppingCart.js     # Cart management
│   │   │   ├── OrderManagement.js  # Order history & checkout
│   │   │   ├── VendorDashboard.js  # Vendor inventory & pricing
│   │   │   ├── ReplicationDemo.js  # Cross-region visualization
│   │   │   └── Shared.js           # Reusable components
│   │   └── services/
│   │       └── api.js       # Axios API client
│   ├── Dockerfile
│   └── .dockerignore
├── database/
│   ├── global-catalog/      # Global DB schema + seed data
│   ├── regional-na/         # NA region schema + seed data
│   ├── regional-eu/         # EU region schema + seed data
│   └── regional-apac/       # APAC region schema + seed data
├── local/                   # Local development files (video scripts, notes)
├── docker-compose.yml       # Complete infrastructure config
├── .gitignore
└── test-api.html            # Interactive API testing tool
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Databases** | PostgreSQL 15 (4 instances) |
| **Backend** | Node.js 18 + Express.js |
| **Frontend** | React 18 with Hooks |
| **Infrastructure** | Docker + Docker Compose |
| **Networking** | Docker Bridge Network |

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check for all databases |
| `/api/products` | GET | List products from global catalog |
| `/api/cart/:userId` | GET | Get user's cart (regional) |
| `/api/cart` | POST | Add item to cart |
| `/api/orders/:userId` | GET | Get user's orders (regional) |
| `/api/orders` | POST | Create new order |
| `/api/vendor/:userId/products` | GET | Vendor's products |
| `/api/vendor/inventory` | PUT | Update inventory |
| `/api/replication/product` | GET | Cross-region product view |
| `/api/replication/test-trigger/direct` | POST | Test direct update (blocked by trigger) |
| `/api/replication/test-trigger/sync` | POST | Test sync update (allowed) |
| `/api/auth/users` | GET | Get users by role |
| `/api/auth/login` | POST | User login |

## Troubleshooting

### Containers not starting?

```bash
# Check logs
docker-compose logs

# Check specific container
docker logs backend-api
```

### Database not connecting?

```bash
# Verify databases are healthy
docker ps

# Test database connection
docker exec global-catalog-db psql -U admin -d global_catalog -c "SELECT COUNT(*) FROM products;"
```

### Frontend not loading?

```bash
# Check frontend logs
docker logs frontend-app

# Rebuild frontend
docker-compose build frontend --no-cache
docker-compose up -d frontend
```

### Port conflicts?

If ports 5432-5435, 3000, or 3001 are in use:

```bash
# Find what's using the port (Windows)
netstat -ano | findstr :3000

# Or change ports in docker-compose.yml
```

### Complete Reset

```bash
docker-compose down -v
docker system prune -f
docker-compose up -d
```

## Testing the API

Open `test-api.html` in a browser for an interactive API testing interface.

Or use curl:

```bash
# Health check
curl http://localhost:3000/health

# Get products
curl http://localhost:3000/api/products?limit=5

# Get cart for user 1 in NA region
curl "http://localhost:3000/api/cart/1?region=na"
```

## License

This project is for educational purposes as part of a distributed database course.

---

## AI Assistance Disclosure

This project was developed with assistance from **GitHub Copilot**, which was used for:
- Code debugging and error resolution
- Code suggestions and improvements
- Documentation assistance

All AI-generated code was reviewed, tested, and validated by us.

---

*Updated: December 2025*
