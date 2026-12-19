import { apiRequest } from '../api/apiClient';

/**
 * Builds the SaveTripRequest body from a route optimization result.
 * The optimized stop order is preserved exactly as returned by the backend.
 */
export function buildSaveTripPayload(result) {
  const info = result?.optimizationInfo ?? {};
  const summary = result?.summary ?? {};
  const stops = Array.isArray(result?.orderedStops) ? result.orderedStops : [];
  return {
    origin: result?.origin ?? null,
    vehicleType: info.vehicleType ?? null,
    roundTrip: Boolean(info.roundTrip),
    totalDistanceMeters: Number(summary.totalDistanceMeters ?? 0),
    totalDurationSeconds: Number(summary.totalDurationSeconds ?? 0),
    orderedStops: stops.map((stop) => ({
      visitOrder: stop.visitOrder,
      inputOrder: stop.inputOrder,
      location: stop.location ?? null,
      legDistanceMeters: Number(stop?.legFromPrevious?.distanceMeters ?? 0),
      legDurationSeconds: Number(stop?.legFromPrevious?.durationSeconds ?? 0),
    })),
  };
}

export async function saveTrip(payload, idempotencyKey, options = {}) {
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
  const response = await apiRequest('/trips', {
    method: 'POST',
    body: payload,
    headers,
    timeoutMs: 15000,
    ...options,
  });
  return response?.data ?? null;
}

export async function listTrips(options = {}) {
  const response = await apiRequest('/trips', {
    method: 'GET',
    timeoutMs: 15000,
    ...options,
  });
  return response?.data ?? [];
}

export async function getTrip(tripId, options = {}) {
  const response = await apiRequest(`/trips/${tripId}`, {
    method: 'GET',
    timeoutMs: 15000,
    ...options,
  });
  return response?.data ?? null;
}

export async function getActiveTrip(options = {}) {
  const response = await apiRequest('/trips/active', {
    method: 'GET',
    timeoutMs: 15000,
    ...options,
  });
  return response?.data ?? null;
}

export async function markStopDelivered(tripId, stopId, options = {}) {
  const response = await apiRequest(`/trips/${tripId}/stops/${stopId}/delivered`, {
    method: 'PATCH',
    timeoutMs: 15000,
    ...options,
  });
  return response?.data ?? null;
}