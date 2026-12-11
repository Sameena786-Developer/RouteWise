import { useCallback, useEffect, useState } from 'react';
import { fetchRouteConfig } from '../services/routes/routeService';

/**
 * Loads planner capability metadata from GET /api/v1/routes/config.
 * No hardcoded fallback limits are applied; the planner waits for real configuration.
 */
export function useRouteConfig() {
  const [config, setConfig] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  const load = useCallback(async (signal) => {
    setStatus('loading');
    setError(null);
    try {
      const data = await fetchRouteConfig({ signal });
      if (!data) {
        throw new Error('Planner configuration was empty');
      }
      setConfig(data);
      setStatus('success');
      return data;
    } catch (err) {
      if (signal?.aborted) {
        return null;
      }
      setConfig(null);
      setStatus('error');
      setError(err?.message || 'Could not load planner configuration');
      return null;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const retry = useCallback(() => {
    load();
  }, [load]);

  return { config, status, error, retry };
}
