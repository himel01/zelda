import React, { useState, useEffect, useCallback } from "react";
import ProductList from "./components/ProductList";
import ShoppingCart from "./components/ShoppingCart";
import OrderManagement from "./components/OrderManagement";
import LoginScreen from "./components/LoginScreen";
import VendorDashboard from "./components/VendorDashboard";
import ReplicationDemo from "./components/ReplicationDemo";
import { addToCart, getCart } from "./services/api";
import "./App.css";

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentView, setCurrentView] = useState("products");
  const [currentRegion, setCurrentRegion] = useState("na");
  const [user, setUser] = useState(null);
  const [cartRefresh, setCartRefresh] = useState(0);
  const [cartItems, setCartItems] = useState([]);
  const [checkoutPending, setCheckoutPending] = useState(false);

  const loadCartItems = useCallback(async () => {
    if (!user) return;
    try {
      const response = await getCart(user.user_id, currentRegion);
      setCartItems(response.data.cart_items || []);
    } catch (error) {
      console.error("Error loading cart items:", error);
    }
  }, [user, currentRegion]);

  useEffect(() => {
    if (user && isLoggedIn) {
      loadCartItems();
    }
  }, [user, isLoggedIn, cartRefresh, loadCartItems]);

  const handleLogin = (selectedUser, region) => {
    setUser(selectedUser);
    setCurrentRegion(region);
    setIsLoggedIn(true);
    setCartItems([]);
    
    // Redirect based on user type
    if (selectedUser.user_type === 'vendor') {
      setCurrentView("vendor");
    } else if (selectedUser.user_type === 'employee') {
      setCurrentView("replication");
    } else {
      setCurrentView("products");
    }
  };

  const handleLogout = () => {
    setUser(null);
    setIsLoggedIn(false);
    setCartItems([]);
    setCurrentView("products");
  };

  const handleAddToCart = async (productId) => {
    if (!user) {
      alert("Please login first");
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
    // Trigger checkout flow in OrderManagement
    setCheckoutPending(true);
  };

  const getRegionName = (code) => {
    const names = {
      na: "North America",
      eu: "Europe",
      apac: "Asia-Pacific",
    };
    return names[code] || code.toUpperCase();
  };

  const getRegionFlag = (code) => {
    const flags = { na: "🇺🇸", eu: "🇪🇺", apac: "🌏" };
    return flags[code] || "";
  };

  // Show login screen if not logged in
  if (!isLoggedIn) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <div className="App">
      <header className="app-header">
        <div className="header-content">
          <h1>🛍️ Zelda Shopping Spree</h1>
          <p className="subtitle">Distributed E-commerce Platform</p>
        </div>

        <div className="user-info">
          <span className="user-greeting">
            Hello, {user.first_name} {user.last_name}
          </span>
          <span className="user-type">({user.user_type})</span>
          <span className="user-region">
            {getRegionFlag(currentRegion)} {getRegionName(currentRegion)}
          </span>
          <button className="logout-button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <nav className="app-nav">
        {/* Products tab visible to all users */}
        <button
          className={currentView === "products" ? "active" : ""}
          onClick={() => setCurrentView("products")}
        >
          🛍️ Products
        </button>
        
        {/* Cart and Orders only for customers */}
        {user.user_type === 'customer' && (
          <>
            <button
              className={currentView === "cart" ? "active" : ""}
              onClick={() => setCurrentView("cart")}
            >
              🛒 Cart {cartItems.length > 0 && `(${cartItems.length})`}
            </button>
            <button
              className={currentView === "orders" ? "active" : ""}
              onClick={() => setCurrentView("orders")}
            >
              📦 Orders
            </button>
          </>
        )}
        
        {/* Vendor Dashboard only for vendors */}
        {user.user_type === 'vendor' && (
          <button
            className={currentView === "vendor" ? "active" : ""}
            onClick={() => setCurrentView("vendor")}
          >
            🏪 Vendor Dashboard
          </button>
        )}
        
        {/* Replication Demo only for employees */}
        {user.user_type === 'employee' && (
          <button
            className={currentView === "replication" ? "active" : ""}
            onClick={() => setCurrentView("replication")}
          >
            🔄 Replication Demo
          </button>
        )}
      </nav>

      <main className="app-main">
        {currentView === "products" && (
          <ProductList
            onAddToCart={handleAddToCart}
            currentRegion={currentRegion}
            userType={user.user_type}
          />
        )}

        {currentView === "cart" && user.user_type === 'customer' && (
          <ShoppingCart
            userId={user?.user_id}
            region={currentRegion}
            onCheckout={handleCheckout}
            refreshTrigger={cartRefresh}
            onCartUpdate={() => setCartRefresh((prev) => prev + 1)}
          />
        )}

        {currentView === "orders" && user.user_type === 'customer' && (
          <OrderManagement
            userId={user?.user_id}
            region={currentRegion}
            cartItems={cartItems}
            startCheckout={checkoutPending}
            onCheckoutComplete={() => {
              setCheckoutPending(false);
              setCartRefresh((prev) => prev + 1);
            }}
          />
        )}

        {currentView === "vendor" && user.user_type === 'vendor' && (
          <VendorDashboard
            user={user}
            region={currentRegion}
            apiUrl={process.env.REACT_APP_API_URL || 'http://localhost:3000'}
          />
        )}

        {currentView === "replication" && user.user_type === 'employee' && (
          <ReplicationDemo
            user={user}
            apiUrl={process.env.REACT_APP_API_URL || 'http://localhost:3000'}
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
