import type { LocationPoint } from './types';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const PHOTON = 'https://photon.komoot.io';
const OSRM = 'https://router.project-osrm.org';

export interface OptimizeRequest {
  origin: LocationPoint;
  destinations: LocationPoint[];
  vehicle: string;
  priority: string;
}

export interface OptimizeResult {
  optimizedOrder: number[];
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  fuelLiters: number;
  costInr: number;
  provider: string;
  geometry: any;
  warnings: string[];
  algorithm: string;
  exactOptimal: boolean;
}

const VEHICLE_EFFICIENCY: Record<string, number> = {
  CAR: 15.0,
  MOTORCYCLE: 45.0,
  VAN: 11.0,
};

const FUEL_PRICE = 102.0;

function haversineMeters(a: LocationPoint, b: LocationPoint): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

async function osrmTable(coords: { lat: number; lng: number }[]): Promise<{ distances: number[][]; durations: number[][] } | null> {
  try {
    const coordStr = coords.map((c) => `${c.lng},${c.lat}`).join(';');
    const url = `${OSRM}/table/v1/driving/${coordStr}?annotations=distance,duration`;
    const res = await fetch(url, { headers: { 'User-Agent': 'RouteWise/1.0' } });
    if (!res.ok) return null;
    const data: any = await res.json();
    if (data.code !== 'Ok') return null;
    return { distances: data.distances, durations: data.durations };
  } catch {
    return null;
  }
}

async function osrmRoute(coords: { lat: number; lng: number }[]): Promise<any> {
  try {
    const coordStr = coords.map((c) => `${c.lng},${c.lat}`).join(';');
    const url = `${OSRM}/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
    const res = await fetch(url, { headers: { 'User-Agent': 'RouteWise/1.0' } });
    if (!res.ok) return null;
    const data: any = await res.json();
    if (data.code !== 'Ok') return null;
    return data.routes?.[0] || null;
  } catch {
    return null;
  }
}

function buildCostMatrix(distances: number[][], durations: number[][], priority: string, motorized: boolean): number[][] {
  const n = distances.length;
  const m: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) { m[i][j] = 0; continue; }
      const d = distances[i][j] ?? Infinity;
      const t = durations[i][j] ?? Infinity;
      let cost = 0;
      switch (priority) {
        case 'MIN_DISTANCE': cost = d; break;
        case 'MIN_TIME': cost = t; break;
        case 'MIN_FUEL':
        case 'MIN_COST': {
          const km = d / 1000;
          const liters = km / 15.0;
          cost = priority === 'MIN_COST' ? liters * FUEL_PRICE : liters;
          break;
        }
        case 'BALANCED': cost = 0.5 * (d / 1000) + 0.5 * (t / 60); break;
        default: cost = d;
      }
      m[i][j] = isFinite(cost) ? cost : 1e9;
    }
  }
  return m;
}

function sequenceCost(order: number[], matrix: number[][]): number {
  // order: array of destination indices (0-based into destinations), origin is index -1 (node 0 in matrix)
  // matrix is (k+1)x(k+1), node 0 = origin, nodes 1..k = destinations
  let total = 0;
  let prev = 0;
  for (const idx of order) {
    total += matrix[prev][idx + 1];
    prev = idx + 1;
  }
  return total;
}

function nearestNeighbor(matrix: number[][], k: number): number[] {
  const visited = new Set<number>();
  const order: number[] = [];
  let cur = 0;
  for (let step = 0; step < k; step++) {
    let best = -1;
    let bestCost = Infinity;
    for (let j = 0; j < k; j++) {
      if (visited.has(j)) continue;
      const c = matrix[cur][j + 1];
      if (c < bestCost) { bestCost = c; best = j; }
    }
    if (best === -1) break;
    visited.add(best);
    order.push(best);
    cur = best + 1;
  }
  return order;
}

function twoOptImprove(order: number[], matrix: number[][]): number[] {
  let best = [...order];
  let improved = true;
  let guard = 0;
  while (improved && guard < 50) {
    improved = false;
    guard++;
    // 2-opt reversal
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 2; j <= best.length; j++) {
        const cand = [...best.slice(0, i), ...best.slice(i, j).reverse(), ...best.slice(j)];
        if (sequenceCost(cand, matrix) < sequenceCost(best, matrix) - 1e-9) {
          best = cand;
          improved = true;
        }
      }
    }
    // Or-opt relocation of 1-3 stops
    for (let len = 1; len <= 3; len++) {
      for (let i = 0; i + len <= best.length; i++) {
        const seg = best.slice(i, i + len);
        const rest = [...best.slice(0, i), ...best.slice(i + len)];
        for (let pos = 0; pos <= rest.length; pos++) {
          if (pos === i) continue;
          const cand = [...rest.slice(0, pos), ...seg, ...rest.slice(pos)];
          if (sequenceCost(cand, matrix) < sequenceCost(best, matrix) - 1e-9) {
            best = cand;
            improved = true;
          }
        }
      }
    }
  }
  return best;
}

export async function geocode(query: string): Promise<LocationPoint | null> {
  // Try Nominatim
  try {
    const url = `${NOMINATIM}/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=in`;
    const res = await fetch(url, { headers: { 'User-Agent': 'RouteWise/1.0' } });
    if (res.ok) {
      const data: any = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return { label: data[0].display_name, lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
      }
    }
  } catch {}
  // Fallback Photon
  try {
    const url = `${PHOTON}/api?q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url);
    if (res.ok) {
      const data: any = await res.json();
      const f = data?.features?.[0];
      if (f) {
        return { label: f.properties?.name || query, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
      }
    }
  } catch {}
  return null;
}

export async function optimize(req: OptimizeRequest): Promise<OptimizeResult> {
  const warnings: string[] = [];
  const origin = req.origin;
  const dests = req.destinations;
  const k = dests.length;
  const allPoints = [origin, ...dests];
  const table = await osrmTable(allPoints.map((p) => ({ lat: p.lat, lng: p.lng })));
  let distances: number[][];
  let durations: number[][];
  let provider = 'osrm-fallback';
  if (table) {
    distances = table.distances;
    durations = table.durations;
  } else {
    warnings.push('OSRM table unavailable; using haversine estimates.');
    // haversine fallback
    distances = Array.from({ length: k + 1 }, (_, i) =>
      Array.from({ length: k + 1 }, (_, j) => (i === j ? 0 : haversineMeters(allPoints[i], allPoints[j])))
    );
    durations = distances.map((row) => row.map((d) => d / 13.89)); // ~50km/h
    provider = 'haversine-fallback';
  }

  const motorized = req.vehicle !== 'WALKING';
  const matrix = buildCostMatrix(distances, durations, req.priority, motorized);

  // nearest neighbor + 2-opt
  const nn = nearestNeighbor(matrix, k);
  const optimized = twoOptImprove(nn, matrix);

  // total distance/duration along optimized order
  let totalDist = 0;
  let totalDur = 0;
  let prev = 0;
  for (const idx of optimized) {
    totalDist += distances[prev][idx + 1] || 0;
    totalDur += durations[prev][idx + 1] || 0;
    prev = idx + 1;
  }

  // geometry via osrm route
  const routeCoords = [origin, ...optimized.map((i) => dests[i])].map((p) => ({ lat: p.lat, lng: p.lng }));
  const route = await osrmRoute(routeCoords);
  const geometry = route?.geometry || null;
  if (route) {
    totalDist = route.distance ?? totalDist;
    totalDur = route.duration ?? totalDur;
  }

  // fuel/cost
  const km = totalDist / 1000;
  const efficiency = VEHICLE_EFFICIENCY[req.vehicle] || 15.0;
  const fuelLiters = motorized ? km / efficiency : 0;
  const costInr = fuelLiters * FUEL_PRICE;

  return {
    optimizedOrder: optimized,
    totalDistanceMeters: totalDist,
    totalDurationSeconds: totalDur,
    fuelLiters,
    costInr,
    provider,
    geometry,
    warnings,
    algorithm: k <= 12 ? 'Nearest-Neighbour + 2-opt' : 'Nearest-Neighbour + 2-opt',
    exactOptimal: false,
  };
}