import type { Env } from './types';
import { ensureSchema } from './db';

export interface SaveTripRequest {
  origin: { label: string; formattedAddress?: string | null; latitude?: number; longitude?: number; lat?: number; lng?: number; placeId?: string | null; state?: string | null; countryCode?: string | null };
  vehicleType?: string;
  vehicle?: string;
  roundTrip?: boolean;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  orderedStops: { visitOrder: number; inputOrder: number; location: any; legDistanceMeters: number; legDurationSeconds: number }[];
  idempotencyKey?: string;
}

function normCoord(p: any): { lat: number; lng: number } {
  return { lat: p?.latitude ?? p?.lat, lng: p?.longitude ?? p?.lng };
}

function toLocation(loc: any) {
  const c = normCoord(loc || {});
  return {
    label: loc?.label ?? '',
    formattedAddress: loc?.formattedAddress ?? null,
    latitude: c.lat,
    longitude: c.lng,
    placeId: loc?.placeId ?? null,
    state: loc?.state ?? null,
    countryCode: loc?.countryCode ?? 'IN',
  };
}

function mapStop(row: any) {
  return {
    id: row.id,
    stopSequence: row.sequence_no,
    inputOrder: row.input_order ?? row.sequence_no,
    location: {
      label: row.label,
      formattedAddress: row.formatted_address ?? null,
      latitude: row.lat,
      longitude: row.lng,
      placeId: row.place_id ?? null,
      state: row.state ?? null,
      countryCode: row.country_code ?? 'IN',
    },
    legDistanceMeters: row.distance_from_prev_meters ?? 0,
    legDurationSeconds: row.duration_from_prev_seconds ?? 0,
    deliveryStatus: row.delivered === 1 ? 'DELIVERED' : 'PENDING',
    deliveredAt: row.delivered_at ?? null,
  };
}

function mapTrip(t: any, stops: any[]) {
  const mappedStops = stops.map(mapStop);
  const deliveredCount = mappedStops.filter((s) => s.deliveryStatus === 'DELIVERED').length;
  return {
    id: t.id,
    status: t.status,
    vehicleType: t.vehicle,
    roundTrip: t.round_trip === 1,
    origin: {
      label: t.origin_label,
      formattedAddress: t.origin_formatted_address ?? null,
      latitude: t.origin_lat,
      longitude: t.origin_lng,
      placeId: t.origin_place_id ?? null,
      state: t.origin_state ?? null,
      countryCode: t.origin_country_code ?? 'IN',
    },
    totalDistanceMeters: t.distance_meters,
    totalDurationSeconds: t.duration_seconds,
    stopCount: mappedStops.length,
    deliveredStopCount: deliveredCount,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    completedAt: t.status === 'COMPLETED' ? t.updated_at : null,
    stops: mappedStops,
  };
}

export async function listTripsRaw(env: Env, userId: number) {
  await ensureSchema(env.DB);
  const trips = await env.DB.prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY created_at DESC').bind(userId).all();
  const out: any[] = [];
  for (const t of (trips.results || []) as any[]) {
    const stops = await env.DB.prepare('SELECT * FROM trip_stops WHERE trip_id = ? ORDER BY sequence_no').bind(t.id).all();
    out.push({ ...t, stops: stops.results || [] });
  }
  return out;
}

export async function listTrips(env: Env, userId: number) {
  const raw = await listTripsRaw(env, userId);
  return raw.map((t) => mapTrip(t, t.stops || []));
}

export async function getTrip(env: Env, userId: number, tripId: number) {
  await ensureSchema(env.DB);
  const t = await env.DB.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?').bind(tripId, userId).first();
  if (!t) return null;
  const stops = await env.DB.prepare('SELECT * FROM trip_stops WHERE trip_id = ? ORDER BY sequence_no').bind(tripId).all();
  return mapTrip(t, (stops.results || []) as any[]);
}

export async function saveTrip(env: Env, userId: number, req: SaveTripRequest) {
  await ensureSchema(env.DB);
  const origin = req.origin;
  const o = toLocation(origin);
  const oc = normCoord(origin);
  const vehicle = req.vehicleType || req.vehicle || 'CAR';
  const roundTrip = !!req.roundTrip;
  const idempotencyKey = req.idempotencyKey || null;

  // idempotency by key
  if (idempotencyKey) {
    const existing = await env.DB.prepare('SELECT id FROM trips WHERE user_id = ? AND idempotency_key = ?').bind(userId, idempotencyKey).first();
    if (existing) {
      return getTrip(env, userId, (existing as any).id);
    }
  }

  const name = `Trip ${new Date().toISOString()}`;
  const ins = await env.DB.prepare(
    `INSERT INTO trips (user_id, name, origin_label, origin_lat, origin_lng, origin_formatted_address, origin_place_id, origin_state, origin_country_code, destination_count, distance_meters, duration_seconds, fuel_liters, cost_inr, objective, vehicle, round_trip, idempotency_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    userId, name, o.label, oc.lat, oc.lng, o.formattedAddress, o.placeId, o.state, o.countryCode,
    req.orderedStops.length, req.totalDistanceMeters, req.totalDurationSeconds, 0, 0, 'MIN_DISTANCE', vehicle, roundTrip ? 1 : 0, idempotencyKey
  ).run();
  const tripId = ins.meta.last_row_id as number;

  for (const stop of req.orderedStops) {
    const sl = toLocation(stop.location);
    const sc = normCoord(stop.location);
    await env.DB.prepare(
      `INSERT INTO trip_stops (trip_id, sequence_no, input_order, label, formatted_address, place_id, state, country_code, lat, lng, distance_from_prev_meters, duration_from_prev_seconds, delivered)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    ).bind(
      tripId, stop.visitOrder, stop.inputOrder, sl.label, sl.formattedAddress, sl.placeId, sl.state, sl.countryCode, sc.lat, sc.lng, stop.legDistanceMeters, stop.legDurationSeconds
    ).run();
  }

  return getTrip(env, userId, tripId);
}

export async function updateStopDelivery(env: Env, userId: number, tripId: number, stopId: number, delivered: boolean) {
  await ensureSchema(env.DB);
  const trip = await env.DB.prepare('SELECT id FROM trips WHERE id = ? AND user_id = ?').bind(tripId, userId).first();
  if (!trip) return null;
  await env.DB.prepare('UPDATE trip_stops SET delivered = ?, delivered_at = ? WHERE id = ? AND trip_id = ?')
    .bind(delivered ? 1 : 0, delivered ? new Date().toISOString() : null, stopId, tripId).run();
  // update trip status if all delivered
  const stops = await env.DB.prepare('SELECT delivered FROM trip_stops WHERE trip_id = ?').bind(tripId).all();
  const allDone = (stops.results || []).length > 0 && (stops.results || []).every((s: any) => s.delivered === 1);
  if (allDone) {
    await env.DB.prepare("UPDATE trips SET status = 'COMPLETED', updated_at = datetime('now') WHERE id = ?").bind(tripId).run();
  } else {
    await env.DB.prepare("UPDATE trips SET status = 'ACTIVE', updated_at = datetime('now') WHERE id = ?").bind(tripId).run();
  }
  return getTrip(env, userId, tripId);
}