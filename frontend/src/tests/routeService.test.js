import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildOptimizePayload,
  optimizeRoute,
  toLocationPoint,
} from '../services/routes/routeService';
import { ApiClientError } from '../services/api/apiClient';

const bengaluru = {
  label: 'Bengaluru',
  formattedAddress: 'Bengaluru, Karnataka, India',
  latitude: 12.9716,
  longitude: 77.5946,
  placeId: 'geo:blr',
  state: 'Karnataka',
  countryCode: 'IN',
  city: 'Bengaluru',
  district: 'Bengaluru Urban',
  inKarnataka: true,
  provider: 'geoapify',
  fallback: false,
};

const mysuru = {
  label: 'Mysuru',
  formattedAddress: 'Mysuru, Karnataka, India',
  latitude: 12.2958,
  longitude: 76.6394,
  placeId: 'geo:mys',
  state: 'Karnataka',
  countryCode: 'IN',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('routeService payload mapping', () => {
  it('maps a suggestion to the backend LocationPointDto fields only', () => {
    expect(toLocationPoint(bengaluru)).toEqual({
      label: 'Bengaluru',
      formattedAddress: 'Bengaluru, Karnataka, India',
      latitude: 12.9716,
      longitude: 77.5946,
      placeId: 'geo:blr',
      state: 'Karnataka',
      countryCode: 'IN',
    });
  });

  it('builds a request with exactly the documented field names', () => {
    const payload = buildOptimizePayload({
      origin: bengaluru,
      destinations: [mysuru],
      vehicleType: 'WALKING',
      priority: 'MIN_TIME',
    });

    expect(Object.keys(payload).sort()).toEqual(
      [
        'destinationPriorities',
        'destinations',
        'includeExplanation',
        'origin',
        'priority',
        'priorityMode',
        'roundTrip',
        'shortestPathAlgorithm',
        'vehicleType',
      ].sort()
    );
    expect(payload.shortestPathAlgorithm).toBe('AUTO');
    expect(payload.roundTrip).toBe(false);
    expect(payload.includeExplanation).toBe(true);
    expect(payload.destinations).toHaveLength(1);
    expect(payload.destinations[0].label).toBe('Mysuru');
  });

  it('keeps roundTrip true when requested', () => {
    const payload = buildOptimizePayload({
      origin: bengaluru,
      destinations: [mysuru],
      vehicleType: 'CAR',
      priority: 'BALANCED',
      roundTrip: true,
    });
    expect(payload.roundTrip).toBe(true);
  });
});

describe('optimizeRoute', () => {
  it('posts to the optimize endpoint and unwraps ApiResponse.data', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          message: 'Route optimized successfully',
          data: { orderedStops: [{ visitOrder: 1 }] },
        }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const payload = buildOptimizePayload({
      origin: bengaluru,
      destinations: [mysuru],
      vehicleType: 'CAR',
      priority: 'MIN_DISTANCE',
    });
    const data = await optimizeRoute(payload);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8080/api/v1/routes/optimize');
    expect(options.method).toBe('POST');
    expect(options.credentials).toBe('include');
    expect(JSON.parse(options.body)).toEqual(payload);
    expect(data.orderedStops[0].visitOrder).toBe(1);
  });

  it('throws an ApiClientError with the backend error code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 429,
        text: async () =>
          JSON.stringify({
            success: false,
            error: { code: 'PROVIDER_RATE_LIMITED', message: 'Rate limit reached', details: [] },
          }),
      }))
    );

    await expect(
      optimizeRoute({
        origin: toLocationPoint(bengaluru),
        destinations: [toLocationPoint(mysuru)],
        vehicleType: 'CAR',
        priority: 'MIN_DISTANCE',
        shortestPathAlgorithm: 'AUTO',
        roundTrip: false,
        includeExplanation: false,
      })
    ).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 429,
      code: 'PROVIDER_RATE_LIMITED',
    });
  });

  it('maps a network failure to NETWORK_ERROR without fake data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );

    await expect(optimizeRoute({ origin: {}, destinations: [] })).rejects.toBeInstanceOf(
      ApiClientError
    );
  });
});
