import React, { useState, useEffect } from "react";
import { getOrders, getOrderDetail, createOrder } from "../services/api";
import "./OrderManagement.css";

function OrderManagement({ userId, region, cartItems }) {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);

  useEffect(() => {
    if (userId) {
      loadOrders();
    }
  }, [userId, region]);

  const loadOrders = async () => {
    try {
      setLoading(true);
      const response = await getOrders(userId, region);
      setOrders(response.data.orders || []);
    } catch (error) {
      console.error("Error loading orders:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewOrder = async (orderId) => {
    try {
      const response = await getOrderDetail(orderId, region);
      setSelectedOrder(response.data.order);
    } catch (error) {
      console.error("Error loading order details:", error);
      alert("Failed to load order details");
    }
  };

  const handlePlaceOrder = async () => {
    if (!userId) {
      alert("Please log in to place an order");
      return;
    }

    if (cartItems.length === 0) {
      alert("Your cart is empty");
      return;
    }

    try {
      setLoading(true);
      // Use first address from the user (simplified for prototype)
      const response = await createOrder(userId, 1, 1, region);

      if (response.data.success) {
        alert(
          "Order placed successfully! Order #" +
            response.data.order.order_number
        );
        setShowCheckout(false);
        loadOrders();
      }
    } catch (error) {
      console.error("Error placing order:", error);
      alert(
        "Failed to place order: " +
          (error.response?.data?.error || error.message)
      );
    } finally {
      setLoading(false);
    }
  };

  if (!userId) {
    return (
      <div className="orders-container">
        <h2>Order Management</h2>
        <div className="empty-state">Please log in to view your orders</div>
      </div>
    );
  }

  if (showCheckout) {
    return (
      <div className="orders-container">
        <h2>Checkout</h2>
        <div className="checkout-form">
          <div className="checkout-info">
            <h3>Order Summary</h3>
            <p>Items in cart: {cartItems.length}</p>
            <p>Shipping to your default address</p>
            <p>Payment method: Default payment method</p>
            <p className="note">
              Note: This is a simplified checkout for the prototype. In
              production, you would select shipping address and payment method.
            </p>
          </div>

          <div className="checkout-actions">
            <button
              className="place-order-btn"
              onClick={handlePlaceOrder}
              disabled={loading}
            >
              {loading ? "Processing..." : "Place Order"}
            </button>
            <button
              className="cancel-btn"
              onClick={() => setShowCheckout(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (selectedOrder) {
    return (
      <div className="orders-container">
        <button className="back-btn" onClick={() => setSelectedOrder(null)}>
          ← Back to Orders
        </button>

        <div className="order-detail">
          <h2>Order Details</h2>

          <div className="order-info-grid">
            <div className="info-item">
              <label>Order Number:</label>
              <span>{selectedOrder.order_number}</span>
            </div>
            <div className="info-item">
              <label>Status:</label>
              <span className={`status ${selectedOrder.order_status}`}>
                {selectedOrder.order_status.toUpperCase()}
              </span>
            </div>
            <div className="info-item">
              <label>Order Date:</label>
              <span>{new Date(selectedOrder.order_date).toLocaleString()}</span>
            </div>
            <div className="info-item">
              <label>Payment Status:</label>
              <span className={`status ${selectedOrder.payment_status}`}>
                {selectedOrder.payment_status.toUpperCase()}
              </span>
            </div>
          </div>

          <h3>Shipping Address</h3>
          <div className="address-box">
            <p>{selectedOrder.ship_address1}</p>
            {selectedOrder.ship_address2 && (
              <p>{selectedOrder.ship_address2}</p>
            )}
            <p>
              {selectedOrder.ship_city}, {selectedOrder.ship_state}{" "}
              {selectedOrder.ship_postal}
            </p>
            <p>{selectedOrder.ship_country}</p>
          </div>

          <h3>Order Items</h3>
          <div className="order-items">
            {selectedOrder.items.map((item) => (
              <div key={item.order_item_id} className="order-item">
                <div className="item-info">
                  <div className="item-name">{item.product_name}</div>
                  <div className="item-sku">SKU: {item.sku}</div>
                </div>
                <div className="item-qty">Qty: {item.quantity}</div>
                <div className="item-price">
                  {item.unit_price} {selectedOrder.currency}
                </div>
                <div className="item-total">
                  {item.total_price} {selectedOrder.currency}
                </div>
              </div>
            ))}
          </div>

          <div className="order-totals">
            <div className="total-row">
              <span>Subtotal:</span>
              <span>
                {selectedOrder.subtotal} {selectedOrder.currency}
              </span>
            </div>
            <div className="total-row">
              <span>Tax:</span>
              <span>
                {selectedOrder.tax_amount} {selectedOrder.currency}
              </span>
            </div>
            <div className="total-row">
              <span>Shipping:</span>
              <span>
                {selectedOrder.shipping_cost} {selectedOrder.currency}
              </span>
            </div>
            <div className="total-row final">
              <span>Total:</span>
              <span>
                {selectedOrder.total_amount} {selectedOrder.currency}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="orders-container">
      <div className="orders-header">
        <h2>Order History</h2>
        {cartItems.length > 0 && (
          <button
            className="checkout-btn"
            onClick={() => setShowCheckout(true)}
          >
            Proceed to Checkout
          </button>
        )}
      </div>

      {loading && <div className="loading">Loading orders...</div>}

      {!loading && orders.length === 0 && (
        <div className="empty-state">No orders yet</div>
      )}

      {!loading && orders.length > 0 && (
        <div className="orders-list">
          {orders.map((order) => (
            <div key={order.order_id} className="order-card">
              <div className="order-header">
                <h3>{order.order_number}</h3>
                <span className={`status ${order.order_status}`}>
                  {order.order_status.toUpperCase()}
                </span>
              </div>

              <div className="order-meta">
                <div>
                  Date: {new Date(order.order_date).toLocaleDateString()}
                </div>
                <div>Items: {order.item_count}</div>
                <div className="order-total">
                  Total: {order.total_amount} {order.currency}
                </div>
              </div>

              <button
                className="view-details-btn"
                onClick={() => handleViewOrder(order.order_id)}
              >
                View Details
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default OrderManagement;
