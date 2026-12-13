import { describe, expect, it } from 'vitest';
import {
  formatCurrency,
  formatDistance,
  formatDuration,
  formatFuelLiters,
} from '../utils/formatMetrics';

describe('formatMetrics', () => {
  it('formats metres and kilometres', () => {
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(999.6)).toBe('1.0 km');
    expect(formatDistance(-5)).toBe('—');
    expect(formatDistance(12400)).toBe('12.4 km');
    expect(formatDistance(245000)).toBe('245 km');
    expect(formatDistance(null)).toBe('—');
  });

  it('formats durations in minutes and hours', () => {
    expect(formatDuration(1080)).toBe('18 min');
    expect(formatDuration(5400)).toBe('1 h 30 min');
    expect(formatDuration(7200)).toBe('2 h');
    expect(formatDuration(undefined)).toBe('—');
  });

  it('formats fuel and hides missing values', () => {
    expect(formatFuelLiters(2.345)).toBe('2.35 L');
    expect(formatFuelLiters(12.34)).toBe('12.3 L');
    expect(formatFuelLiters(null)).toBe('—');
  });

  it('formats currency in INR', () => {
    expect(formatCurrency(1234)).toContain('₹');
    expect(formatCurrency(null)).toBe('—');
  });
});
