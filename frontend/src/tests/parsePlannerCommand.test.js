import { describe, expect, it } from 'vitest';
import { parsePlannerCommand } from '../utils/parsePlannerCommand';

describe('parsePlannerCommand', () => {
  it('splits an origin, stops, vehicle and priority', () => {
    const parsed = parsePlannerCommand(
      'from Bengaluru to Mysuru and Davanagere by car, fastest'
    );
    expect(parsed.originText).toBe('Bengaluru');
    expect(parsed.destinationTexts).toEqual(['Mysuru', 'Davanagere']);
    expect(parsed.vehicleType).toBe('CAR');
    expect(parsed.priority).toBe('MIN_TIME');
  });

  it('detects walking and keeps comma separated stops', () => {
    const parsed = parsePlannerCommand('walking route from Majestic to Cubbon Park, Lalbagh');
    expect(parsed.vehicleType).toBe('WALKING');
    expect(parsed.originText).toBe('Majestic');
    expect(parsed.destinationTexts).toEqual(['Cubbon Park', 'Lalbagh']);
  });

  it('handles command verbs, van mode and a fuel priority', () => {
    const parsed = parsePlannerCommand(
      'optimize a van trip to Mysuru and Hubballi with minimum fuel'
    );
    expect(parsed.vehicleType).toBe('VAN');
    expect(parsed.priority).toBe('MIN_FUEL');
    expect(parsed.originText).toBeNull();
    expect(parsed.destinationTexts).toEqual(['Mysuru', 'Hubballi']);
  });

  it('detects a shortest distance request without an origin', () => {
    const parsed = parsePlannerCommand('shortest walk to Cubbon Park');
    expect(parsed.vehicleType).toBe('WALKING');
    expect(parsed.priority).toBe('MIN_DISTANCE');
    expect(parsed.destinationTexts).toEqual(['Cubbon Park']);
  });

  it('returns empty fields for empty input', () => {
    const parsed = parsePlannerCommand('   ');
    expect(parsed.originText).toBeNull();
    expect(parsed.destinationTexts).toEqual([]);
    expect(parsed.vehicleType).toBeNull();
    expect(parsed.priority).toBeNull();
  });

  it('removes duplicate stops and the origin from the stop list', () => {
    const parsed = parsePlannerCommand('from Mysuru to Mysuru, Mysuru, Hunsur');
    expect(parsed.originText).toBe('Mysuru');
    expect(parsed.destinationTexts).toEqual(['Hunsur']);
  });

  it('detects an optimize command with no locations', () => {
    const parsed = parsePlannerCommand('Optimize my route.');
    expect(parsed.intent).toBe('OPTIMIZE');
    expect(parsed.originText).toBeNull();
    expect(parsed.destinationTexts).toEqual([]);
  });

  it('detects a fastest-route command as optimize with a time priority', () => {
    const parsed = parsePlannerCommand('Find the fastest route');
    expect(parsed.intent).toBe('OPTIMIZE');
    expect(parsed.priority).toBe('MIN_TIME');
    expect(parsed.destinationTexts).toEqual([]);
  });

  it('detects a remove-last command without stop names', () => {
    const parsed = parsePlannerCommand('Remove the last destination.');
    expect(parsed.intent).toBe('REMOVE_LAST');
    expect(parsed.destinationTexts).toEqual([]);
  });

  it('keeps a landmark name when the command starts with add', () => {
    const parsed = parsePlannerCommand('Add Bapuji College Davangere.');
    expect(parsed.destinationTexts).toEqual(['Bapuji College Davangere']);
  });

  it('does not treat an optimization preference as a stop', () => {
    const parsed = parsePlannerCommand(
      'Start from Harihar. Add Eye Care Centre Davangere. Add Government First Grade College Shabanur. Optimize for minimum travel time.'
    );
    expect(parsed.intent).toBe('OPTIMIZE');
    expect(parsed.priority).toBe('MIN_TIME');
    expect(parsed.originText).toBe('Harihar');
    expect(parsed.destinationTexts).toEqual([
      'Eye Care Centre Davangere',
      'Government First Grade College Shabanur',
    ]);
  });

  it('reads every sentence of a long spoken command', () => {
    const parsed = parsePlannerCommand(
      'Start from Davangere. Add Bapuji College Davangere. Add Ranebennur bus stand. Add Harihar. Find the fastest route.'
    );
    expect(parsed.intent).toBe('OPTIMIZE');
    expect(parsed.priority).toBe('MIN_TIME');
    expect(parsed.originText).toBe('Davangere');
    expect(parsed.destinationTexts).toEqual([
      'Bapuji College Davangere',
      'Ranebennur bus stand',
      'Harihar',
    ]);
  });
});
