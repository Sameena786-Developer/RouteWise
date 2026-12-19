import { apiRequest } from '../api/apiClient';

// Simple in-memory cache for reverse geocoding to avoid repeated requests for
// the same coordinates.
const reverseGeocodeCache = new Map();

function reverseCacheKey(latitude, longitude) {
  return `${Number(latitude).toFixed(5)},${Number(longitude).toFixed(5)}`;
}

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
  const key = reverseCacheKey(latitude, longitude);
  if (reverseGeocodeCache.has(key)) {
    return reverseGeocodeCache.get(key);
  }
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
  });
  const response = await apiRequest(`/locations/reverse?${params.toString()}`, {
    method: 'GET',
    timeoutMs: 10000,
    ...options,
  });
  const data = response?.data ?? null;
  reverseGeocodeCache.set(key, data);
  return data;
}
