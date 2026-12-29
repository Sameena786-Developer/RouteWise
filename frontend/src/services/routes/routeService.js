import { apiRequest } from '../api/apiClient';

/**
 * Route planner capability metadata from GET /api/v1/routes/config (public, non-secret).
 */
export async function fetchRouteConfig(options = {}) {
  const response = await apiRequest('/routes/config', {
    method: 'GET',
    ...options,
  });
  return response?.data ?? null;
}

/**
 * Maps a LocationSuggestionDto (autocomplete result) to the backend LocationPointDto shape.
 * Only provider-returned coordinates are used.
 */
export function toLocationPoint(suggestion) {
  if (!suggestion) {
    return null;
  }
  return {
    label: suggestion.label,
    formattedAddress: suggestion.formattedAddress ?? null,
    latitude: suggestion.latitude,
    longitude: suggestion.longitude,
    placeId: suggestion.placeId ?? null,
    state: suggestion.state ?? null,
    countryCode: suggestion.countryCode ?? null,
  };
}

/**
 * Builds the exact RouteOptimizeRequest body. Field names match the backend DTO.
 * shortestPathAlgorithm and roundTrip are documented request fields.
 */
export function buildOptimizePayload({
  origin,
  destinations,
  vehicleType,
  priority,
  priorityMode,
  roundTrip = false,
}) {
  const resolvedDestinations = (destinations ?? []).map((dest) =>
    dest && dest.location ? dest.location : dest
  );
  return {
    origin: toLocationPoint(origin),
    destinations: resolvedDestinations.map((dest) => toLocationPoint(dest)),
    destinationPriorities: (destinations ?? []).map(
      (dest) => (dest && dest.deliveryPriority) || 'MEDIUM'
    ),
    vehicleType,
    priority,
    priorityMode: priorityMode || 'BALANCED',
    shortestPathAlgorithm: 'AUTO',
    roundTrip: Boolean(roundTrip),
    includeExplanation: true,
  };
}

/**
 * POST /api/v1/routes/optimize. Timeout is wider than the default because the backend
 * calls routing providers and may legitimately take several seconds.
 */
export async function optimizeRoute(payload, options = {}) {
  const response = await apiRequest('/routes/optimize', {
    method: 'POST',
    body: payload,
    timeoutMs: 30000,
    ...options,
  });
  return response?.data ?? null;
}
