import React, { useState, useEffect, useCallback } from "react";
import { getProducts, getBrands, getCategories } from "../services/api";
import { useLoadingState, useFilters } from "../hooks/useShared";
import { LoadingSpinner, EmptyState } from "./Shared";
import "./ProductList.css";

function ProductList({ onAddToCart, currentRegion, userType }) {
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
          getProducts({ limit: 50, region: currentRegion }),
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
  }, [withLoading, currentRegion]);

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
          region: currentRegion,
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

  const getRegionInfo = () => {
    const regions = {
      na: { name: 'North America', flag: '🇺🇸', currency: 'USD', db: 'regional-na-db' },
      eu: { name: 'Europe', flag: '🇪🇺', currency: 'EUR', db: 'regional-eu-db' },
      apac: { name: 'Asia Pacific', flag: '🌏', currency: 'USD', db: 'regional-apac-db' }
    };
    return regions[currentRegion] || regions.na;
  };

  const regionInfo = getRegionInfo();

  if (loading) {
    return <LoadingSpinner message="Loading products..." />;
  }

  return (
    <div className="product-list-container">
      <div className="region-indicator">
        <div className="region-info">
          <span className="region-flag">{regionInfo.flag}</span>
          <span className="region-name">{regionInfo.name}</span>
          <span className="region-currency">({regionInfo.currency})</span>
        </div>
        <div className="region-db">
          <span className="db-label">Data Source:</span>
          <span className="db-name">{regionInfo.db}</span>
        </div>
      </div>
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
              <div className="product-price">
                {product.regional_pricing ? (
                  <>
                    {product.regional_pricing.currency === 'EUR' ? '€' : '$'}
                    {product.regional_pricing.regional_price}
                    <span className="currency-label"> {product.regional_pricing.currency}</span>
                  </>
                ) : (
                  <>${product.base_price} USD</>
                )}
              </div>
              {product.regional_pricing && (
                <div className="product-tax">
                  Tax: {product.regional_pricing.tax_rate}%
                </div>
              )}
              <div className="product-sku">SKU: {product.sku}</div>
              {userType === 'customer' ? (
                <button
                  className="add-to-cart-btn"
                  onClick={() => onAddToCart(product.product_id)}
                >
                  🛒 Add to Cart
                </button>
              ) : (
                <div className="view-only-badge">
                  👁️ View Only
                </div>
              )}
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
