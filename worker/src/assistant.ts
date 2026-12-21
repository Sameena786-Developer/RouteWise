import type { Env } from './types';
import { listTrips } from './trips';

export async function answerAssistant(env: Env, userId: number, message: string): Promise<{ answer: string; intent: string }> {
  const trips: any[] = await listTrips(env, userId);
  const msg = (message || '').toLowerCase();
  const active = trips.find((t) => t.status === 'ACTIVE');
  const completed = trips.filter((t) => t.status === 'COMPLETED').length;

  let intent = 'GENERAL';
  if (msg.includes('progress') || msg.includes('delivery')) intent = 'DELIVERY_PROGRESS';
  else if (msg.includes('next stop') || msg.includes('next')) intent = 'NEXT_STOP';
  else if (msg.includes('trip') || msg.includes('saved')) intent = 'TRIP_SUMMARY';
  else if (msg.includes('distance') || msg.includes('km')) intent = 'DISTANCE';

  let answer = '';
  if (intent === 'DELIVERY_PROGRESS') {
    if (trips.length === 0) {
      answer = 'You have no saved trips yet. Plan and save a route to start tracking deliveries.';
    } else {
      const totalStops = trips.reduce((s, t) => s + (t.stops?.length || 0), 0);
      const delivered = trips.reduce((s, t) => s + (t.stops?.filter((x: any) => x.delivered === 1).length || 0), 0);
      answer = `You have ${trips.length} saved trip(s). ${delivered} of ${totalStops} stops are delivered. ${completed} trip(s) completed.`;
    }
  } else if (intent === 'NEXT_STOP') {
    if (!active) {
      answer = 'No active trip. Save a route and start deliveries to see your next stop.';
    } else {
      const next = (active.stops || []).find((s: any) => s.delivered !== 1);
      if (!next) answer = `Active trip "${active.name}" has all stops delivered.`;
      else answer = `Next stop on "${active.name}": ${next.label} (stop ${next.sequence_no}).`;
    }
  } else if (intent === 'TRIP_SUMMARY') {
    if (trips.length === 0) answer = 'No saved trips.';
    else answer = `You have ${trips.length} saved trip(s): ${trips.map((t) => t.name).join(', ')}.`;
  } else if (intent === 'DISTANCE') {
    if (trips.length === 0) answer = 'No saved trips with distance data.';
    else {
      const total = trips.reduce((s, t) => s + (t.distance_meters || 0), 0);
      answer = `Total distance across ${trips.length} trip(s): ${(total / 1000).toFixed(1)} km.`;
    }
  } else {
    answer = trips.length === 0
      ? 'Ask me about your delivery progress, next stop, saved trips, or distances. Save a trip first.'
      : `I can help with delivery progress, next stop, saved trips, or distances. You currently have ${trips.length} saved trip(s).`;
  }
  return { answer, intent };
}