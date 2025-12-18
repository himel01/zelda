import React, { useState, useEffect, useCallback } from "react";
import { getProducts, getBrands, getCategories } from "../services/api";
import { useLoadingState, useFilters } from "../hooks/useShared";
import { LoadingSpinner, EmptyState } from "./Shared";
import "./ProductList.css";

function ProductList({ onAddToCart, currentRegion }) {
  const [products, setProducts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const { loading, withLoading } = useLoadingState(true);
  const { filters, updateFilter, resetFilters } = useFilters({
    search: "",
    brand: "",
    category: "",
  });

  const loadData = useCallback(async () => {
    await withLoading(async () => {
      try {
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
      }
    });
  }, [withLoading]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSearch = async () => {
    await withLoading(async () => {
      try {
        const response = await getProducts({
          search: filters.search,
          brand: filters.brand,
          category: filters.category,
          limit: 50,
        });
        setProducts(response.data.products);
      } catch (error) {
        console.error("Error searching:", error);
      }
    });
  };

  const handleReset = () => {
    resetFilters();
    loadData();
  };

  if (loading) {
    return <LoadingSpinner message="Loading products..." />;
  }

  return (
    <div className="product-list-container">
      <div className="filters">
        <input
          type="text"
          placeholder="Search products..."
          value={filters.search}
          onChange={(e) => updateFilter("search", e.target.value)}
          onKeyPress={(e) => e.key === "Enter" && handleSearch()}
        />

        <select
          value={filters.brand}
          onChange={(e) => updateFilter("brand", e.target.value)}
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
          onChange={(e) => updateFilter("category", e.target.value)}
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
        <button onClick={handleReset} className="reset-btn">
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
        <EmptyState 
          icon="🛍️" 
          title="No Products Found" 
          message="Try adjusting your search or filters"
          action={handleReset}
          actionText="Reset Filters"
        />
      )}
    </div>
  );
}

export default ProductList;
