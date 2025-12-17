# Zelda Shopping Spree

A distributed database prototype for a global e-commerce marketplace platform.

## Platform Overview

**Zelda is a global e-commerce marketplace similar to Amazon**, where multiple vendors can list and sell products to customers worldwide. The platform hosts thousands of brands across categories like electronics, fashion, and home goods. Vendors manage their own inventory and regional pricing, while Zelda handles the platform infrastructure, customer experience, and regional fulfillment.

### Key Stakeholders (Personas)

| Persona | Role | Description |
|---------|------|-------------|
| **Chloe** | Customer | Shops from Europe, browses products, places orders |
| **Kenji** | Vendor | Manages product inventory and pricing in APAC region |
| **Himel** | Employee | Operations lead, monitors cross-region data |

## Architecture

The system uses **4 separate PostgreSQL databases** demonstrating distributed database concepts:

```
┌─────────────────────────────────────────────────────────────────┐
│                     GLOBAL CATALOG DB                           │
│         (Products, Brands, Categories, Media)                   │
│              Shared across all regions                          │
└─────────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              │               │               │
              ▼               ▼               ▼
      ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
      │  REGIONAL   │ │  REGIONAL   │ │  REGIONAL   │
      │     NA      │ │     EU      │ │    APAC     │
      │             │ │             │ │             │
      │ • Users     │ │ • Users     │ │ • Users     │
      │ • Orders    │ │ • Orders    │ │ • Orders    │
      │ • Payments  │ │ • Payments  │ │ • Payments  │
      │ • Inventory │ │ • Inventory │ │ • Inventory │
      │ • Pricing   │ │ • Pricing   │ │ • Pricing   │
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

```sql
-- Global analysis example: Count all orders across regions
SELECT 'NA' as region, COUNT(*) FROM regional_na.orders
UNION ALL
SELECT 'EU' as region, COUNT(*) FROM regional_eu.orders
UNION ALL
SELECT 'APAC' as region, COUNT(*) FROM regional_apac.orders;
```

## Database Contents

| Database | Tables | Purpose |
|----------|--------|---------|
| Global Catalog | 6 | Products, brands, categories, media, attributes, translations |
| Regional NA | 11 | Users, orders, payments, inventory, addresses, cart, reviews |
| Regional EU | 11 | Same structure as NA, different data |
| Regional APAC | 11 | Same structure as NA, different data |

Each table contains **30+ entries** with realistic test data.

## Requirements

- Docker Desktop installed and running

## Setup Instructions

1. Open a terminal and navigate to the project folder

2. Start all containers:
```bash
docker-compose up -d
```

3. Verify containers are running:
```bash
docker ps
```

You should see 6 containers:
| Container | Port | Purpose |
|-----------|------|---------|
| global-catalog-db | 5432 | Product catalog |
| regional-na-db | 5433 | North America data |
| regional-eu-db | 5434 | Europe data |
| regional-apac-db | 5435 | Asia-Pacific data |
| backend-api | 3000 | REST API server |
| frontend-app | 3001 | React application |

4. Open http://localhost:3001 in your browser

## User Scenarios

### Scenario 1: Customer Shopping (Chloe)

1. Select a region and login as a **customer**
2. Browse products with regional pricing
3. Add items to cart
4. Proceed to checkout and place order
5. View order history

**Demonstrates:** Read from global catalog + regional pricing/inventory

### Scenario 2: Vendor Management (Kenji)

1. Login as a **vendor**
2. View products with inventory levels
3. Update stock quantities
4. Modify regional pricing

**Demonstrates:** Write operations to regional database (horizontal partitioning)

### Scenario 3: Cross-Region View (Himel)

1. Login as an **employee**
2. Search for a product by SKU
3. View product data from all 3 regions side-by-side

**Demonstrates:** Federated query pattern across distributed databases

## Stopping the Application

```bash
# Stop containers
docker-compose down

# Stop and remove all data (fresh start)
docker-compose down -v
docker-compose up -d
```

## Project Structure

```
zelda/
├── backend/           # Node.js + Express API server
├── frontend/          # React application
├── database/
│   ├── global-catalog/   # Product catalog SQL
│   ├── regional-na/      # North America SQL
│   ├── regional-eu/      # Europe SQL
│   └── regional-apac/    # Asia-Pacific SQL
├── docker-compose.yml    # Container orchestration
└── test-api.html         # API testing tool
```

## Tech Stack

- **Databases:** PostgreSQL 15 (4 instances)
- **Backend:** Node.js + Express
- **Frontend:** React
- **Infrastructure:** Docker + Docker Compose
