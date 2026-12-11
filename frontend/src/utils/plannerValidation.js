import { toLocationPoint } from '../services/routes/routeService';

export const INDIA_BOUNDS = {
  minLat: 6.0,
  maxLat: 37.5,
  minLon: 68.0,
  maxLon: 97.5,
};

export const DEFAULT_LIMITS = {
  minQueryLength: 2,
  maxDestinations: 25,
  exactHeldKarpMaxDestinations: 12,
  maxMatrixElements: 1000,
};

/**
 * Checks that a selected suggestion contains provider coordinates inside India.
 */
export function hasValidCoordinates(location) {
  if (!location) {
    return false;
  }
  const { latitude, longitude } = location;
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= INDIA_BOUNDS.minLat &&
    latitude <= INDIA_BOUNDS.maxLat &&
    longitude >= INDIA_BOUNDS.minLon &&
    longitude <= INDIA_BOUNDS.maxLon
  );
}

export function isLocationComplete(location) {
  return Boolean(
    location &&
      typeof location.label === 'string' &&
      location.label.trim().length > 0 &&
      location.label.trim().length <= 160 &&
      hasValidCoordinates(location)
  );
}

/**
 * Client-side mirror of backend validation. Returns a list of human-readable errors
 * keyed by field so the form can point at the exact input.
 */
export function validatePlannerInput({
  origin,
  destinations = [],
  vehicleType,
  priority,
  limits = DEFAULT_LIMITS,
}) {
  const errors = [];
  const maxDestinations = limits?.maxDestinations ?? DEFAULT_LIMITS.maxDestinations;

  if (!origin) {
    errors.push({ field: 'origin', message: 'Select a starting location from the suggestions.' });
  } else if (!isLocationComplete(origin)) {
    errors.push({
      field: 'origin',
      message: 'The starting location must be a real place inside India, chosen from the suggestions.',
    });
  }

  const usableDestinations = destinations.filter(Boolean);
  if (usableDestinations.length === 0) {
    errors.push({ field: 'destinations', message: 'Add at least one delivery destination.' });
  }
  if (usableDestinations.length > maxDestinations) {
    errors.push({
      field: 'destinations',
      message: `A maximum of ${maxDestinations} destinations is supported.`,
    });
  }

  destinations.forEach((location, index) => {
    if (!location) {
      errors.push({
        field: `destination-${index}`,
        message: `Choose stop ${index + 1} from the suggestions, or remove it.`,
      });
    } else if (!isLocationComplete(location)) {
      errors.push({
        field: `destination-${index}`,
        message: `Stop ${index + 1} must be a real place inside India, chosen from the suggestions.`,
      });
    }
  });

  if (!vehicleType) {
    errors.push({ field: 'vehicleType', message: 'Select a vehicle or travel mode.' });
  }
  if (!priority) {
    errors.push({ field: 'priority', message: 'Select an optimization priority.' });
  }
  if (vehicleType === 'WALKING' && (priority === 'MIN_FUEL' || priority === 'MIN_COST')) {
    errors.push({
      field: 'priority',
      message: 'Walking mode does not use fuel, so fuel and cost priorities are not available.',
    });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Picks a priority that is allowed for the chosen mode. Walking cannot use fuel or cost.
 */
export function resolvePriorityForVehicle(vehicleType, currentPriority, priorities = []) {
  const allowed = (candidate) => {
    if (vehicleType !== 'WALKING') {
      return true;
    }
    const option = priorities.find((item) => item.id === candidate);
    if (option) {
      return option.allowedForWalking !== false;
    }
    return candidate !== 'MIN_FUEL' && candidate !== 'MIN_COST';
  };

  if (currentPriority && allowed(currentPriority)) {
    return currentPriority;
  }
  const fallback = priorities.find((item) => allowed(item.id));
  return fallback?.id ?? 'MIN_TIME';
}

/**
 * Converts selected suggestions into the request payload list.
 */
export function toLocationPoints(locations) {
  return (locations ?? []).filter(Boolean).map(toLocationPoint);
}

/**
 * Moves one item inside a list. Returns a new list.
 */
export function moveItem(list, fromIndex, toIndex) {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
    return list;
  }
  if (fromIndex >= list.length || toIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}
