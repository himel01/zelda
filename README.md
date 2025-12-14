# Zelda Shopping Spree

This is a distributed database prototype for an e-commerce platform. The system uses 4 separate PostgreSQL databases - one global catalog database and three regional databases for North America, Europe, and Asia-Pacific.

## What's Inside

The project has 4 databases with 30 tables total:

- Global catalog database with 6 tables for products, brands, and categories
- Three regional databases with 12 tables each for users, orders, payments, and inventory

Each table has more than 30 entries with realistic test data.

## Requirements

You need Docker Desktop installed and running.

## Setup Instructions

Open a terminal and go to the project folder:

```
cd "d:\class\Data Intensive\part-2"
```

Start all containers:

```
docker-compose up -d
```

This starts 6 containers - 4 databases, 1 backend API server, and 1 frontend app.

Check if they're running:

```
docker ps
```

You should see these containers:

- global-catalog-db on port 5432
- regional-na-db on port 5433
- regional-eu-db on port 5434
- regional-apac-db on port 5435
- backend-api on port 3000
- frontend-app on port 3001

Open your browser and go to http://localhost:3001

## Using the Application

The application has two main features:

### Feature 1: Browse and Add to Cart

When you open the app, you'll see a list of products. You can:

- Select your region from the dropdown at the top (North America, Europe, or Asia-Pacific)
- Search for products or filter by brand and category
- Click "Add to Cart" on any product
- Go to the Cart tab to see your items with prices in your region's currency

The app automatically logs you in as a test user for each region.

### Feature 2: Place an Order

After adding items to your cart:

- Click the Cart tab to review your items
- Click "Proceed to Checkout"
- Review the order details
- Click "Place Order" to complete the purchase
- Go to the Orders tab to see your order history

## Testing the API

You can test the API directly without the frontend. Open test-api.html in a browser for an interactive testing interface.

Or use curl commands:

```
curl http://localhost:3000/health
curl http://localhost:3000/api/products?limit=5
curl http://localhost:3000/api/stats
```

## Stopping the Application

To stop all containers:

```
docker-compose down
```

To remove all data and start fresh:

```
docker-compose down -v
docker-compose up -d
```

## Project Files

- backend/ - API server code
- database/ - SQL files for creating tables and adding test data
- frontend/ - React application code
- docker-compose.yml - Configuration for all the containers
- test-api.html - Tool for testing the API

## Notes

The test users are automatically logged in when you select a region:

- North America: john.smith@email.com
- Europe: hans.mueller@email.de
- Asia-Pacific: yuki.tanaka@email.jp

The checkout process is simplified for this prototype. In a real application you would select shipping addresses and payment methods.
