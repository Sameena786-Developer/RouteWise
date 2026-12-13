const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrDetailedFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats provider road distance. Values below one kilometre use metres.
 */
export function formatDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) {
    return '—';
  }
  // Round first, so 999.6 m shows "1.0 km" and never "1000 m".
  const roundedMeters = Math.round(meters);
  if (roundedMeters < 1000) {
    return `${roundedMeters} m`;
  }
  const km = meters / 1000;
  return `${km.toFixed(km >= 100 ? 0 : 1)} km`;
}

/**
 * Formats duration from provider seconds.
 */
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) {
    return '—';
  }
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/**
 * Formats an estimated fuel volume. Walking returns a dash.
 */
export function formatFuelLiters(liters) {
  if (!Number.isFinite(liters)) {
    return '—';
  }
  return `${liters.toFixed(liters >= 10 ? 1 : 2)} L`;
}

/**
 * Formats an INR estimate.
 */
export function formatCurrency(amount, { detailed = false } = {}) {
  if (!Number.isFinite(amount)) {
    return '—';
  }
  return (detailed ? inrDetailedFormatter : inrFormatter).format(amount);
}

/**
 * Signed change text for savings rows. Positive values are savings.
 */
export function formatSigned(value, formatter) {
  if (!Number.isFinite(value) || Math.abs(value) < 0.005) {
    return 'No change';
  }
  return value > 0 ? formatter(value) : `${formatter(Math.abs(value))} more`;
}
