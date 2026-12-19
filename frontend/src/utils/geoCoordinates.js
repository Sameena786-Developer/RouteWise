/**
 * Checks that a location has usable finite coordinates for the map.
 */
export function hasValidCoordinates(location) {
  return Boolean(
    location &&
      Number.isFinite(location.latitude) &&
      Number.isFinite(location.longitude)
  );
}

/**
 * Keeps the start point at the exact GPS reading.
 * The reverse-geocoded place supplies only text fields, not new map coordinates.
 */
export function pinLocationToReading(resolved, reading) {
  return {
    ...(resolved ?? {}),
    latitude: reading.latitude,
    longitude: reading.longitude,
  };
}
