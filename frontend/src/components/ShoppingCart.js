import React, { useState, useEffect, useCallback } from "react";
import { getCart, removeFromCart } from "../services/api";
import { useLoadingState } from "../hooks/useShared";
import { LoadingSpinner, EmptyState, LoginRequired } from "./Shared";
import "./ShoppingCart.css";

function ShoppingCart({ userId, region, onCheckout, refreshTrigger, onCartUpdate }) {
  const [cartItems, setCartItems] = useState([]);
  const { loading, withLoading } = useLoadingState(false);

  const loadCart = useCallback(async () => {
    if (!userId) return;
    await withLoading(async () => {
      try {
        const response = await getCart(userId, region);
        setCartItems(response.data.cart_items || []);
      } catch (error) {
        console.error("Error loading cart:", error);
      }
    });
  }, [userId, region, withLoading]);

  useEffect(() => {
    loadCart();
  }, [loadCart, refreshTrigger]);

  const handleRemove = async (cartId) => {
    try {
      await removeFromCart(cartId, region);
      await loadCart();
      // Notify parent to update cart count in nav
      if (onCartUpdate) {
        onCartUpdate();
      }
    } catch (error) {
      console.error("Error removing item:", error);
    }
  };

  const calculateTotal = () => {
    return cartItems.reduce((sum, item) => {
      const price = parseFloat(item.pricing?.regional_price || 0);
      return sum + price * item.quantity;
    }, 0);
  };

  if (!userId) {
    return (
      <div className="cart-container">
        <h2>Shopping Cart</h2>
        <LoginRequired title="Please log in to view your cart" />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="cart-container">
        <h2>Shopping Cart</h2>
        <LoadingSpinner message="Loading cart..." />
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="cart-container">
        <h2>Shopping Cart</h2>
        <EmptyState 
          icon="🛒" 
          title="Your Cart is Empty" 
          message="Add some products to get started!"
        />
      </div>
    );
  }

  const currency = cartItems[0]?.pricing?.currency || "USD";

  return (
    <div className="cart-container">
      <h2>Shopping Cart ({cartItems.length} items)</h2>

      <div className="cart-items">
        {cartItems.map((item) => (
          <div key={item.cart_id} className="cart-item">
            <div className="item-details">
              <div className="item-name">
                {item.product?.product_name || "Unknown Product"}
              </div>
              <div className="item-meta">
                <span className="item-brand">{item.product?.brand_name}</span>
                <span className="item-sku">SKU: {item.product?.sku}</span>
              </div>
            </div>

            <div className="item-quantity">Qty: {item.quantity}</div>

            <div className="item-price">
              {item.pricing?.regional_price} {currency}
            </div>

            <div className="item-total">
              {(
                parseFloat(item.pricing?.regional_price || 0) * item.quantity
              ).toFixed(2)}{" "}
              {currency}
            </div>

            <button
              className="remove-btn"
              onClick={() => handleRemove(item.cart_id)}
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      <div className="cart-summary">
        <div className="summary-row">
          <span>Subtotal:</span>
          <span className="summary-value">
            {calculateTotal().toFixed(2)} {currency}
          </span>
        </div>
        <div className="summary-row">
          <span>Tax (estimated):</span>
          <span className="summary-value">
            {(calculateTotal() * 0.08).toFixed(2)} {currency}
          </span>
        </div>
        <div className="summary-row">
          <span>Shipping:</span>
          <span className="summary-value">
            {calculateTotal() > 500 ? "FREE" : `15.00 ${currency}`}
          </span>
        </div>
        <div className="summary-row total">
          <span>Total:</span>
          <span className="summary-value">
            {(
              calculateTotal() * 1.08 +
              (calculateTotal() > 500 ? 0 : 15)
            ).toFixed(2)}{" "}
            {currency}
          </span>
        </div>

        <button className="checkout-btn" onClick={onCheckout}>
          Proceed to Checkout
        </button>
      </div>
    </div>
  );
}

export default ShoppingCart;
