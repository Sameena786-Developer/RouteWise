export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET?: string;
}

export interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface TripRow {
  id: number;
  user_id: number;
  name: string;
  origin_label: string;
  origin_lat: number;
  origin_lng: number;
  destination_count: number;
  distance_meters: number;
  duration_seconds: number;
  fuel_liters: number;
  cost_inr: number;
  objective: string;
  vehicle: string;
  status: string;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface TripStopRow {
  id: number;
  trip_id: number;
  sequence_no: number;
  label: string;
  lat: number;
  lng: number;
  distance_from_prev_meters: number;
  duration_from_prev_seconds: number;
  delivered: number;
  delivered_at: string | null;
}

export interface LocationPoint {
  label: string;
  lat: number;
  lng: number;
}

export interface OptimizationPriority {
  code: string;
  displayName: string;
  requiresFuel: boolean;
}

export interface VehicleOption {
  code: string;
  displayName: string;
  motorized: boolean;
  efficiencyKmPerLiter: number | null;
}