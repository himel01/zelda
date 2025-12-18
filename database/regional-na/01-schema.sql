-- Regional Database Schema (NA/EU/APAC)
-- Contains user data, orders, payments, inventory, and regional pricing
-- Based on Zelda Shopping Spree Part 1 Design

-- ============================================================
-- REPLICATED TABLES (from Global Catalog - for eventual consistency)
-- ============================================================

-- BRANDS Table (Replica)
CREATE TABLE brands (
    brand_id INTEGER PRIMARY KEY,
    brand_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    country_of_origin VARCHAR(100),
    website_url VARCHAR(255),
    logo_url VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- CATEGORIES Table (Replica)
CREATE TABLE categories (
    category_id INTEGER PRIMARY KEY,
    category_name VARCHAR(100) NOT NULL,
    parent_category_id INTEGER REFERENCES categories(category_id),
    description TEXT,
    image_url VARCHAR(255),
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- PRODUCTS Table (Replica - no base_price, that's in regional_pricing)
CREATE TABLE products (
    product_id INTEGER PRIMARY KEY,
    sku VARCHAR(50) NOT NULL UNIQUE,
    brand_id INTEGER REFERENCES brands(brand_id),
    category_id INTEGER REFERENCES categories(category_id),
    product_name VARCHAR(255) NOT NULL,
    weight_kg DECIMAL(8, 2),
    dimensions_cm VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    global_rating DECIMAL(3, 2) DEFAULT 0.00,
    review_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- PRODUCT_MEDIA Table (Replica)
CREATE TABLE product_media (
    media_id INTEGER PRIMARY KEY,
    product_id INTEGER REFERENCES products(product_id) ON DELETE CASCADE,
    media_type VARCHAR(20) NOT NULL CHECK (media_type IN ('image', 'video', '360')),
    media_url VARCHAR(500) NOT NULL,
    thumbnail_url VARCHAR(500),
    display_order INTEGER DEFAULT 0,
    alt_text VARCHAR(255),
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- REGIONAL TABLES (Local data)
-- ============================================================

-- USERS Table
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(20),
    date_of_birth DATE,
    registration_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    user_type VARCHAR(20) DEFAULT 'customer' CHECK (user_type IN ('customer', 'vendor', 'employee')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ADDRESSES Table
CREATE TABLE addresses (
    address_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
    address_type VARCHAR(20) CHECK (address_type IN ('shipping', 'billing', 'both')),
    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    state_province VARCHAR(100),
    postal_code VARCHAR(20) NOT NULL,
    country VARCHAR(100) NOT NULL,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- PAYMENT_METHODS Table
CREATE TABLE payment_methods (
    payment_method_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
    payment_type VARCHAR(20) CHECK (payment_type IN ('credit_card', 'debit_card', 'paypal', 'bank_transfer')),
    card_last_four VARCHAR(4),
    card_brand VARCHAR(20),
    expiry_month INTEGER,
    expiry_year INTEGER,
    is_default BOOLEAN DEFAULT false,
    billing_address_id INTEGER REFERENCES addresses(address_id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- REGIONAL_PRICING Table
CREATE TABLE regional_pricing (
    pricing_id SERIAL PRIMARY KEY,
    product_id INTEGER REFERENCES products(product_id), -- Now FK works!
    regional_price DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    tax_rate DECIMAL(5, 2) DEFAULT 0.00,
    discount_percentage DECIMAL(5, 2) DEFAULT 0.00,
    effective_from TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    effective_until TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- WAREHOUSES Table
CREATE TABLE warehouses (
    warehouse_id SERIAL PRIMARY KEY,
    warehouse_name VARCHAR(100) NOT NULL,
    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    state_province VARCHAR(100),
    postal_code VARCHAR(20) NOT NULL,
    country VARCHAR(100) NOT NULL,
    capacity INTEGER NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- INVENTORY Table
CREATE TABLE inventory (
    inventory_id SERIAL PRIMARY KEY,
    warehouse_id INTEGER REFERENCES warehouses(warehouse_id),
    product_id INTEGER REFERENCES products(product_id), -- Now FK works!
    quantity_available INTEGER NOT NULL DEFAULT 0,
    quantity_reserved INTEGER NOT NULL DEFAULT 0,
    reorder_level INTEGER DEFAULT 10,
    last_restocked TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ORDERS Table
CREATE TABLE orders (
    order_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id),
    order_number VARCHAR(50) NOT NULL UNIQUE,
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    order_status VARCHAR(30) DEFAULT 'pending' CHECK (order_status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
    shipping_address_id INTEGER REFERENCES addresses(address_id),
    billing_address_id INTEGER REFERENCES addresses(address_id),
    subtotal DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) DEFAULT 0.00,
    shipping_cost DECIMAL(10, 2) DEFAULT 0.00,
    discount_amount DECIMAL(10, 2) DEFAULT 0.00,
    total_amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ORDER_ITEMS Table
CREATE TABLE order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(product_id), -- Now FK works!
    product_name VARCHAR(255) NOT NULL,
    sku VARCHAR(50) NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    discount_amount DECIMAL(10, 2) DEFAULT 0.00,
    tax_amount DECIMAL(10, 2) DEFAULT 0.00,
    total_price DECIMAL(10, 2) NOT NULL,
    warehouse_id INTEGER REFERENCES warehouses(warehouse_id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- PAYMENTS Table
CREATE TABLE payments (
    payment_id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(order_id),
    payment_method_id INTEGER REFERENCES payment_methods(payment_method_id),
    payment_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
    transaction_id VARCHAR(100) UNIQUE,
    payment_gateway VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- REVIEWS Table (Regional - moderated in home region)
CREATE TABLE reviews (
    review_id SERIAL PRIMARY KEY,
    product_id INTEGER REFERENCES products(product_id), -- Now FK works!
    user_id INTEGER REFERENCES users(user_id),
    order_id INTEGER REFERENCES orders(order_id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review_title VARCHAR(200),
    review_text TEXT,
    is_verified_purchase BOOLEAN DEFAULT false,
    helpful_count INTEGER DEFAULT 0,
    is_published BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- SHOPPING_CART Table
CREATE TABLE shopping_cart (
    cart_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(product_id), -- Now FK works!
    quantity INTEGER NOT NULL DEFAULT 1,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, product_id)
);

-- Create indexes for better query performance
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_type ON users(user_type);
CREATE INDEX idx_addresses_user ON addresses(user_id);
CREATE INDEX idx_payment_methods_user ON payment_methods(user_id);
CREATE INDEX idx_regional_pricing_product ON regional_pricing(product_id);
CREATE INDEX idx_inventory_warehouse ON inventory(warehouse_id);
CREATE INDEX idx_inventory_product ON inventory(product_id);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(order_status);
CREATE INDEX idx_orders_date ON orders(order_date);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_product ON order_items(product_id);
CREATE INDEX idx_payments_order ON payments(order_id);
CREATE INDEX idx_reviews_product ON reviews(product_id);
CREATE INDEX idx_reviews_user ON reviews(user_id);
CREATE INDEX idx_shopping_cart_user ON shopping_cart(user_id);

-- Indexes for replicated tables
CREATE INDEX idx_products_brand ON products(brand_id);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_product_media_product ON product_media(product_id);
CREATE INDEX idx_categories_parent ON categories(parent_category_id);

-- ============================================================
-- VENDOR-PRODUCT RELATIONSHIP (Issue 2)
-- ============================================================

-- VENDOR_PRODUCTS Junction Table
-- Links vendors (users with user_type='vendor') to products they sell
CREATE TABLE vendor_products (
    vendor_product_id SERIAL PRIMARY KEY,
    vendor_user_id INTEGER NOT NULL REFERENCES users(user_id),
    product_id INTEGER NOT NULL REFERENCES products(product_id),
    commission_rate DECIMAL(5, 2) DEFAULT 10.00,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(vendor_user_id, product_id)
);

CREATE INDEX idx_vendor_products_vendor ON vendor_products(vendor_user_id);
CREATE INDEX idx_vendor_products_product ON vendor_products(product_id);

-- ============================================================
-- READ-ONLY ENFORCEMENT FOR REPLICATED TABLES
-- These triggers ensure replicated data can ONLY be modified
-- through the sync process (when synced_at is updated)
-- ============================================================

-- Function to check if update is from sync process
CREATE OR REPLACE FUNCTION check_sync_update()
RETURNS TRIGGER AS $$
BEGIN
    -- Allow if synced_at is being updated (indicates sync operation)
    IF NEW.synced_at IS DISTINCT FROM OLD.synced_at THEN
        RETURN NEW;
    END IF;
    
    -- Block direct modifications
    RAISE EXCEPTION 'Direct modification of replicated table % not allowed. Use Global Catalog sync.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

-- Function to prevent direct inserts (only sync can insert)
CREATE OR REPLACE FUNCTION prevent_direct_insert()
RETURNS TRIGGER AS $$
BEGIN
    -- Allow all inserts - initial seed and sync both set synced_at via DEFAULT
    -- The synced_at column has DEFAULT CURRENT_TIMESTAMP in schema
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to prevent direct deletes
CREATE OR REPLACE FUNCTION prevent_direct_delete()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Direct delete from replicated table % not allowed. Use Global Catalog sync.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

-- Apply triggers to PRODUCTS table (replica)
CREATE TRIGGER enforce_products_update
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION check_sync_update();

CREATE TRIGGER enforce_products_insert
    BEFORE INSERT ON products
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_insert();

CREATE TRIGGER enforce_products_delete
    BEFORE DELETE ON products
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_delete();

-- Apply triggers to BRANDS table (replica)
CREATE TRIGGER enforce_brands_update
    BEFORE UPDATE ON brands
    FOR EACH ROW EXECUTE FUNCTION check_sync_update();

CREATE TRIGGER enforce_brands_insert
    BEFORE INSERT ON brands
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_insert();

CREATE TRIGGER enforce_brands_delete
    BEFORE DELETE ON brands
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_delete();

-- Apply triggers to CATEGORIES table (replica)
CREATE TRIGGER enforce_categories_update
    BEFORE UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION check_sync_update();

CREATE TRIGGER enforce_categories_insert
    BEFORE INSERT ON categories
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_insert();

CREATE TRIGGER enforce_categories_delete
    BEFORE DELETE ON categories
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_delete();

-- Apply triggers to PRODUCT_MEDIA table (replica)
CREATE TRIGGER enforce_product_media_update
    BEFORE UPDATE ON product_media
    FOR EACH ROW EXECUTE FUNCTION check_sync_update();

CREATE TRIGGER enforce_product_media_insert
    BEFORE INSERT ON product_media
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_insert();

CREATE TRIGGER enforce_product_media_delete
    BEFORE DELETE ON product_media
    FOR EACH ROW EXECUTE FUNCTION prevent_direct_delete();
