/**
 * Shared UI Components
 * Reusable loading states, error messages, and empty states
 */
import React from 'react';

/**
 * LoadingSpinner - Consistent loading indicator
 */
export function LoadingSpinner({ message = 'Loading...' }) {
  return (
    <div className="loading-container">
      <div className="loading-spinner"></div>
      <div className="loading-message">{message}</div>
    </div>
  );
}

/**
 * EmptyState - Generic empty state display
 */
export function EmptyState({ icon = '📭', title, message, action, actionText }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3 className="empty-title">{title}</h3>
      {message && <p className="empty-message">{message}</p>}
      {action && actionText && (
        <button className="empty-action" onClick={action}>
          {actionText}
        </button>
      )}
    </div>
  );
}

/**
 * ErrorMessage - Consistent error display
 */
export function ErrorMessage({ error, onRetry }) {
  const message = error?.response?.data?.error || error?.message || 'An error occurred';
  
  return (
    <div className="error-container">
      <div className="error-icon">⚠️</div>
      <div className="error-message">{message}</div>
      {onRetry && (
        <button className="error-retry" onClick={onRetry}>
          Try Again
        </button>
      )}
    </div>
  );
}

/**
 * Card - Generic card wrapper
 */
export function Card({ children, className = '', onClick, title }) {
  return (
    <div 
      className={`card ${className} ${onClick ? 'clickable' : ''}`}
      onClick={onClick}
    >
      {title && <h3 className="card-title">{title}</h3>}
      {children}
    </div>
  );
}

/**
 * Badge - Status/label badge
 */
export function Badge({ type = 'default', children }) {
  const typeClasses = {
    default: 'badge-default',
    success: 'badge-success',
    warning: 'badge-warning',
    error: 'badge-error',
    info: 'badge-info',
    pending: 'badge-warning',
    confirmed: 'badge-info',
    processing: 'badge-info',
    shipped: 'badge-info',
    delivered: 'badge-success',
    cancelled: 'badge-error',
    refunded: 'badge-warning',
    paid: 'badge-success',
    failed: 'badge-error'
  };

  return (
    <span className={`badge ${typeClasses[type] || typeClasses.default}`}>
      {children}
    </span>
  );
}

/**
 * LoginRequired - Consistent login prompt
 */
export function LoginRequired({ title = 'Login Required' }) {
  return (
    <div className="login-required">
      <h2>{title}</h2>
      <div className="empty-state">Please log in to access this feature</div>
    </div>
  );
}

/**
 * DataTable - Generic table component
 */
export function DataTable({ columns, data, loading, emptyMessage = 'No data available' }) {
  if (loading) {
    return <LoadingSpinner message="Loading data..." />;
  }

  if (!data || data.length === 0) {
    return <EmptyState icon="📊" title="No Data" message={emptyMessage} />;
  }

  return (
    <table className="data-table">
      <thead>
        <tr>
          {columns.map((col, i) => (
            <th key={i}>{col.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {columns.map((col, colIndex) => (
              <td key={colIndex}>
                {col.render ? col.render(row) : row[col.field]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * ConfirmDialog - Reusable confirmation modal
 */
export function ConfirmDialog({ 
  isOpen, 
  title, 
  message, 
  onConfirm, 
  onCancel,
  confirmText = 'Confirm',
  cancelText = 'Cancel'
}) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="modal-actions">
          <button className="btn-cancel" onClick={onCancel}>{cancelText}</button>
          <button className="btn-confirm" onClick={onConfirm}>{confirmText}</button>
        </div>
      </div>
    </div>
  );
}
