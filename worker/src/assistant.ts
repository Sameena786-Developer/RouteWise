import type { Env } from './types';
import { listTripsRaw } from './trips';

export async function answerAssistant(env: Env, userId: number, message: string): Promise<any> {
  const trips: any[] = await listTripsRaw(env, userId);
  const msg = (message || '').toLowerCase();
  const active = trips.find((t) => t.status === 'ACTIVE');
  const completed = trips.filter((t) => t.status === 'COMPLETED').length;

  let intent = 'UNKNOWN';
  if (msg.includes('progress') || msg.includes('delivery')) intent = 'ACTIVE_TRIP_PROGRESS';
  else if (msg.includes('next stop') || msg.includes('next')) intent = 'NEXT_STOP';
  else if (msg.includes('status') && msg.includes('stop')) intent = 'STOP_STATUS';
  else if (msg.includes('trip') || msg.includes('saved') || msg.includes('summary')) intent = 'TRIP_SUMMARY';
  else if (msg.includes('distance') || msg.includes('km')) intent = 'TRIP_HISTORY';

  let answer = '';
  let tripId: number | null = null;
  let tripStatus: string | null = null;
  let totalStopCount: number | null = null;
  let deliveredStopCount: number | null = null;
  let pendingStopCount: number | null = null;
  let referencedStopId: number | null = null;

  if (intent === 'ACTIVE_TRIP_PROGRESS') {
    if (trips.length === 0) {
      answer = 'You have no saved trips yet. Plan and save a route to start tracking deliveries.';
    } else {
      const totalStops = trips.reduce((s, t) => s + (t.stops?.length || 0), 0);
      const delivered = trips.reduce((s, t) => s + ((t.stops || []).filter((x: any) => x.delivered === 1).length || 0), 0);
      answer = `You have ${trips.length} saved trip(s). ${delivered} of ${totalStops} stops are delivered. ${completed} trip(s) completed.`;
    }
  } else if (intent === 'NEXT_STOP') {
    if (!active) {
      answer = 'No active trip. Save a route and start deliveries to see your next stop.';
    } else {
      const next = (active.stops || []).find((s: any) => s.delivered !== 1);
      tripId = active.id;
      tripStatus = active.status;
      totalStopCount = (active.stops || []).length;
      deliveredStopCount = (active.stops || []).filter((s: any) => s.delivered === 1).length;
      pendingStopCount = totalStopCount - deliveredStopCount;
      if (!next) {
        answer = `Active trip \"${active.name}\" has all stops delivered.`;
      } else {
        answer = `Next stop on \"${active.name}\": ${next.label} (stop ${next.sequence_no}).`;
        referencedStopId = next.id;
      }
    }
  } else if (intent === 'STOP_STATUS') {
    // find stop matching a name in message
    let foundTrip: any = active || trips[0];
    let foundStop: any = null;
    for (const t of trips) {
      for (const s of (t.stops || [])) {
        if (s.label && msg.includes(s.label.toLowerCase().split(' ')[0])) {
          foundTrip = t; foundStop = s; break;
        }
      }
      if (foundStop) break;
    }
    if (!foundStop) {
      answer = 'No matching stop found in your saved trips.';
    } else {
      tripId = foundTrip.id;
      tripStatus = foundTrip.status;
      totalStopCount = (foundTrip.stops || []).length;
      deliveredStopCount = (foundTrip.stops || []).filter((s: any) => s.delivered === 1).length;
      pendingStopCount = totalStopCount - deliveredStopCount;
      referencedStopId = foundStop.id;
      answer = `Stop \"${foundStop.label}\" on trip #${foundTrip.id} is ${foundStop.delivered === 1 ? 'delivered' : 'pending'}.`;
    }
  } else if (intent === 'TRIP_SUMMARY') {
    if (trips.length === 0) {
      answer = 'No saved trips.';
    } else {
      answer = `You have ${trips.length} saved trip(s): ${trips.map((t) => t.name).join(', ')}.`;
    }
  } else if (intent === 'TRIP_HISTORY') {
    if (trips.length === 0) {
      answer = 'No saved trips with distance data.';
    } else {
      const total = trips.reduce((s, t) => s + (t.distance_meters || 0), 0);
      answer = `Total distance across ${trips.length} trip(s): ${(total / 1000).toFixed(1)} km.`;
    }
  } else {
    answer = trips.length === 0
      ? 'Ask me about your delivery progress, next stop, saved trips, or distances. Save a trip first.'
      : `I can help with delivery progress, next stop, saved trips, or distances. You currently have ${trips.length} saved trip(s).`;
  }

  // For active trip progress, populate snapshot from active trip
  if (intent === 'ACTIVE_TRIP_PROGRESS' && active) {
    tripId = active.id;
    tripStatus = active.status;
    totalStopCount = (active.stops || []).length;
    deliveredStopCount = (active.stops || []).filter((s: any) => s.delivered === 1).length;
    pendingStopCount = totalStopCount - deliveredStopCount;
  }
  if (intent === 'TRIP_SUMMARY' && trips.length > 0 && trips[0]) {
    // no snapshot
  }

  return {
    answer,
    intent,
    answerSource: 'RULE_BASED',
    tripId,
    tripStatus,
    totalStopCount,
    deliveredStopCount,
    pendingStopCount,
    referencedStopId,
  };
}