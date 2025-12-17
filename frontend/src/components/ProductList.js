import React, { useState, useEffect } from "react";
import { getProducts, getBrands, getCategories } from "../services/api";
import "./ProductList.css";

function ProductList({ onAddToCart, currentRegion }) {
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: "",
    brand: "",
    category: "",
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [productsRes, brandsRes, categoriesRes] = await Promise.all([
        getProducts({ limit: 50 }),
        getBrands(),
        getCategories(),
      ]);

      setProducts(productsRes.data.products);
      setBrands(brandsRes.data.brands);
      setCategories(categoriesRes.data.categories);
    } catch (error) {
      console.error("Error loading data:", error);
      alert("Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    try {
      setLoading(true);
      const response = await getProducts({
        search: filters.search,
        brand: filters.brand,
        category: filters.category,
        limit: 50,
      });
      setProducts(response.data.products);
    } catch (error) {
      console.error("Error searching:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  if (loading) {
    return <div className="loading">Loading products...</div>;
  }

  return (
    <div className="product-list-container">
      <div className="filters">
        <input
          type="text"
          placeholder="Search products..."
          value={filters.search}
          onChange={(e) => handleFilterChange("search", e.target.value)}
          onKeyPress={(e) => e.key === "Enter" && handleSearch()}
        />

        <select
          value={filters.brand}
          onChange={(e) => handleFilterChange("brand", e.target.value)}
        >
          <option value="">All Brands</option>
          {brands.map((brand) => (
            <option key={brand.brand_id} value={brand.brand_name}>
              {brand.brand_name}
            </option>
          ))}
        </select>

        <select
          value={filters.category}
          onChange={(e) => handleFilterChange("category", e.target.value)}
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.category_id} value={cat.category_name}>
              {cat.category_name}
            </option>
          ))}
        </select>

        <button onClick={handleSearch} className="search-btn">
          Search
        </button>
        <button onClick={loadData} className="reset-btn">
          Reset
        </button>
      </div>

      <div className="products-grid">
        {products.map((product) => (
          <div key={product.product_id} className="product-card">
            <div className="product-image">
              <img
                src={product.primary_image || `https://placehold.co/400x400/e2e8f0/64748b?text=${encodeURIComponent(product.product_name?.substring(0, 15) || 'Product')}`}
                alt={product.product_name}
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = `https://placehold.co/400x400/e2e8f0/64748b?text=${encodeURIComponent(product.product_name?.substring(0, 15) || 'Product')}`;
                }}
              />
            </div>
            <div className="product-info">
              <div className="product-brand">{product.brand_name}</div>
              <h3 className="product-name">{product.product_name}</h3>
              <div className="product-rating">
                ⭐ {product.global_rating} ({product.review_count} reviews)
              </div>
              <div className="product-price">${product.base_price}</div>
              <div className="product-sku">SKU: {product.sku}</div>
              <button
                className="add-to-cart-btn"
                onClick={() => onAddToCart(product.product_id)}
              >
                Add to Cart
              </button>
            </div>
          </div>
        ))}
      </div>

      {products.length === 0 && (
        <div className="no-products">No products found</div>
      )}
    </div>
  );
}

export default ProductList;
