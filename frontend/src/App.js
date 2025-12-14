import React, { useState, useEffect } from "react";
import ProductList from "./components/ProductList";
import ShoppingCart from "./components/ShoppingCart";
import OrderManagement from "./components/OrderManagement";
import { login, addToCart, getCart } from "./services/api";
import "./App.css";

function App() {
  const [currentView, setCurrentView] = useState("products");
  const [currentRegion, setCurrentRegion] = useState("na");
  const [user, setUser] = useState(null);
  const [cartRefresh, setCartRefresh] = useState(0);
  const [cartItems, setCartItems] = useState([]);

  // Test users for each region
  const testUsers = {
    na: "john.smith@email.com",
    eu: "hans.mueller@email.de",
    apac: "yuki.tanaka@email.jp",
  };

  useEffect(() => {
    // Auto-login with test user for the selected region
    handleAutoLogin();
  }, [currentRegion]);

  useEffect(() => {
    if (user) {
      loadCartItems();
    }
  }, [user, currentRegion, cartRefresh]);

  const handleAutoLogin = async () => {
    try {
      const response = await login(testUsers[currentRegion], currentRegion);
      if (response.data.success) {
        setUser(response.data.user);
      }
    } catch (error) {
      console.error("Auto-login failed:", error);
    }
  };

  const loadCartItems = async () => {
    try {
      const response = await getCart(user.user_id, currentRegion);
      setCartItems(response.data.cart_items || []);
    } catch (error) {
      console.error("Error loading cart items:", error);
    }
  };

  const handleRegionChange = (region) => {
    setCurrentRegion(region);
    setUser(null);
    setCartItems([]);
  };

  const handleAddToCart = async (productId) => {
    if (!user) {
      alert("Please wait for login...");
      return;
    }

    try {
      await addToCart(user.user_id, productId, 1, currentRegion);
      setCartRefresh((prev) => prev + 1);
      alert("Product added to cart!");
    } catch (error) {
      console.error("Error adding to cart:", error);
      alert("Failed to add product to cart");
    }
  };

  const handleCheckout = () => {
    setCurrentView("orders");
  };

  const getRegionName = (code) => {
    const names = {
      na: "North America",
      eu: "Europe",
      apac: "Asia-Pacific",
    };
    return names[code] || code.toUpperCase();
  };

  return (
    <div className="App">
      <header className="app-header">
        <div className="header-content">
          <h1>🛍️ Zelda Shopping Spree</h1>
          <p className="subtitle">Distributed E-commerce Platform</p>
        </div>

        <div className="region-selector">
          <label>Region:</label>
          <select
            value={currentRegion}
            onChange={(e) => handleRegionChange(e.target.value)}
          >
            <option value="na">🇺🇸 North America</option>
            <option value="eu">🇪🇺 Europe</option>
            <option value="apac">🌏 Asia-Pacific</option>
          </select>
        </div>

        {user && (
          <div className="user-info">
            <span className="user-greeting">
              Hello, {user.first_name} {user.last_name}
            </span>
            <span className="user-region">{getRegionName(currentRegion)}</span>
          </div>
        )}
      </header>

      <nav className="app-nav">
        <button
          className={currentView === "products" ? "active" : ""}
          onClick={() => setCurrentView("products")}
        >
          Products
        </button>
        <button
          className={currentView === "cart" ? "active" : ""}
          onClick={() => setCurrentView("cart")}
        >
          Cart {cartItems.length > 0 && `(${cartItems.length})`}
        </button>
        <button
          className={currentView === "orders" ? "active" : ""}
          onClick={() => setCurrentView("orders")}
        >
          Orders
        </button>
      </nav>

      <main className="app-main">
        {currentView === "products" && (
          <ProductList
            onAddToCart={handleAddToCart}
            currentRegion={currentRegion}
          />
        )}

        {currentView === "cart" && (
          <ShoppingCart
            userId={user?.user_id}
            region={currentRegion}
            onCheckout={handleCheckout}
            refreshTrigger={cartRefresh}
          />
        )}

        {currentView === "orders" && (
          <OrderManagement
            userId={user?.user_id}
            region={currentRegion}
            cartItems={cartItems}
          />
        )}
      </main>

      <footer className="app-footer">
        <p>Zelda Shopping Spree - Distributed Database Prototype</p>
        <p className="tech-info">
          4 Databases: Global Catalog + 3 Regional DBs (NA, EU, APAC) |
          PostgreSQL 15 | Node.js + Express | React
        </p>
      </footer>
    </div>
  );
}

export default App;
