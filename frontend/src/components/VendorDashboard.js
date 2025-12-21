import React, { useState, useEffect, useCallback } from 'react';
import './VendorDashboard.css';

const VendorDashboard = ({ user, region, apiUrl }) => {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState({ sales: [], totals: {} });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('products');
  const [error, setError] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editValues, setEditValues] = useState({ inventory: '', price: '', discount: '' });
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchVendorData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      // Fetch vendor products
      const productsRes = await fetch(
        `${apiUrl}/api/vendor/${user.user_id}/products?region=${region}`
      );
      const productsData = await productsRes.json();
      if (productsData.success) {
        setProducts(productsData.products);
      }

      // Fetch vendor sales
      const salesRes = await fetch(
        `${apiUrl}/api/vendor/${user.user_id}/sales?region=${region}`
      );
      const salesData = await salesRes.json();
      if (salesData.success) {
        setSales({ sales: salesData.sales, totals: salesData.totals });
      }
    } catch (err) {
      console.error('Error fetching vendor data:', err);
      setError('Failed to load vendor dashboard data');
    } finally {
      setLoading(false);
    }
  }, [user, region, apiUrl]);

  useEffect(() => {
    if (user && user.user_type === 'vendor') {
      fetchVendorData();
    }
  }, [user, fetchVendorData]);

  const startEditing = (product) => {
    setEditingProduct(product.product_id);
    setEditValues({
      inventory: product.inventory || 0,
      price: parseFloat(product.regional_price || 0).toFixed(2),
      discount: parseFloat(product.discount_percentage || 0).toFixed(2)
    });
    setMessage(null);
  };

  const cancelEditing = () => {
    setEditingProduct(null);
    setEditValues({ inventory: '', price: '', discount: '' });
    setMessage(null);
  };

  const updateInventory = async (productId) => {
    const res = await fetch(
      `${apiUrl}/api/vendor/${user.user_id}/inventory/${productId}?region=${region}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: parseInt(editValues.inventory) })
      }
    );
    return await res.json();
  };

  const updatePricing = async (productId) => {
    const res = await fetch(
      `${apiUrl}/api/vendor/${user.user_id}/pricing/${productId}?region=${region}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          price: parseFloat(editValues.price),
          discount_percentage: parseFloat(editValues.discount)
        })
      }
    );
    return await res.json();
  };

  const saveChanges = async (productId) => {
    setUpdating(true);
    try {
      const original = products.find(p => p.product_id === productId);
      let messages = [];
      
      // Update inventory if changed
      if (parseInt(editValues.inventory) !== parseInt(original.inventory || 0)) {
        const invResult = await updateInventory(productId);
        if (invResult.success) {
          messages.push(`Stock updated to ${editValues.inventory}`);
        } else {
          throw new Error(invResult.error);
        }
      }
      
      // Update pricing if changed
      if (parseFloat(editValues.price) !== parseFloat(original.regional_price || 0) ||
          parseFloat(editValues.discount) !== parseFloat(original.discount_percentage || 0)) {
        const priceResult = await updatePricing(productId);
        if (priceResult.success) {
          messages.push(`Price/discount updated`);
        } else {
          throw new Error(priceResult.error);
        }
      }
      
      if (messages.length > 0) {
        setMessage({ type: 'success', text: `✅ ${messages.join(', ')}` });
        await fetchVendorData();
      } else {
        setMessage({ type: 'info', text: 'ℹ️ No changes to save' });
      }
      
      setEditingProduct(null);
    } catch (err) {
      setMessage({ type: 'error', text: `❌ Error: ${err.message}` });
    } finally {
      setUpdating(false);
    }
  };

  if (!user || user.user_type !== 'vendor') {
    return (
      <div className="vendor-dashboard">
        <div className="vendor-error">
          <h2>🚫 Access Denied</h2>
          <p>You must be logged in as a vendor to view this dashboard.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="vendor-dashboard">
        <div className="vendor-loading">
          <div className="spinner"></div>
          <p>Loading vendor dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="vendor-dashboard">
        <div className="vendor-error">
          <h2>❌ Error</h2>
          <p>{error}</p>
          <button onClick={fetchVendorData}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="vendor-dashboard">
      <div className="vendor-header">
        <h1>🏪 Vendor Dashboard</h1>
        <p className="vendor-welcome">
          Welcome, {user.first_name} {user.last_name}!
        </p>
        <span className="vendor-region">Region: {region.toUpperCase()}</span>
      </div>

      {/* Summary Cards */}
      <div className="vendor-summary">
        <div className="summary-card">
          <div className="summary-icon">📦</div>
          <div className="summary-content">
            <h3>{products.length}</h3>
            <p>Products</p>
          </div>
        </div>
        <div className="summary-card">
          <div className="summary-icon">📋</div>
          <div className="summary-content">
            <h3>{sales.totals.total_orders || 0}</h3>
            <p>Total Orders</p>
          </div>
        </div>
        <div className="summary-card">
          <div className="summary-icon">📊</div>
          <div className="summary-content">
            <h3>{sales.totals.total_units || 0}</h3>
            <p>Units Sold</p>
          </div>
        </div>
        <div className="summary-card highlight">
          <div className="summary-icon">💰</div>
          <div className="summary-content">
            <h3>${parseFloat(sales.totals.total_earnings || 0).toFixed(2)}</h3>
            <p>Total Earnings</p>
          </div>
        </div>
      </div>

      {/* Message Banner */}
      {message && (
        <div className={`message-banner ${message.type}`}>
          {message.text}
          <button className="close-btn" onClick={() => setMessage(null)}>×</button>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="vendor-tabs">
        <button 
          className={`tab-btn ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => setActiveTab('products')}
        >
          📦 My Products
        </button>
        <button 
          className={`tab-btn ${activeTab === 'sales' ? 'active' : ''}`}
          onClick={() => setActiveTab('sales')}
        >
          📈 Sales Report
        </button>
      </div>

      {/* Products Tab */}
      {activeTab === 'products' && (
        <div className="vendor-products">
          <div className="section-header">
            <h2>My Products ({products.length})</h2>
            <p className="hint">💡 Click "Edit" to update inventory and pricing (writes to {region.toUpperCase()} regional database)</p>
          </div>
          {products.length === 0 ? (
            <div className="no-data">
              <p>No products assigned yet.</p>
            </div>
          ) : (
            <div className="products-grid">
              {products.map((product) => (
                <div key={product.product_id} className={`product-card ${editingProduct === product.product_id ? 'editing' : ''}`}>
                  <div className="product-image">
                    {product.primary_image ? (
                      <img src={product.primary_image} alt={product.product_name} />
                    ) : (
                      <div className="no-image">📦</div>
                    )}
                  </div>
                  <div className="product-info">
                    <h3>{product.product_name}</h3>
                    <p className="product-sku">SKU: {product.sku}</p>
                    <p className="product-brand">{product.brand_name}</p>
                    <p className="product-category">{product.category_name}</p>
                    
                    {editingProduct === product.product_id ? (
                      /* Edit Mode */
                      <div className="edit-form">
                        <div className="edit-group">
                          <label>📦 Stock Quantity:</label>
                          <input
                            type="number"
                            min="0"
                            value={editValues.inventory}
                            onChange={(e) => setEditValues({...editValues, inventory: e.target.value})}
                          />
                        </div>
                        <div className="edit-group">
                          <label>💲 Price ({product.currency || 'USD'}):</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={editValues.price}
                            onChange={(e) => setEditValues({...editValues, price: e.target.value})}
                          />
                        </div>
                        <div className="edit-group">
                          <label>🏷️ Discount (%):</label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={editValues.discount}
                            onChange={(e) => setEditValues({...editValues, discount: e.target.value})}
                          />
                        </div>
                        <div className="edit-actions">
                          <button 
                            className="save-btn"
                            onClick={() => saveChanges(product.product_id)}
                            disabled={updating}
                          >
                            {updating ? '⏳ Saving...' : '✅ Save'}
                          </button>
                          <button 
                            className="cancel-btn"
                            onClick={cancelEditing}
                            disabled={updating}
                          >
                            ❌ Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* View Mode */
                      <>
                        <div className="product-details">
                          <span className="product-price">
                            {product.currency || 'USD'} {parseFloat(product.regional_price || 0).toFixed(2)}
                          </span>
                          {parseFloat(product.discount_percentage || 0) > 0 && (
                            <span className="product-discount">
                              -{product.discount_percentage}%
                            </span>
                          )}
                        </div>
                        <div className="product-meta">
                          <span className={`inventory ${(product.inventory || 0) < 10 ? 'low-stock' : ''}`}>
                            📦 Stock: {product.inventory || 0}
                            {(product.inventory || 0) < 10 && ' ⚠️'}
                          </span>
                          <span className="commission">
                            💵 {product.commission_rate}% commission
                          </span>
                        </div>
                        <span className={`product-status ${product.is_active ? 'active' : 'inactive'}`}>
                          {product.is_active ? '✅ Active' : '❌ Inactive'}
                        </span>
                        <button 
                          className="edit-btn"
                          onClick={() => startEditing(product)}
                        >
                          ✏️ Edit Inventory & Pricing
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sales Tab */}
      {activeTab === 'sales' && (
        <div className="vendor-sales">
          <h2>Sales Report</h2>
          {sales.sales.length === 0 ? (
            <div className="no-data">
              <p>No sales data available yet.</p>
            </div>
          ) : (
            <>
              <table className="sales-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Orders</th>
                    <th>Units Sold</th>
                    <th>Revenue</th>
                    <th>Commission %</th>
                    <th>Your Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.sales.map((item) => (
                    <tr key={item.product_id}>
                      <td>{item.product_name}</td>
                      <td>{item.total_orders || 0}</td>
                      <td>{item.total_units_sold || 0}</td>
                      <td>${(parseFloat(item.total_revenue) || 0).toFixed(2)}</td>
                      <td>{item.commission_rate}%</td>
                      <td className="earnings">
                        ${(parseFloat(item.vendor_earnings) || 0).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td><strong>Total</strong></td>
                    <td><strong>{sales.totals.total_orders || 0}</strong></td>
                    <td><strong>{sales.totals.total_units || 0}</strong></td>
                    <td><strong>${(sales.totals.total_revenue || 0).toFixed(2)}</strong></td>
                    <td>-</td>
                    <td className="earnings"><strong>${(sales.totals.total_earnings || 0).toFixed(2)}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </>
          )}
        </div>
      )}
      
      {/* Database Write Demo Info */}
      <div className="demo-info">
        <h3>📝 Scenario 2: Vendor Management Demo</h3>
        <p>This dashboard demonstrates <strong>write operations to regional databases</strong> (horizontal partitioning):</p>
        <ul>
          <li>✅ View products with inventory levels</li>
          <li>✅ <strong>Update stock quantities</strong> → Writes to <code>inventory</code> table in {region.toUpperCase()} DB</li>
          <li>✅ <strong>Modify regional pricing</strong> → Writes to <code>regional_pricing</code> table in {region.toUpperCase()} DB</li>
        </ul>
        <p className="note">Changes are isolated to the <strong>{region.toUpperCase()}</strong> regional database only!</p>
      </div>
    </div>
  );
};

export default VendorDashboard;
