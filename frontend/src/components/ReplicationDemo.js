import React, { useState, useEffect, useCallback } from 'react';
import './ReplicationDemo.css';

const ReplicationDemo = ({ user, apiUrl }) => {
  const [products, setProducts] = useState([]);
  const [selectedSku, setSelectedSku] = useState('');
  const [productData, setProductData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [editMode, setEditMode] = useState(null);
  const [formData, setFormData] = useState({});
  const [syncingRegion, setSyncingRegion] = useState(null);
  const [triggerTest, setTriggerTest] = useState({ loading: false, result: null });
  const [triggers, setTriggers] = useState([]);

  const fetchSkus = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/replication/skus`);
      const data = await res.json();
      if (data.success) {
        setProducts(data.products);
        if (data.products.length > 0) {
          setSelectedSku(data.products[0].sku);
        }
      }
    } catch (err) {
      console.error('Error fetching SKUs:', err);
    }
  }, [apiUrl]);

  useEffect(() => {
    fetchSkus();
  }, [fetchSkus]);

  // Fetch triggers on component mount
  const fetchTriggers = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/replication/triggers/na`);
      const data = await res.json();
      if (data.success) {
        setTriggers(data.triggers);
      }
    } catch (err) {
      console.error('Error fetching triggers:', err);
    }
  }, [apiUrl]);

  useEffect(() => {
    fetchTriggers();
  }, [fetchTriggers]);

  // Test direct update (should be blocked by trigger)
  const testDirectUpdate = async (region) => {
    setTriggerTest({ loading: true, result: null });
    try {
      const res = await fetch(`${apiUrl}/api/replication/test-trigger/direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          region, 
          product_id: productData?.global?.product_id || 1 
        })
      });
      const data = await res.json();
      setTriggerTest({ loading: false, result: { ...data, type: 'direct', region } });
    } catch (err) {
      setTriggerTest({ loading: false, result: { error: err.message, type: 'direct' } });
    }
  };

  // Test sync update (should be allowed by trigger)
  const testSyncUpdate = async (region) => {
    setTriggerTest({ loading: true, result: null });
    try {
      const res = await fetch(`${apiUrl}/api/replication/test-trigger/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          region, 
          product_id: productData?.global?.product_id || 1 
        })
      });
      const data = await res.json();
      setTriggerTest({ loading: false, result: { ...data, type: 'sync', region } });
    } catch (err) {
      setTriggerTest({ loading: false, result: { error: err.message, type: 'sync' } });
    }
  };

  const searchProduct = useCallback(async () => {
    if (!selectedSku) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch(`${apiUrl}/api/replication/product?sku=${encodeURIComponent(selectedSku)}`);
      const data = await res.json();
      if (data.success) {
        setProductData(data.result);
      } else {
        setMessage({ type: 'error', text: `Error: ${data.error}` });
      }
    } catch (err) {
      setMessage({ type: 'error', text: `Error: ${err.message}` });
    } finally {
      setLoading(false);
    }
  }, [apiUrl, selectedSku]);

  useEffect(() => {
    if (selectedSku) {
      searchProduct();
    }
  }, [selectedSku, searchProduct]);

  const handleCriticalUpdate = async (e) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await fetch(`${apiUrl}/api/replication/update-critical`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productData.global.product_id,
          product_name: formData.product_name,
          is_active: formData.is_active
        })
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'success', text: data.message });
        setEditMode(null);
        await searchProduct();
      } else {
        setMessage({ type: 'error', text: `Error: ${data.error}` });
      }
    } catch (err) {
      setMessage({ type: 'error', text: `Error: ${err.message}` });
    }
  };

  const handleNonCriticalUpdate = async (e) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await fetch(`${apiUrl}/api/replication/update-noncritical`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productData.global.product_id,
          global_rating: parseFloat(formData.global_rating),
          review_count: parseInt(formData.review_count)
        })
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'warning', text: data.message });
        setEditMode(null);
        await searchProduct();
      } else {
        setMessage({ type: 'error', text: `Error: ${data.error}` });
      }
    } catch (err) {
      setMessage({ type: 'error', text: `Error: ${err.message}` });
    }
  };

  const handleSyncRegion = async (region) => {
    setSyncingRegion(region);
    setMessage(null);
    try {
      const res = await fetch(`${apiUrl}/api/replication/sync-noncritical/${region}`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'success', text: data.message });
        await searchProduct();
      } else {
        setMessage({ type: 'error', text: `Error: ${data.error}` });
      }
    } catch (err) {
      setMessage({ type: 'error', text: `Error: ${err.message}` });
    } finally {
      setSyncingRegion(null);
    }
  };

  const startEdit = (type) => {
    if (!productData?.global) return;
    setEditMode(type);
    if (type === 'critical') {
      setFormData({
        product_name: productData.global.product_name,
        is_active: productData.global.is_active
      });
    } else {
      setFormData({
        global_rating: productData.global.global_rating,
        review_count: productData.global.review_count
      });
    }
  };

  if (!user || user.user_type !== 'employee') {
    return (
      <div className="replication-demo">
        <div className="demo-error">
          <h2>🔐 Employee Access Required</h2>
          <p>You must be logged in as an employee to view the replication demo.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="replication-demo">
      <div className="demo-header">
        <h1>🔄 Two-Speed Replication Demo</h1>
        <p>Demonstrating Strict Track (Eager) vs Fast Track (Lazy/Eventual) Consistency</p>
      </div>

      <div className="demo-section concept-box">
        <h2>📚 Understanding Two-Speed Replication</h2>
        <div className="concept-grid">
          <div className="concept-card strict">
            <div className="concept-icon">⚡</div>
            <h3>Strict Track (Eager Replication)</h3>
            <p>Critical data like <strong>product name</strong> and <strong>active status</strong> are synced <em>immediately</em> to all regional databases when updated.</p>
            <div className="concept-badge">Consistency &gt; Performance</div>
          </div>
          <div className="concept-card fast">
            <div className="concept-icon">⏳</div>
            <h3>Fast Track (Lazy Replication)</h3>
            <p>Non-critical data like <strong>ratings</strong> and <strong>review counts</strong> update Global only. Regional replicas sync <em>on-demand</em>.</p>
            <div className="concept-badge">Performance &gt; Consistency</div>
          </div>
        </div>
        <div className="scope-note">
          <strong>📋 Production Scope:</strong> In production, this same replication pattern applies to all <strong>35 brands</strong>, <strong>32 categories</strong>, <strong>50 products</strong>, and <strong>9+ product attributes</strong> per item. This demo focuses on key fields for clarity.
        </div>
      </div>

      {message && (
        <div className={`demo-message ${message.type}`}>
          {message.text}
        </div>
      )}

      <div className="demo-section">
        <h2>🔍 Federated Product Query</h2>
        <p className="section-desc">Search by SKU to query data across Global Catalog and all Regional Databases simultaneously.</p>
        <div className="search-box">
          <select 
            value={selectedSku} 
            onChange={(e) => setSelectedSku(e.target.value)}
            className="sku-select"
          >
            {products.map(p => (
              <option key={p.sku} value={p.sku}>
                {p.sku} - {p.product_name}
              </option>
            ))}
          </select>
          <button onClick={searchProduct} disabled={loading} className="search-btn">
            {loading ? '🔄 Loading...' : '🔍 Search'}
          </button>
        </div>
      </div>

      {productData && productData.global && (
        <>
          <div className="demo-section">
            <div className="section-header">
              <h2>⚡ Critical Data (Strict Track - Eager Replication)</h2>
              {editMode !== 'critical' && (
                <button onClick={() => startEdit('critical')} className="edit-btn">
                  ✏️ Edit Critical Fields
                </button>
              )}
            </div>
            <p className="section-desc">
              These fields sync <strong>immediately</strong> to all regions when updated.
            </p>

            {editMode === 'critical' ? (
              <form onSubmit={handleCriticalUpdate} className="edit-form">
                <div className="form-group">
                  <label>Product Name:</label>
                  <input 
                    type="text" 
                    value={formData.product_name || ''} 
                    onChange={(e) => setFormData({...formData, product_name: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Active Status:</label>
                  <select 
                    value={formData.is_active ? 'true' : 'false'}
                    onChange={(e) => setFormData({...formData, is_active: e.target.value === 'true'})}
                  >
                    <option value="true">Active</option>
                    <option value="false">Inactive</option>
                  </select>
                </div>
                <div className="form-actions">
                  <button type="submit" className="save-btn">⚡ Update & Sync All Regions</button>
                  <button type="button" onClick={() => setEditMode(null)} className="cancel-btn">Cancel</button>
                </div>
              </form>
            ) : (
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th className="global-col">🌐 Global (Master)</th>
                    <th className="na-col">🇺🇸 NA</th>
                    <th className="eu-col">🇪🇺 EU</th>
                    <th className="apac-col">🌏 APAC</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="field-name">Product Name</td>
                    <td className="global-col">{productData.global.product_name}</td>
                    <td className={`na-col ${productData.regions.na?.product_name === productData.global.product_name ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.na?.product_name || 'N/A'}
                    </td>
                    <td className={`eu-col ${productData.regions.eu?.product_name === productData.global.product_name ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.eu?.product_name || 'N/A'}
                    </td>
                    <td className={`apac-col ${productData.regions.apac?.product_name === productData.global.product_name ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.apac?.product_name || 'N/A'}
                    </td>
                  </tr>
                  <tr>
                    <td className="field-name">Active Status</td>
                    <td className="global-col">{productData.global.is_active ? '✅ Active' : '❌ Inactive'}</td>
                    <td className={`na-col ${productData.regions.na?.is_active === productData.global.is_active ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.na?.is_active ? '✅ Active' : '❌ Inactive'}
                    </td>
                    <td className={`eu-col ${productData.regions.eu?.is_active === productData.global.is_active ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.eu?.is_active ? '✅ Active' : '❌ Inactive'}
                    </td>
                    <td className={`apac-col ${productData.regions.apac?.is_active === productData.global.is_active ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.apac?.is_active ? '✅ Active' : '❌ Inactive'}
                    </td>
                  </tr>
                  <tr>
                    <td className="field-name">SKU</td>
                    <td className="global-col">{productData.global.sku}</td>
                    <td className="na-col">{productData.regions.na?.sku || 'N/A'}</td>
                    <td className="eu-col">{productData.regions.eu?.sku || 'N/A'}</td>
                    <td className="apac-col">{productData.regions.apac?.sku || 'N/A'}</td>
                  </tr>
                  <tr className="sync-status-row">
                    <td className="field-name">Sync Status</td>
                    <td className="global-col">—</td>
                    <td className={`na-col ${productData.regions.na?.critical_in_sync ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.na?.critical_in_sync ? '✅ In Sync' : '⚠️ Out of Sync'}
                    </td>
                    <td className={`eu-col ${productData.regions.eu?.critical_in_sync ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.eu?.critical_in_sync ? '✅ In Sync' : '⚠️ Out of Sync'}
                    </td>
                    <td className={`apac-col ${productData.regions.apac?.critical_in_sync ? 'in-sync' : 'out-sync'}`}>
                      {productData.regions.apac?.critical_in_sync ? '✅ In Sync' : '⚠️ Out of Sync'}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>

          <div className="demo-section">
            <div className="section-header">
              <h2>⏳ Non-Critical Data (Fast Track - Eventual Consistency)</h2>
              {editMode !== 'noncritical' && (
                <button onClick={() => startEdit('noncritical')} className="edit-btn warning">
                  ✏️ Edit Non-Critical Fields
                </button>
              )}
            </div>
            <p className="section-desc">
              These fields update <strong>Global only</strong>. Regional databases stay out-of-sync until manually triggered.
            </p>

            {editMode === 'noncritical' ? (
              <form onSubmit={handleNonCriticalUpdate} className="edit-form">
                <div className="form-group">
                  <label>Global Rating:</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    min="0" 
                    max="5"
                    value={formData.global_rating || ''} 
                    onChange={(e) => setFormData({...formData, global_rating: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Review Count:</label>
                  <input 
                    type="number" 
                    min="0"
                    value={formData.review_count || ''} 
                    onChange={(e) => setFormData({...formData, review_count: e.target.value})}
                    required
                  />
                </div>
                <div className="form-actions">
                  <button type="submit" className="save-btn warning">⏳ Update Global Only (Regions Stay Out-of-Sync)</button>
                  <button type="button" onClick={() => setEditMode(null)} className="cancel-btn">Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <table className="comparison-table">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th className="global-col">🌐 Global (Master)</th>
                      <th className="na-col">🇺🇸 NA</th>
                      <th className="eu-col">🇪🇺 EU</th>
                      <th className="apac-col">🌏 APAC</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="field-name">Global Rating</td>
                      <td className="global-col">⭐ {parseFloat(productData.global.global_rating).toFixed(1)}</td>
                      <td className={`na-col ${parseFloat(productData.regions.na?.global_rating) === parseFloat(productData.global.global_rating) ? 'in-sync' : 'out-sync'}`}>
                        ⭐ {productData.regions.na?.global_rating ? parseFloat(productData.regions.na.global_rating).toFixed(1) : 'N/A'}
                      </td>
                      <td className={`eu-col ${parseFloat(productData.regions.eu?.global_rating) === parseFloat(productData.global.global_rating) ? 'in-sync' : 'out-sync'}`}>
                        ⭐ {productData.regions.eu?.global_rating ? parseFloat(productData.regions.eu.global_rating).toFixed(1) : 'N/A'}
                      </td>
                      <td className={`apac-col ${parseFloat(productData.regions.apac?.global_rating) === parseFloat(productData.global.global_rating) ? 'in-sync' : 'out-sync'}`}>
                        ⭐ {productData.regions.apac?.global_rating ? parseFloat(productData.regions.apac.global_rating).toFixed(1) : 'N/A'}
                      </td>
                    </tr>
                    <tr>
                      <td className="field-name">Review Count</td>
                      <td className="global-col">📝 {productData.global.review_count}</td>
                      <td className={`na-col ${parseInt(productData.regions.na?.review_count) === parseInt(productData.global.review_count) ? 'in-sync' : 'out-sync'}`}>
                        📝 {productData.regions.na?.review_count || 'N/A'}
                      </td>
                      <td className={`eu-col ${parseInt(productData.regions.eu?.review_count) === parseInt(productData.global.review_count) ? 'in-sync' : 'out-sync'}`}>
                        📝 {productData.regions.eu?.review_count || 'N/A'}
                      </td>
                      <td className={`apac-col ${parseInt(productData.regions.apac?.review_count) === parseInt(productData.global.review_count) ? 'in-sync' : 'out-sync'}`}>
                        📝 {productData.regions.apac?.review_count || 'N/A'}
                      </td>
                    </tr>
                    <tr className="sync-status-row">
                      <td className="field-name">Sync Status</td>
                      <td className="global-col">—</td>
                      <td className={`na-col ${productData.regions.na?.noncritical_in_sync ? 'in-sync' : 'out-sync'}`}>
                        {productData.regions.na?.noncritical_in_sync ? '✅ In Sync' : '⚠️ Drifted'}
                      </td>
                      <td className={`eu-col ${productData.regions.eu?.noncritical_in_sync ? 'in-sync' : 'out-sync'}`}>
                        {productData.regions.eu?.noncritical_in_sync ? '✅ In Sync' : '⚠️ Drifted'}
                      </td>
                      <td className={`apac-col ${productData.regions.apac?.noncritical_in_sync ? 'in-sync' : 'out-sync'}`}>
                        {productData.regions.apac?.noncritical_in_sync ? '✅ In Sync' : '⚠️ Drifted'}
                      </td>
                    </tr>
                    <tr className="last-sync-row">
                      <td className="field-name">Last Synced</td>
                      <td className="global-col">{productData.global.updated_at ? new Date(productData.global.updated_at).toLocaleString() : '—'}</td>
                      <td className="na-col">{productData.regions.na?.synced_at ? new Date(productData.regions.na.synced_at).toLocaleString() : 'Never'}</td>
                      <td className="eu-col">{productData.regions.eu?.synced_at ? new Date(productData.regions.eu.synced_at).toLocaleString() : 'Never'}</td>
                      <td className="apac-col">{productData.regions.apac?.synced_at ? new Date(productData.regions.apac.synced_at).toLocaleString() : 'Never'}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="sync-controls">
                  <h3>🔄 Manual Sync Controls (Trigger Eventual Consistency)</h3>
                  <p className="sync-desc">Click to manually sync non-critical data to a region:</p>
                  <div className="sync-buttons">
                    <button 
                      onClick={() => handleSyncRegion('na')} 
                      disabled={syncingRegion === 'na' || productData.regions.na?.noncritical_in_sync}
                      className={`sync-btn na ${productData.regions.na?.noncritical_in_sync ? 'synced' : ''}`}
                    >
                      {syncingRegion === 'na' ? '⏳ Syncing...' : productData.regions.na?.noncritical_in_sync ? '✅ NA In Sync' : '🔄 Sync NA'}
                    </button>
                    <button 
                      onClick={() => handleSyncRegion('eu')} 
                      disabled={syncingRegion === 'eu' || productData.regions.eu?.noncritical_in_sync}
                      className={`sync-btn eu ${productData.regions.eu?.noncritical_in_sync ? 'synced' : ''}`}
                    >
                      {syncingRegion === 'eu' ? '⏳ Syncing...' : productData.regions.eu?.noncritical_in_sync ? '✅ EU In Sync' : '🔄 Sync EU'}
                    </button>
                    <button 
                      onClick={() => handleSyncRegion('apac')} 
                      disabled={syncingRegion === 'apac' || productData.regions.apac?.noncritical_in_sync}
                      className={`sync-btn apac ${productData.regions.apac?.noncritical_in_sync ? 'synced' : ''}`}
                    >
                      {syncingRegion === 'apac' ? '⏳ Syncing...' : productData.regions.apac?.noncritical_in_sync ? '✅ APAC In Sync' : '🔄 Sync APAC'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="demo-section">
            <h2>🌍 Regional Data (Horizontal Fragmentation)</h2>
            <p className="section-desc">
              This data is <strong>stored only in regional databases</strong> - demonstrating horizontal fragmentation by geography.
            </p>
            <table className="comparison-table regional-data">
              <thead>
                <tr>
                  <th>Field</th>
                  <th className="na-col">🇺🇸 NA</th>
                  <th className="eu-col">🇪🇺 EU</th>
                  <th className="apac-col">🌏 APAC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="field-name">Regional Price</td>
                  <td className="na-col">
                    {productData.regions.na?.regional_price 
                      ? `${productData.regions.na.currency} ${parseFloat(productData.regions.na.regional_price).toFixed(2)}` 
                      : 'N/A'}
                  </td>
                  <td className="eu-col">
                    {productData.regions.eu?.regional_price 
                      ? `${productData.regions.eu.currency} ${parseFloat(productData.regions.eu.regional_price).toFixed(2)}` 
                      : 'N/A'}
                  </td>
                  <td className="apac-col">
                    {productData.regions.apac?.regional_price 
                      ? `${productData.regions.apac.currency} ${parseFloat(productData.regions.apac.regional_price).toFixed(2)}` 
                      : 'N/A'}
                  </td>
                </tr>
                <tr>
                  <td className="field-name">Discount</td>
                  <td className="na-col">
                    {productData.regions.na?.discount_percentage 
                      ? `${parseFloat(productData.regions.na.discount_percentage).toFixed(0)}% OFF` 
                      : '—'}
                  </td>
                  <td className="eu-col">
                    {productData.regions.eu?.discount_percentage 
                      ? `${parseFloat(productData.regions.eu.discount_percentage).toFixed(0)}% OFF` 
                      : '—'}
                  </td>
                  <td className="apac-col">
                    {productData.regions.apac?.discount_percentage 
                      ? `${parseFloat(productData.regions.apac.discount_percentage).toFixed(0)}% OFF` 
                      : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="field-name">Inventory</td>
                  <td className="na-col">{productData.regions.na?.inventory || 0} units</td>
                  <td className="eu-col">{productData.regions.eu?.inventory || 0} units</td>
                  <td className="apac-col">{productData.regions.apac?.inventory || 0} units</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Trigger Protection Demo Section */}
      <div className="demo-section trigger-section">
        <h2>🛡️ Database Trigger Protection</h2>
        <p className="section-desc">
          Regional databases have <strong>PostgreSQL triggers</strong> that prevent direct modifications to replicated tables.
          Only sync operations (with <code>synced_at</code> timestamp) are allowed.
        </p>

        {/* Trigger List */}
        {triggers.length > 0 && (
          <div className="trigger-list">
            <h3>Active Triggers on NA Regional Database:</h3>
            <div className="trigger-grid">
              {triggers.map((t, idx) => (
                <div key={idx} className={`trigger-item ${t.event_manipulation.toLowerCase()}`}>
                  <span className="trigger-icon">
                    {t.event_manipulation === 'UPDATE' ? '✏️' : t.event_manipulation === 'DELETE' ? '🗑️' : '➕'}
                  </span>
                  <span className="trigger-name">{t.trigger_name}</span>
                  <span className="trigger-table">{t.event_object_table}</span>
                  <span className={`trigger-event ${t.event_manipulation.toLowerCase()}-event`}>
                    {t.event_manipulation}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Test Buttons */}
        <div className="trigger-test-controls">
          <h3>🧪 Test Trigger Protection:</h3>
          <div className="test-buttons">
            <button 
              onClick={() => testDirectUpdate('na')} 
              disabled={triggerTest.loading}
              className="test-btn direct"
            >
              {triggerTest.loading ? '⏳ Testing...' : '❌ Try Direct UPDATE (Should Fail)'}
            </button>
            <button 
              onClick={() => testSyncUpdate('na')} 
              disabled={triggerTest.loading}
              className="test-btn sync"
            >
              {triggerTest.loading ? '⏳ Testing...' : '✅ Try Sync UPDATE (Should Succeed)'}
            </button>
          </div>
        </div>

        {/* Test Results */}
        {triggerTest.result && (
          <div className={`trigger-result ${triggerTest.result.blocked ? 'blocked' : 'allowed'}`}>
            <div className="result-header">
              {triggerTest.result.blocked ? (
                <>
                  <span className="result-icon">🛡️</span>
                  <span className="result-title">TRIGGER BLOCKED THE UPDATE!</span>
                </>
              ) : (
                <>
                  <span className="result-icon">✅</span>
                  <span className="result-title">UPDATE ALLOWED</span>
                </>
              )}
            </div>
            <div className="result-details">
              <p><strong>Test Type:</strong> {triggerTest.result.type === 'direct' ? 'Direct UPDATE (no synced_at)' : 'Sync UPDATE (with synced_at)'}</p>
              <p><strong>Region:</strong> {triggerTest.result.region?.toUpperCase()}</p>
              {triggerTest.result.query_executed && (
                <div className="query-box">
                  <strong>SQL Query Executed:</strong>
                  <code>{triggerTest.result.query_executed}</code>
                </div>
              )}
              <p><strong>Message:</strong> {triggerTest.result.message}</p>
              {triggerTest.result.error_message && (
                <div className="error-box">
                  <strong>PostgreSQL Error:</strong>
                  <code>{triggerTest.result.error_message}</code>
                </div>
              )}
              {triggerTest.result.explanation && (
                <p className="explanation"><em>{triggerTest.result.explanation}</em></p>
              )}
            </div>
          </div>
        )}

        {/* Explanation */}
        <div className="trigger-explanation">
          <h3>How It Works:</h3>
          <div className="explanation-grid">
            <div className="explanation-card blocked">
              <div className="card-header">❌ Direct UPDATE</div>
              <code>UPDATE products SET product_name = 'X' WHERE id = 1;</code>
              <p>→ <strong>BLOCKED</strong> by <code>check_sync_update()</code> trigger</p>
            </div>
            <div className="explanation-card allowed">
              <div className="card-header">✅ Sync UPDATE</div>
              <code>UPDATE products SET product_name = 'X', synced_at = NOW() WHERE id = 1;</code>
              <p>→ <strong>ALLOWED</strong> because synced_at changed (legitimate sync)</p>
            </div>
          </div>
        </div>
      </div>

      <div className="demo-section architecture">
        <h2>📊 System Architecture</h2>
        <div className="architecture-diagram">
          <div className="arch-node global">
            <span className="node-icon">🌐</span>
            <span className="node-title">Global Catalog</span>
            <span className="node-desc">Master Data (Products, Brands, Categories)</span>
          </div>
          <div className="arch-replication">
            <div className="replication-track strict">
              <span>⚡ Strict Track</span>
              <span className="track-desc">Immediate Sync</span>
            </div>
            <div className="replication-track fast">
              <span>⏳ Fast Track</span>
              <span className="track-desc">On-Demand Sync</span>
            </div>
          </div>
          <div className="arch-regions">
            <div className="arch-node regional na">
              <span className="node-icon">🇺🇸</span>
              <span className="node-title">NA Region</span>
              <span className="node-desc">Replica + Regional Data</span>
            </div>
            <div className="arch-node regional eu">
              <span className="node-icon">🇪🇺</span>
              <span className="node-title">EU Region</span>
              <span className="node-desc">Replica + Regional Data</span>
            </div>
            <div className="arch-node regional apac">
              <span className="node-icon">🌏</span>
              <span className="node-title">APAC Region</span>
              <span className="node-desc">Replica + Regional Data</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReplicationDemo;
