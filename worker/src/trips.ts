import type { Env } from './types';
import { ensureSchema } from './db';

export interface SaveTripRequest {
  name?: string;
  origin: { label: string; lat: number; lng: number };
  destinations: { label: string; lat: number; lng: number }[];
  vehicle: string;
  objective: string;
  distanceMeters: number;
  durationSeconds: number;
  fuelLiters: number;
  costInr: number;
  optimizedOrder: number[];
  legDistances?: number[];
  legDurations?: number[];
  idempotencyKey?: string;
}

export async function listTrips(env: Env, userId: number) {
  await ensureSchema(env.DB);
  const trips = await env.DB.prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY created_at DESC').bind(userId).all();
  const out: any[] = [];
  for (const t of (trips.results || []) as any[]) {
    const stops = await env.DB.prepare('SELECT * FROM trip_stops WHERE trip_id = ? ORDER BY sequence_no').bind(t.id).all();
    out.push({ ...t, stops: stops.results || [] });
  }
  return out;
}

export async function getTrip(env: Env, userId: number, tripId: number) {
  await ensureSchema(env.DB);
  const t = await env.DB.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?').bind(tripId, userId).first();
  if (!t) return null;
  const stops = await env.DB.prepare('SELECT * FROM trip_stops WHERE trip_id = ? ORDER BY sequence_no').bind(tripId).all();
  return { ...t, stops: stops.results || [] };
}

export async function saveTrip(env: Env, userId: number, req: SaveTripRequest) {
  await ensureSchema(env.DB);
  // idempotency
  if (req.idempotencyKey) {
    const existing = await env.DB.prepare('SELECT id FROM trips WHERE user_id = ? AND idempotency_key = ?').bind(userId, req.idempotencyKey).first();
    if (existing) {
      return getTrip(env, userId, (existing as any).id);
    }
  }
  const name = req.name || `Trip ${new Date().toISOString()}`;
  const ins = await env.DB.prepare(
    `INSERT INTO trips (user_id, name, origin_label, origin_lat, origin_lng, destination_count, distance_meters, duration_seconds, fuel_liters, cost_inr, objective, vehicle, idempotency_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    userId, name, req.origin.label, req.origin.lat, req.origin.lng, req.destinations.length,
    req.distanceMeters, req.durationSeconds, req.fuelLiters, req.costInr, req.objective, req.vehicle, req.idempotencyKey || null
  ).run();
  const tripId = ins.meta.last_row_id;
  // insert stops: origin as sequence 0? We'll store destinations in optimized order
  const orderedDests = req.optimizedOrder.map((i) => req.destinations[i]);
  let prevLat = req.origin.lat, prevLng = req.origin.lng;
  for (let i = 0; i < orderedDests.length; i++) {
    const d = orderedDests[i];
    const dist = req.legDistances?.[i] ?? 0;
    const dur = req.legDurations?.[i] ?? 0;
    await env.DB.prepare(
      `INSERT INTO trip_stops (trip_id, sequence_no, label, lat, lng, distance_from_prev_meters, duration_from_prev_seconds, delivered)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    ).bind(tripId, i + 1, d.label, d.lat, d.lng, dist, dur).run();
    prevLat = d.lat; prevLng = d.lng;
  }
  return getTrip(env, userId, tripId as number);
}

export async function updateStopDelivery(env: Env, userId: number, tripId: number, stopId: number, delivered: boolean) {
  await ensureSchema(env.DB);
  const trip = await env.DB.prepare('SELECT id FROM trips WHERE id = ? AND user_id = ?').bind(tripId, userId).first();
  if (!trip) return null;
  await env.DB.prepare('UPDATE trip_stops SET delivered = ?, delivered_at = ? WHERE id = ? AND trip_id = ?')
    .bind(delivered ? 1 : 0, delivered ? new Date().toISOString() : null, stopId, tripId).run();
  // update trip status if all delivered
  const stops = await env.DB.prepare('SELECT delivered FROM trip_stops WHERE trip_id = ?').bind(tripId).all();
  const allDone = (stops.results || []).every((s: any) => s.delivered === 1);
  if (allDone && (stops.results || []).length > 0) {
    await env.DB.prepare("UPDATE trips SET status = 'COMPLETED', updated_at = datetime('now') WHERE id = ?").bind(tripId).run();
  } else {
    await env.DB.prepare("UPDATE trips SET status = 'ACTIVE', updated_at = datetime('now') WHERE id = ?").bind(tripId).run();
  }
  return getTrip(env, userId, tripId);
}