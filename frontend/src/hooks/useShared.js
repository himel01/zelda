/**
 * Shared React Hooks
 * Reduces code duplication across components
 */
import { useState, useCallback } from 'react';

/**
 * useAsync - Generic hook for async operations with loading/error state
 * Replaces repetitive try/catch/finally patterns
 */
export function useAsync(asyncFn) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  const execute = useCallback(async (...args) => {
    setLoading(true);
    setError(null);
    try {
      const result = await asyncFn(...args);
      setData(result);
      return result;
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [asyncFn]);

  return { loading, error, data, execute, setData };
}

/**
 * useLoadingState - Simple loading state management
 */
export function useLoadingState(initialLoading = false) {
  const [loading, setLoading] = useState(initialLoading);
  
  const withLoading = useCallback(async (asyncFn) => {
    setLoading(true);
    try {
      return await asyncFn();
    } finally {
      setLoading(false);
    }
  }, []);

  return { loading, setLoading, withLoading };
}

/**
 * useFilters - Generic filter state management
 */
export function useFilters(initialFilters = {}) {
  const [filters, setFilters] = useState(initialFilters);

  const updateFilter = useCallback((field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(initialFilters);
  }, [initialFilters]);

  return { filters, updateFilter, resetFilters, setFilters };
}

/**
 * useToggle - Boolean toggle state
 */
export function useToggle(initialValue = false) {
  const [value, setValue] = useState(initialValue);
  
  const toggle = useCallback(() => setValue(v => !v), []);
  const setTrue = useCallback(() => setValue(true), []);
  const setFalse = useCallback(() => setValue(false), []);

  return { value, toggle, setTrue, setFalse, setValue };
}

/**
 * usePagination - Pagination state management
 */
export function usePagination(initialPage = 1, initialLimit = 50) {
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState(initialLimit);
  const [total, setTotal] = useState(0);

  const offset = (page - 1) * limit;
  const totalPages = Math.ceil(total / limit);

  const nextPage = useCallback(() => {
    setPage(p => Math.min(p + 1, totalPages));
  }, [totalPages]);

  const prevPage = useCallback(() => {
    setPage(p => Math.max(p - 1, 1));
  }, []);

  const goToPage = useCallback((pageNum) => {
    setPage(Math.min(Math.max(pageNum, 1), totalPages || 1));
  }, [totalPages]);

  return { 
    page, 
    limit, 
    offset, 
    total, 
    totalPages, 
    setPage, 
    setLimit, 
    setTotal, 
    nextPage, 
    prevPage, 
    goToPage 
  };
}
