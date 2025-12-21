import axios from "axios";

const API_BASE_URL = process.env.REACT_APP_API_URL || "http://localhost:3000";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Global Catalog APIs
export const getProducts = (params = {}) => {
  return api.get("/api/products", { params });
};

export const getProductById = (id, region = "na") => {
  return api.get(`/api/products/${id}`, { params: { region } });
};

export const getBrands = () => {
  return api.get("/api/brands");
};

export const getCategories = () => {
  return api.get("/api/categories");
};

// Regional User APIs
export const getUsers = (region = "na") => {
  return api.get("/api/auth/users", { params: { region } });
};

export const login = (email, region = "na") => {
  return api.post("/api/auth/login", { email, region });
};

export const loginById = (userId, region = "na") => {
  return api.post("/api/auth/login", { user_id: userId, region });
};

// Cart APIs
export const getCart = (userId, region = "na") => {
  return api.get(`/api/cart/${userId}`, { params: { region } });
};

export const addToCart = (userId, productId, quantity = 1, region = "na") => {
  return api.post("/api/cart", {
    user_id: userId,
    product_id: productId,
    quantity,
    region,
  });
};

export const removeFromCart = (cartId, region = "na") => {
  return api.delete(`/api/cart/${cartId}`, { params: { region } });
};

// Order APIs
export const getOrders = (userId, region = "na") => {
  return api.get(`/api/orders/${userId}`, { params: { region } });
};

export const getOrderDetail = (orderId, region = "na") => {
  return api.get(`/api/orders/detail/${orderId}`, { params: { region } });
};

export const createOrder = (
  userId,
  shippingAddressId,
  billingAddressId,
  region = "na"
) => {
  return api.post("/api/orders", {
    user_id: userId,
    shipping_address_id: shippingAddressId,
    billing_address_id: billingAddressId,
    region,
  });
};

// Reviews APIs
export const getReviews = (productId, region = "na") => {
  return api.get(`/api/reviews/${productId}`, { params: { region } });
};

// Stats API
export const getStats = () => {
  return api.get("/api/stats");
};

export default api;
