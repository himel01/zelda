/**
 * Database Configuration
 * Centralized connection pools for Global Catalog and Regional DBs
 * 
 * Environment Variables (from docker-compose.yml):
 * - GLOBAL_DB_HOST, GLOBAL_DB_PORT, GLOBAL_DB_NAME, GLOBAL_DB_USER, GLOBAL_DB_PASSWORD
 * - NA_DB_HOST, NA_DB_PORT, NA_DB_NAME, NA_DB_USER, NA_DB_PASSWORD
 * - EU_DB_HOST, EU_DB_PORT, EU_DB_NAME, EU_DB_USER, EU_DB_PASSWORD
 * - APAC_DB_HOST, APAC_DB_PORT, APAC_DB_NAME, APAC_DB_USER, APAC_DB_PASSWORD
 */
const { Pool } = require("pg");

// Global Catalog Database (Master for product data)
const globalCatalogDB = new Pool({
  host: process.env.GLOBAL_DB_HOST || "global-catalog-db",
  port: parseInt(process.env.GLOBAL_DB_PORT) || 5432,
  database: process.env.GLOBAL_DB_NAME || "global_catalog",
  user: process.env.GLOBAL_DB_USER || "admin",
  password: process.env.GLOBAL_DB_PASSWORD || "admin123",
});

// Regional Databases
const regionalDBS = {
  na: new Pool({
    host: process.env.NA_DB_HOST || "regional-na-db",
    port: parseInt(process.env.NA_DB_PORT) || 5432,
    database: process.env.NA_DB_NAME || "regional_na",
    user: process.env.NA_DB_USER || "admin",
    password: process.env.NA_DB_PASSWORD || "admin123",
  }),
  eu: new Pool({
    host: process.env.EU_DB_HOST || "regional-eu-db",
    port: parseInt(process.env.EU_DB_PORT) || 5432,
    database: process.env.EU_DB_NAME || "regional_eu",
    user: process.env.EU_DB_USER || "admin",
    password: process.env.EU_DB_PASSWORD || "admin123",
  }),
  apac: new Pool({
    host: process.env.APAC_DB_HOST || "regional-apac-db",
    port: parseInt(process.env.APAC_DB_PORT) || 5432,
    database: process.env.APAC_DB_NAME || "regional_apac",
    user: process.env.APAC_DB_USER || "admin",
    password: process.env.APAC_DB_PASSWORD || "admin123",
  }),
};

// Helper function to get regional DB by region code
const getRegionalDB = (region) => {
  const db = regionalDBS[region?.toLowerCase()];
  if (!db) {
    return regionalDBS.na; // Default to NA
  }
  return db;
};

// Graceful shutdown
const closeAllConnections = async () => {
  console.log("Closing database connections...");
  await globalCatalogDB.end();
  await regionalDBS.na.end();
  await regionalDBS.eu.end();
  await regionalDBS.apac.end();
};

module.exports = {
  globalCatalogDB,
  regionalDBS,
  getRegionalDB,
  closeAllConnections,
};
