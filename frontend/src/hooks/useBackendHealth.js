import { useCallback, useEffect, useState } from 'react';
import { fetchBackendHealth } from '../services/api/healthService';

/**
 * Tracks live backend availability from GET /api/v1/health with explicit loading,
 * success, and error states.
 */
export function useBackendHealth() {
  const [state, setState] = useState({
    status: 'loading',
    health: null,
    error: null,
  });

  const checkHealth = useCallback(async (signal) => {
    setState((prev) => ({ ...prev, status: 'loading', error: null }));
    try {
      const payload = await fetchBackendHealth({ signal });
      setState({
        status: 'success',
        health: payload?.data ?? null,
        error: null,
      });
    } catch (error) {
      if (signal?.aborted) {
        return;
      }
      setState({
        status: 'error',
        health: null,
        error: error.message || 'Backend service unavailable',
      });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal);
    return () => controller.abort();
  }, [checkHealth]);

  const retry = useCallback(() => {
    checkHealth();
  }, [checkHealth]);

  return {
    ...state,
    retry,
  };
}
