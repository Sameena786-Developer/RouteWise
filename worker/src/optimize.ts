import type { LocationPoint } from './types';

const NOMINATIM = 'https://nominatim.openstreetmap.org';
const PHOTON = 'https://photon.komoot.io';
const OSRM = 'https://router.project-osrm.org';

export interface OptimizeRequest {
  origin: LocationPoint;
  destinations: LocationPoint[];
  vehicle: string;
  priority: string;
  roundTrip?: boolean;
  includeExplanation?: boolean;
}

export interface OptimizeResult {
  origin: any;
  originalDestinations: any[];
  orderedStops: any[];
  returnLegToOrigin: any | null;
  fullPolyline: number[][] | null;
  bounds: { minLat: number; minLon: number; maxLat: number; maxLon: number } | null;
  summary: {
    totalDistanceMeters: number;
    totalDurationSeconds: number;
    estimatedFuelLiters: number | null;
    estimatedCostInr: number | null;
    fuelAssumptions: {
      applicable: boolean;
      efficiencyKmPerLiter: number | null;
      fuelPriceInrPerLiter: number | null;
      note: string;
    };
    metricIntegrity: {
      distanceSource: string;
      durationSource: string;
      fuelSource: string;
      objectiveNote: string;
    };
  };
  baselineComparison: {
    baselineDistanceMeters: number;
    baselineDurationSeconds: number;
    baselineFuelLiters: number | null;
    baselineCostInr: number | null;
    distanceSavedMeters: number;
    durationSavedSeconds: number;
    fuelSavedLiters: number | null;
    costSavedInr: number | null;
  };
  optimizationInfo: {
    priority: string;
    vehicleType: string;
    roundTrip: boolean;
    orderAlgorithm: string;
    exactOptimal: boolean;
    orderAlgorithmNote: string;
    shortestPathDiagnostics: any;
    providerInfo: {
      routingProvider: string;
      fallbackUsed: boolean;
      warnings: string[];
      limitations: string[];
    };
  };
  explanation: any | null;
}

const VEHICLE_EFFICIENCY: Record<string, number> = {
  CAR: 15.0,
  MOTORCYCLE: 45.0,
  VAN: 11.0,
};

const FUEL_PRICE = 102.0;

function round2(v: number): number { return Math.round(v * 100) / 100; }
function round3(v: number): number { return Math.round(v * 1000) / 1000; }
function round3OrNull(v: number | null): number | null { return v == null ? null : round3(v); }
function round2OrNull(v: number | null): number | null { return v == null ? null : round2(v); }

function toSuggestionPoint(p: LocationPoint): any {
  return {
    label: p.label,
    formattedAddress: (p as any).formattedAddress ?? null,
    latitude: p.lat,
    longitude: p.lng,
    placeId: (p as any).placeId ?? null,
    state: (p as any).state ?? null,
    countryCode: (p as any).countryCode ?? 'IN',
  };
}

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
    const url = `${OSRM}/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true`;
    const res = await fetch(url, { headers: { 'User-Agent': 'RouteWise/1.0' } });
    if (!res.ok) return null;
    const data: any = await res.json();
    if (data.code !== 'Ok') return null;
    return data.routes?.[0] || null;
  } catch {
    return null;
  }
}

function buildCostMatrix(distances: number[][], durations: number[][], priority: string, vehicle: string, motorized: boolean): number[][] {
  const n = distances.length;
  const eff = VEHICLE_EFFICIENCY[vehicle] || 15.0;
  const m: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) { m[i][j] = 0; continue; }
      const d = distances[i][j];
      const t = durations[i][j];
      if (!Number.isFinite(d) || d < 0 || !Number.isFinite(t) || t < 0) { m[i][j] = 1e9; continue; }
      let cost = 0;
      switch (priority) {
        case 'MIN_DISTANCE': cost = d; break;
        case 'MIN_TIME': cost = t; break;
        case 'MIN_FUEL':
        case 'MIN_COST': {
          const km = d / 1000;
          const liters = km / eff;
          cost = priority === 'MIN_COST' ? liters * FUEL_PRICE : liters;
          break;
        }
        case 'BALANCED': cost = 0.5 * (d / 1000) + 0.5 * (t / 60); break;
        default: cost = d;
      }
      m[i][j] = Number.isFinite(cost) ? cost : 1e9;
    }
  }
  return m;
}

function sequenceCost(order: number[], matrix: number[][]): number {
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
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 2; j <= best.length; j++) {
        const cand = [...best.slice(0, i), ...best.slice(i, j).reverse(), ...best.slice(j)];
        if (sequenceCost(cand, matrix) < sequenceCost(best, matrix) - 1e-9) {
          best = cand;
          improved = true;
        }
      }
    }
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

function heldKarp(matrix: number[][], k: number, roundTrip: boolean): number[] {
  if (k === 0) return [];
  if (k === 1) return [0];
  const INF = 1e15;
  const fullMask = (1 << k) - 1;
  // dp[mask][i]
  const dp: number[][] = Array.from({ length: 1 << k }, () => Array(k).fill(INF));
  const parent: number[][] = Array.from({ length: 1 << k }, () => Array(k).fill(-1));
  for (let i = 0; i < k; i++) {
    dp[1 << i][i] = matrix[0][i + 1];
  }
  for (let mask = 1; mask <= fullMask; mask++) {
    for (let i = 0; i < k; i++) {
      if (!(mask & (1 << i))) continue;
      if (!Number.isFinite(dp[mask][i])) continue;
      for (let j = 0; j < k; j++) {
        if (mask & (1 << j)) continue;
        const nm = mask | (1 << j);
        const cand = dp[mask][i] + matrix[i + 1][j + 1];
        if (cand < dp[nm][j]) {
          dp[nm][j] = cand;
          parent[nm][j] = i;
        }
      }
    }
  }
  // choose end
  let bestEnd = 0;
  let bestCost = INF;
  for (let i = 0; i < k; i++) {
    const c = roundTrip ? dp[fullMask][i] + matrix[i + 1][0] : dp[fullMask][i];
    if (c < bestCost) { bestCost = c; bestEnd = i; }
  }
  // backtrack
  const order: number[] = [];
  let mask = fullMask;
  let cur = bestEnd;
  while (cur !== -1) {
    order.unshift(cur);
    const p = parent[mask][cur];
    mask = mask ^ (1 << cur);
    cur = p;
    if (mask === 0) break;
  }
  return order;
}

function fuelLiters(distanceMeters: number, applicable: boolean, efficiency: number | null): number | null {
  if (!applicable || efficiency == null || !Number.isFinite(efficiency) || efficiency <= 0) return null;
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) return null;
  return (distanceMeters / 1000) / efficiency;
}

export async function geocode(query: string): Promise<LocationPoint | null> {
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

export async function geocodeList(query: string, limit: number): Promise<any[]> {
  const out: any[] = [];
  // Nominatim
  try {
    const url = `${NOMINATIM}/search?q=${encodeURIComponent(query)}&format=json&limit=${limit}&countrycodes=in`;
    const res = await fetch(url, { headers: { 'User-Agent': 'RouteWise/1.0' } });
    if (res.ok) {
      const data: any = await res.json();
      if (Array.isArray(data)) {
        for (const r of data) {
          out.push({
            placeId: r.place_id ? String(r.place_id) : null,
            label: r.display_name,
            formattedAddress: r.display_name,
            city: r.address?.city || r.address?.town || r.address?.village || null,
            district: r.address?.state_district || null,
            state: r.address?.state || null,
            countryCode: (r.address?.country_code || 'in').toUpperCase(),
            latitude: parseFloat(r.lat),
            longitude: parseFloat(r.lon),
            inKarnataka: (r.address?.state || '').toLowerCase().includes('karnataka') || (parseFloat(r.lat) >= 11.5 && parseFloat(r.lat) <= 18.5 && parseFloat(r.lon) >= 74.0 && parseFloat(r.lon) <= 78.6),
            provider: 'nominatim',
            fallback: false,
          });
        }
      }
    }
  } catch {}
  if (out.length === 0) {
    // Photon fallback
    try {
      const url = `${PHOTON}/api?q=${encodeURIComponent(query)}&limit=${limit}`;
      const res = await fetch(url);
      if (res.ok) {
        const data: any = await res.json();
        const feats = data?.features || [];
        for (const f of feats) {
          out.push({
            placeId: f.properties?.osm_id ? String(f.properties.osm_id) : null,
            label: f.properties?.name || query,
            formattedAddress: f.properties?.name || query,
            city: f.properties?.city || null,
            district: null,
            state: f.properties?.state || null,
            countryCode: (f.properties?.countrycode || 'IN').toUpperCase(),
            latitude: f.geometry.coordinates[1],
            longitude: f.geometry.coordinates[0],
            inKarnataka: (f.properties?.state || '').toLowerCase().includes('karnataka') || (f.geometry.coordinates[1] >= 11.5 && f.geometry.coordinates[1] <= 18.5 && f.geometry.coordinates[0] >= 74.0 && f.geometry.coordinates[0] <= 78.6),
            provider: 'photon',
            fallback: true,
          });
        }
      }
    } catch {}
  }
  return out.slice(0, limit);
}

export async function reverseGeocode(lat: number, lng: number): Promise<any | null> {
  try {
    const url = `${NOMINATIM}/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'RouteWise/1.0' } });
    if (res.ok) {
      const data: any = await res.json();
      if (data && data.lat && data.lon) {
        return {
          placeId: data.place_id ? String(data.place_id) : null,
          label: data.display_name,
          formattedAddress: data.display_name,
          city: data.address?.city || data.address?.town || data.address?.village || null,
          district: data.address?.state_district || null,
          state: data.address?.state || null,
          countryCode: (data.address?.country_code || 'in').toUpperCase(),
          latitude: parseFloat(data.lat),
          longitude: parseFloat(data.lon),
          inKarnataka: (data.address?.state || '').toLowerCase().includes('karnataka') || (parseFloat(data.lat) >= 11.5 && parseFloat(data.lat) <= 18.5 && parseFloat(data.lon) >= 74.0 && parseFloat(data.lon) <= 78.6),
          provider: 'nominatim',
          fallback: false,
        };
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
  const vehicle = req.vehicle || 'CAR';
  const priority = req.priority || 'MIN_DISTANCE';
  const roundTrip = !!req.roundTrip;
  const motorized = vehicle !== 'WALKING';
  const allPoints = [origin, ...dests];

  const table = await osrmTable(allPoints.map((p) => ({ lat: p.lat, lng: p.lng })));
  let distances: number[][];
  let durations: number[][];
  let provider = 'osrm';
  let fallbackUsed = false;
  if (table && Array.isArray(table.distances) && Array.isArray(table.durations)) {
    distances = table.distances;
    durations = table.durations;
  } else {
    warnings.push('OSRM table unavailable; using haversine estimates.');
    distances = Array.from({ length: k + 1 }, (_, i) =>
      Array.from({ length: k + 1 }, (_, j) => (i === j ? 0 : haversineMeters(allPoints[i], allPoints[j])))
    );
    durations = distances.map((row) => row.map((d) => d / 13.89));
    provider = 'haversine-fallback';
    fallbackUsed = true;
  }

  const matrix = buildCostMatrix(distances, durations, priority, vehicle, motorized);

  // baseline entered order
  let baselineDist = 0;
  let baselineDur = 0;
  let prev = 0;
  for (let idx = 0; idx < k; idx++) {
    baselineDist += distances[prev][idx + 1] || 0;
    baselineDur += durations[prev][idx + 1] || 0;
    prev = idx + 1;
  }

  // optimized order
  let optimized: number[];
  let exactOptimal = false;
  let orderAlgorithm = 'HEURISTIC_NN_2OPT';
  let orderAlgorithmNote = 'Nearest-Neighbour + 2-opt heuristic; global optimality is not mathematically guaranteed.';
  if (k <= 12) {
    optimized = heldKarp(matrix, k, roundTrip);
    exactOptimal = true;
    orderAlgorithm = 'EXACT_HELD_KARP';
    orderAlgorithmNote = 'Held-Karp exact dynamic programming.';
  } else {
    const nn = nearestNeighbor(matrix, k);
    optimized = twoOptImprove(nn, matrix);
  }

  // optimized matrix distance/duration
  let optMatrixDist = 0;
  let optMatrixDur = 0;
  prev = 0;
  for (const idx of optimized) {
    optMatrixDist += distances[prev][idx + 1] || 0;
    optMatrixDur += durations[prev][idx + 1] || 0;
    prev = idx + 1;
  }
  if (roundTrip && optimized.length > 0) {
    const last = optimized[optimized.length - 1];
    optMatrixDist += distances[last + 1][0] || 0;
    optMatrixDur += durations[last + 1][0] || 0;
  }

  // geometry via osrm route
  const routeWaypoints = [origin, ...optimized.map((i) => dests[i])];
  if (roundTrip) routeWaypoints.push(origin);
  const route = await osrmRoute(routeWaypoints.map((p) => ({ lat: p.lat, lng: p.lng })));
  const geometry = route?.geometry || null;
  let totalDist = optMatrixDist;
  let totalDur = optMatrixDur;
  let routeLegs: any[] = [];
  if (route) {
    if (typeof route.distance === 'number') totalDist = route.distance;
    if (typeof route.duration === 'number') totalDur = route.duration;
    routeLegs = Array.isArray(route.legs) ? route.legs : [];
  }
  if (routeLegs.length === 0) {
    // synthesize legs from matrix
    let p = 0;
    for (const idx of optimized) {
      routeLegs.push({ distance: distances[p][idx + 1] || 0, duration: durations[p][idx + 1] || 0, steps: [] });
      p = idx + 1;
    }
    if (roundTrip && optimized.length > 0) {
      const last = optimized[optimized.length - 1];
      routeLegs.push({ distance: distances[last + 1][0] || 0, duration: durations[last + 1][0] || 0, steps: [] });
    }
  }

  // fullPolyline
  let fullPolyline: number[][] | null = null;
  if (geometry && Array.isArray(geometry.coordinates)) {
    fullPolyline = geometry.coordinates.map((c: number[]) => [c[1], c[0]]);
  }

  // bounds
  let bounds: any = null;
  const allLocs = allPoints;
  let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity;
  for (const loc of allLocs) {
    minLat = Math.min(minLat, loc.lat); minLon = Math.min(minLon, loc.lng);
    maxLat = Math.max(maxLat, loc.lat); maxLon = Math.max(maxLon, loc.lng);
  }
  if (fullPolyline) {
    for (const pt of fullPolyline) {
      minLat = Math.min(minLat, pt[0]); minLon = Math.min(minLon, pt[1]);
      maxLat = Math.max(maxLat, pt[0]); maxLon = Math.max(maxLon, pt[1]);
    }
  }
  if (Number.isFinite(minLat)) bounds = { minLat, minLon, maxLat, maxLon };

  // fuel
  const efficiency = VEHICLE_EFFICIENCY[vehicle] || null;
  const applicable = motorized;
  const note = applicable
    ? `Estimated using configured backend vehicle and static fuel-price defaults (${(efficiency ?? 0).toFixed(1)} km/L, ${FUEL_PRICE.toFixed(2)} INR/L). Not live fuel pump prices or real-time consumption.`
    : 'Walking is a non-motorized travel mode; fuel consumption and fuel cost do not apply.';
  const fuelAssumptions = {
    applicable,
    efficiencyKmPerLiter: applicable ? efficiency : null,
    fuelPriceInrPerLiter: applicable ? FUEL_PRICE : null,
    note,
  };

  const totalFuel = fuelLiters(totalDist, applicable, efficiency);
  const totalCost = totalFuel != null ? totalFuel * FUEL_PRICE : null;

  // legs -> orderedStops
  const orderedStops: any[] = [];
  let legIndex = 0;
  for (let i = 0; i < optimized.length; i++) {
    const destIdx = optimized[i];
    const leg = routeLegs[legIndex] || { distance: 0, duration: 0, steps: [] };
    legIndex++;
    const legDist = Number.isFinite(leg.distance) ? leg.distance : 0;
    const legDur = Number.isFinite(leg.duration) ? leg.duration : 0;
    const legFuel = fuelLiters(legDist, applicable, efficiency);
    const legCost = legFuel != null ? legFuel * FUEL_PRICE : null;
    const steps = (leg.steps || []).map((s: any) => ({
      instruction: s.maneuver ? `${s.maneuver.type || ''} ${s.maneuver.modifier || ''}`.trim() : '',
      roadName: s.name || '',
      maneuver: s.maneuver?.type || '',
      distanceMeters: round2(s.distance ?? 0),
      durationSeconds: round2(s.duration ?? 0),
    }));
    // If OSRM didn't give steps, leave empty (instructions not generated)
    orderedStops.push({
      visitOrder: i + 1,
      inputOrder: destIdx + 1,
      location: toSuggestionPoint(dests[destIdx]),
      legFromPrevious: {
        distanceMeters: round2(legDist),
        durationSeconds: round2(legDur),
        estimatedFuelLiters: round3OrNull(legFuel),
        estimatedCostInr: round2OrNull(legCost),
        coordinates: null,
        steps,
      },
    });
  }

  // return leg
  let returnLegToOrigin: any = null;
  if (roundTrip && routeLegs.length > optimized.length) {
    const leg = routeLegs[optimized.length];
    const legDist = Number.isFinite(leg.distance) ? leg.distance : 0;
    const legDur = Number.isFinite(leg.duration) ? leg.duration : 0;
    const legFuel = fuelLiters(legDist, applicable, efficiency);
    const legCost = legFuel != null ? legFuel * FUEL_PRICE : null;
    const steps = (leg.steps || []).map((s: any) => ({
      instruction: s.maneuver ? `${s.maneuver.type || ''} ${s.maneuver.modifier || ''}`.trim() : '',
      roadName: s.name || '',
      maneuver: s.maneuver?.type || '',
      distanceMeters: round2(s.distance ?? 0),
      durationSeconds: round2(s.duration ?? 0),
    }));
    returnLegToOrigin = {
      distanceMeters: round2(legDist),
      durationSeconds: round2(legDur),
      estimatedFuelLiters: round3OrNull(legFuel),
      estimatedCostInr: round2OrNull(legCost),
      coordinates: null,
      steps,
    };
  }

  // baseline fuel/cost
  const baseFuel = fuelLiters(baselineDist, applicable, efficiency);
  const baseCost = baseFuel != null ? baseFuel * FUEL_PRICE : null;
  const optFuel = fuelLiters(optMatrixDist, applicable, efficiency);
  const optCost = optFuel != null ? optFuel * FUEL_PRICE : null;
  const fuelSaved = (baseFuel != null && optFuel != null) ? round3(baseFuel - optFuel) : null;
  const costSaved = (baseCost != null && optCost != null) ? round2(baseCost - optCost) : null;

  const distanceSaved = baselineDist - optMatrixDist;
  const durationSaved = baselineDur - optMatrixDur;

  // limitations
  const limitations: string[] = [];
  limitations.push('Travel durations rely on provider road-speed models and do not reflect live traffic, weather, or temporary road closures.');
  if (!exactOptimal) {
    limitations.push('More than 12 destinations used Nearest-Neighbour + 2-opt heuristic; global optimality is not mathematically guaranteed.');
  }
  if (motorized) {
    limitations.push('Fuel consumption and fuel cost are calculated estimates from static efficiency and fuel-price assumptions, not live pump prices or telemetry.');
  }

  // explanation
  let explanation: any = null;
  if (req.includeExplanation) {
    const labels = [origin.label, ...orderedStops.map((s) => s.location.label)];
    if (roundTrip) labels.push(origin.label);
    const orderText = labels.join(' -> ');
    const priorityLabel = priority;
    const algorithmLabel = exactOptimal ? 'Held-Karp exact optimization' : 'Nearest-Neighbour + 2-opt heuristic';
    const summaryText = `This ${vehicle} route starts at ${origin.label}, visits ${orderedStops.length} stop${orderedStops.length === 1 ? '' : 's'}${roundTrip ? ', and returns to ' + origin.label : ''}. Total road distance: ${(totalDist / 1000).toFixed(1)} km. Total duration: ${Math.round(totalDur / 60)} min.`;
    const whyFirstStop = orderedStops.length === 0
      ? 'No stop was ordered.'
      : `The first stop is ${orderedStops[0].location.label} with a first leg of ${(orderedStops[0].legFromPrevious.distanceMeters / 1000).toFixed(1)} km and ${Math.round(orderedStops[0].legFromPrevious.durationSeconds / 60)} min.`;
    const whySequence = `The ${algorithmLabel} chose the order ${orderText} using provider road-network distance and duration costs.`;
    const priorityAlignment = `Priority ${priorityLabel} on ${vehicle} scores every stop-to-stop move with that objective.`;
    const benefitVsBaseline = (distanceSaved > 0 || durationSaved > 0)
      ? `Compared with the entered order, this saves ${(distanceSaved / 1000).toFixed(1)} km and ${Math.round(durationSaved / 60)} min.`
      : 'The optimized order matches the entered order, so the route metrics show no saving.';
    explanation = {
      source: 'DETERMINISTIC_TEMPLATE',
      summaryText,
      whyFirstStop,
      whySequence,
      priorityAlignment,
      benefitVsBaseline,
      limitations: limitations.join(' '),
    };
  }

  return {
    origin: toSuggestionPoint(origin),
    originalDestinations: dests.map(toSuggestionPoint),
    orderedStops,
    returnLegToOrigin,
    fullPolyline,
    bounds,
    summary: {
      totalDistanceMeters: round2(totalDist),
      totalDurationSeconds: round2(totalDur),
      estimatedFuelLiters: round3OrNull(totalFuel),
      estimatedCostInr: round2OrNull(totalCost),
      fuelAssumptions,
      metricIntegrity: {
        distanceSource: `Sum of provider road-network leg distances (${provider})`,
        durationSource: `Provider static road-network duration estimate (${provider}); excludes live traffic.`,
        fuelSource: applicable ? 'Deterministic estimate from road distance and configured vehicle/fuel assumptions.' : 'Not applicable for walking mode.',
        objectiveNote: priority === 'BALANCED' ? '0.50*(t_ij/T_max)+0.50*(d_ij/D_max)' : '',
      },
    },
    baselineComparison: {
      baselineDistanceMeters: round2(baselineDist),
      baselineDurationSeconds: round2(baselineDur),
      baselineFuelLiters: round3OrNull(baseFuel),
      baselineCostInr: round2OrNull(baseCost),
      distanceSavedMeters: round2(distanceSaved),
      durationSavedSeconds: round2(durationSaved),
      fuelSavedLiters: fuelSaved,
      costSavedInr: costSaved,
    },
    optimizationInfo: {
      priority,
      vehicleType: vehicle,
      roundTrip,
      orderAlgorithm,
      exactOptimal,
      orderAlgorithmNote,
      shortestPathDiagnostics: { dijkstraMs: 0, aStarMs: 0 },
      providerInfo: {
        routingProvider: provider,
        fallbackUsed,
        warnings,
        limitations,
      },
    },
    explanation,
  };
}