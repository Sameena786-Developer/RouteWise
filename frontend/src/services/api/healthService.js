import { apiRequest } from './apiClient';

/**
 * Fetches live backend readiness and database connectivity status from GET /api/v1/health.
 */
export async function fetchBackendHealth(options = {}) {
  const response = await apiRequest('/health', {
    method: 'GET',
    ...options,
  });
  return response;
}
