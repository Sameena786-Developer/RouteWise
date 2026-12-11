import { apiRequest } from '../api/apiClient';

/**
 * Authenticated India-restricted autocomplete from GET /api/v1/locations/autocomplete.
 * Returns LocationSuggestionDto objects with real provider coordinates.
 */
export async function autocompleteLocations(query, { limit = 6, signal } = {}) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  const response = await apiRequest(`/locations/autocomplete?${params.toString()}`, {
    method: 'GET',
    timeoutMs: 10000,
    signal,
  });
  return Array.isArray(response?.data) ? response.data : [];
}

/**
 * Authenticated reverse geocoding from GET /api/v1/locations/reverse.
 */
export async function reverseGeocode(latitude, longitude, options = {}) {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
  });
  const response = await apiRequest(`/locations/reverse?${params.toString()}`, {
    method: 'GET',
    timeoutMs: 10000,
    ...options,
  });
  return response?.data ?? null;
}
