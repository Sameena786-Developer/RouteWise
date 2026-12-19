import { describe, expect, it } from 'vitest';
import { hasValidCoordinates, pinLocationToReading } from '../utils/geoCoordinates';

describe('geoCoordinates', () => {
  it('keeps the GPS reading coordinates even when reverse geocoding returns other coordinates', () => {
    const reading = { latitude: 14.46445, longitude: 75.92182 };
    const resolved = {
      label: 'Davanagere',
      formattedAddress: 'Davanagere, Karnataka, India',
      latitude: 14.466,
      longitude: 75.921,
    };

    const origin = pinLocationToReading(resolved, reading);

    expect(origin.latitude).toBe(reading.latitude);
    expect(origin.longitude).toBe(reading.longitude);
    expect(origin.label).toBe('Davanagere');
    expect(origin.formattedAddress).toBe('Davanagere, Karnataka, India');
  });

  it('falls back to the GPS reading when reverse geocoding has no result', () => {
    const reading = { latitude: 14.46445, longitude: 75.92182 };

    const origin = pinLocationToReading(null, reading);

    expect(origin).toEqual({ latitude: 14.46445, longitude: 75.92182 });
  });

  it('rejects locations with missing or non-finite coordinates', () => {
    expect(hasValidCoordinates({ latitude: 14.4, longitude: 75.9 })).toBe(true);
    expect(hasValidCoordinates({ latitude: Number.NaN, longitude: 75.9 })).toBe(false);
    expect(hasValidCoordinates({ latitude: 14.4, longitude: null })).toBe(false);
    expect(hasValidCoordinates(null)).toBe(false);
  });
});
