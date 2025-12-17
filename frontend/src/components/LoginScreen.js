import React, { useState, useEffect } from "react";
import { getUsers } from "../services/api";
import "./LoginScreen.css";

function LoginScreen({ onLogin }) {
  const [selectedRegion, setSelectedRegion] = useState("na");
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadUsers(selectedRegion);
  }, [selectedRegion]);

  const loadUsers = async (region) => {
    try {
      setLoading(true);
      setError("");
      setSelectedUserId("");
      const response = await getUsers(region);
      if (response.data.success) {
        // Filter only customers for now (Issue 1 focuses on customer view)
        const customerUsers = response.data.users.filter(
          (user) => user.user_type === "customer"
        );
        setUsers(customerUsers);
      }
    } catch (err) {
      setError("Failed to load users. Please try again.");
      console.error("Error loading users:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleRegionChange = (e) => {
    setSelectedRegion(e.target.value);
  };

  const handleUserChange = (e) => {
    setSelectedUserId(e.target.value);
  };

  const handleLogin = () => {
    if (!selectedUserId) {
      setError("Please select a user to login");
      return;
    }

    const selectedUser = users.find(
      (u) => u.user_id === parseInt(selectedUserId)
    );
    if (selectedUser) {
      onLogin(selectedUser, selectedRegion);
    }
  };

  const getRegionFlag = (region) => {
    const flags = { na: "🇺🇸", eu: "🇪🇺", apac: "🌏" };
    return flags[region] || "";
  };

  const getRegionName = (region) => {
    const names = { na: "North America", eu: "Europe", apac: "Asia-Pacific" };
    return names[region] || region.toUpperCase();
  };

  return (
    <div className="login-screen">
      <div className="login-container">
        <div className="login-header">
          <h1>🛍️ Zelda Shopping Spree</h1>
          <p>Distributed E-commerce Platform</p>
        </div>

        <div className="login-form">
          <h2>Welcome! Please Login</h2>

          <div className="form-group">
            <label>Select Region</label>
            <select value={selectedRegion} onChange={handleRegionChange}>
              <option value="na">🇺🇸 North America</option>
              <option value="eu">🇪🇺 Europe</option>
              <option value="apac">🌏 Asia-Pacific</option>
            </select>
          </div>

          <div className="form-group">
            <label>Select User</label>
            <select
              value={selectedUserId}
              onChange={handleUserChange}
              disabled={loading || users.length === 0}
            >
              <option value="">
                {loading ? "Loading users..." : "-- Select a user --"}
              </option>
              {users.map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  {user.first_name} {user.last_name} ({user.email})
                </option>
              ))}
            </select>
          </div>

          {error && <div className="error-message">{error}</div>}

          <button
            className="login-button"
            onClick={handleLogin}
            disabled={!selectedUserId || loading}
          >
            Login as Customer
          </button>

          <div className="login-info">
            <p>
              <strong>Region:</strong> {getRegionFlag(selectedRegion)}{" "}
              {getRegionName(selectedRegion)}
            </p>
            <p className="info-text">
              Select a region to connect to its regional database, then choose a
              demo user to explore the shopping experience.
            </p>
          </div>
        </div>

        <div className="login-footer">
          <p>4 Databases: Global Catalog + 3 Regional DBs (NA, EU, APAC)</p>
          <p>PostgreSQL 15 | Node.js + Express | React</p>
        </div>
      </div>
    </div>
  );
}

export default LoginScreen;
