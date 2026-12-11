import { describe, expect, it } from 'vitest';
import {
  hasValidCoordinates,
  isLocationComplete,
  moveItem,
  resolvePriorityForVehicle,
  validatePlannerInput,
} from '../utils/plannerValidation';

const bengaluru = {
  label: 'Bengaluru',
  formattedAddress: 'Bengaluru, Karnataka, India',
  latitude: 12.9716,
  longitude: 77.5946,
  placeId: 'geo:blr',
  state: 'Karnataka',
  countryCode: 'IN',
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

const priorities = [
  { id: 'MIN_TIME', label: 'Minimum Time', allowedForWalking: true },
  { id: 'MIN_DISTANCE', label: 'Minimum Distance', allowedForWalking: true },
  { id: 'MIN_FUEL', label: 'Minimum Fuel', allowedForWalking: false },
  { id: 'MIN_COST', label: 'Minimum Cost', allowedForWalking: false },
  { id: 'BALANCED', label: 'Balanced', allowedForWalking: true },
];

describe('plannerValidation', () => {
  it('accepts a complete India-bounded payload', () => {
    const { valid, errors } = validatePlannerInput({
      origin: bengaluru,
      destinations: [mysuru],
      vehicleType: 'CAR',
      priority: 'MIN_DISTANCE',
    });
    expect(errors).toEqual([]);
    expect(valid).toBe(true);
  });

  it('rejects a missing origin and a destination row with no selected place', () => {
    const { valid, errors } = validatePlannerInput({
      origin: null,
      destinations: [null],
      vehicleType: 'CAR',
      priority: 'MIN_DISTANCE',
    });
    expect(valid).toBe(false);
    expect(errors.map((item) => item.field)).toEqual(
      expect.arrayContaining(['origin', 'destinations', 'destination-0'])
    );
  });

  it('rejects coordinates outside India', () => {
    const london = { label: 'London', latitude: 51.5072, longitude: -0.1276 };
    expect(hasValidCoordinates(london)).toBe(false);
    expect(isLocationComplete(london)).toBe(false);
    const { valid, errors } = validatePlannerInput({
      origin: bengaluru,
      destinations: [london],
      vehicleType: 'CAR',
      priority: 'MIN_TIME',
    });
    expect(valid).toBe(false);
    expect(errors.some((item) => item.field === 'destination-0')).toBe(true);
  });

  it('rejects fuel and cost priorities for walking', () => {
    const { valid, errors } = validatePlannerInput({
      origin: bengaluru,
      destinations: [mysuru],
      vehicleType: 'WALKING',
      priority: 'MIN_FUEL',
    });
    expect(valid).toBe(false);
    expect(errors.some((item) => item.field === 'priority')).toBe(true);
  });

  it('rejects more destinations than the configured limit', () => {
    const { valid, errors } = validatePlannerInput({
      origin: bengaluru,
      destinations: [mysuru, mysuru, mysuru],
      vehicleType: 'CAR',
      priority: 'MIN_TIME',
      limits: { maxDestinations: 2 },
    });
    expect(valid).toBe(false);
    expect(errors.some((item) => item.field === 'destinations')).toBe(true);
  });

  it('moves the priority away from fuel when walking is selected', () => {
    expect(resolvePriorityForVehicle('WALKING', 'MIN_FUEL', priorities)).toBe('MIN_TIME');
    expect(resolvePriorityForVehicle('WALKING', 'MIN_COST', priorities)).toBe('MIN_TIME');
    expect(resolvePriorityForVehicle('WALKING', 'BALANCED', priorities)).toBe('BALANCED');
    expect(resolvePriorityForVehicle('CAR', 'MIN_FUEL', priorities)).toBe('MIN_FUEL');
  });

  it('reorders stops without mutating the input list', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
    expect(moveItem(list, 0, 9)).toBe(list);
  });
});
