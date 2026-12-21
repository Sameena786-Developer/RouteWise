import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './types';
import { ensureSchema, getDb } from './db';
import { hashPassword, verifyPassword, createToken, verifyToken, getUserFromRequest, buildCookie, clearCookie } from './auth';
import { geocode as geocodeFn, optimize as optimizeFn } from './optimize';
import { listTrips, getTrip, saveTrip, updateStopDelivery } from './trips';
import { answerAssistant } from './assistant';

const app = new Hono<{ Bindings: Env }>();

app.use('*', async (c, next) => {
  await ensureSchema(c.env.DB);
  await next();
});

app.use('/api/*', cors({
  origin: (origin) => origin || '*',
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
}));

function json(c: any, data: any, status = 200) {
  return c.json({ success: true, data }, status);
}
function err(c: any, message: string, status = 400, code = 'ERROR') {
  return c.json({ success: false, error: { message, code } }, status);
}

app.get('/api/v1/health', async (c) => {
  let dbStatus = 'UP';
  try {
    await c.env.DB.prepare('SELECT 1').first();
  } catch {
    dbStatus = 'DOWN';
  }
  return json(c, { status: 'UP', database: { status: dbStatus, name: 'D1' } });
});

// Auth
app.post('/api/v1/auth/register', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  if (!email || !password || password.length < 6) return err(c, 'Invalid email or password (min 6 chars)', 400, 'VALIDATION_ERROR');
  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) return err(c, 'Email already registered', 409, 'CONFLICT');
  const hash = await hashPassword(password);
  const ins = await c.env.DB.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').bind(email, hash).run();
  const userId = ins.meta.last_row_id as number;
  const token = await createToken(c.env, userId, email);
  c.header('Set-Cookie', buildCookie(token, true));
  return json(c, { user: { id: userId, email } });
});

app.post('/api/v1/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  const row: any = await c.env.DB.prepare('SELECT id, email, password_hash FROM users WHERE email = ?').bind(email).first();
  if (!row) return err(c, 'Invalid credentials', 401, 'UNAUTHORIZED');
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) return err(c, 'Invalid credentials', 401, 'UNAUTHORIZED');
  const token = await createToken(c.env, row.id, row.email);
  c.header('Set-Cookie', buildCookie(token, true));
  return json(c, { user: { id: row.id, email: row.email } });
});

app.post('/api/v1/auth/logout', async (c) => {
  c.header('Set-Cookie', clearCookie());
  return json(c, { loggedOut: true });
});

app.get('/api/v1/users/me', async (c) => {
  const u = await getUserFromRequest(c.env, c.req.raw);
  if (!u) return err(c, 'Unauthorized', 401, 'UNAUTHORIZED');
  const row: any = await c.env.DB.prepare('SELECT id, email FROM users WHERE id = ?').bind(u.userId).first();
  if (!row) return err(c, 'User not found', 404, 'NOT_FOUND');
  return json(c, { id: row.id, email: row.email });
});

// Route config
app.get('/api/v1/routes/config', async (c) => {
  return json(c, {
    vehicles: [
      { code: 'CAR', displayName: 'Car', motorized: true, efficiencyKmPerLiter: 15 },
      { code: 'MOTORCYCLE', displayName: 'Motorcycle', motorized: true, efficiencyKmPerLiter: 45 },
      { code: 'VAN', displayName: 'Van', motorized: true, efficiencyKmPerLiter: 11 },
      { code: 'WALKING', displayName: 'Walking', motorized: false, efficiencyKmPerLiter: null },
    ],
    priorities: [
      { code: 'MIN_TIME', displayName: 'Fastest time', requiresFuel: false },
      { code: 'MIN_DISTANCE', displayName: 'Shortest distance', requiresFuel: false },
      { code: 'MIN_FUEL', displayName: 'Least fuel', requiresFuel: true },
      { code: 'MIN_COST', displayName: 'Lowest cost', requiresFuel: true },
      { code: 'BALANCED', displayName: 'Balanced', requiresFuel: false },
    ],
    fuelDefaults: { priceInrPerLiter: 102.0, carKmPerLiter: 15, motorcycleKmPerLiter: 45, vanKmPerLiter: 11, note: 'Estimates based on configurable efficiency and static fuel price.' },
    providerStatus: {
      geoapifyConfigured: false,
      geocodingFallbackActive: true,
      routingFallbackActive: true,
      llmConfigured: false,
      notices: ['GEOAPIFY_API_KEY is not configured; using OpenStreetMap Nominatim and OSRM public services.', 'GEMINI_API_KEY is not configured; using deterministic assistant.'],
    },
    limits: { minQueryLength: 2, maxDestinations: 25, exactHeldKarpMaxDestinations: 12, maxMatrixElements: 1000 },
    mapAttribution: 'Map tiles © OpenStreetMap contributors | Geocoding via OpenStreetMap Nominatim | Routing via OSRM',
  });
});

// Geocode
app.get('/api/v1/routes/geocode', async (c) => {
  const q = c.req.query('q') || '';
  if (q.length < 2) return err(c, 'Query too short', 400, 'VALIDATION_ERROR');
  const pt = await geocodeFn(q);
  if (!pt) return err(c, 'No results', 404, 'NOT_FOUND');
  return json(c, [pt]);
});

// Optimize
app.post('/api/v1/routes/optimize', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const origin = body.origin;
  const destinations = body.destinations || [];
  const vehicle = body.vehicle || 'CAR';
  const priority = body.priority || 'MIN_DISTANCE';
  if (!origin || !Array.isArray(destinations) || destinations.length === 0) return err(c, 'Invalid request', 400, 'VALIDATION_ERROR');
  if (vehicle === 'WALKING' && (priority === 'MIN_FUEL' || priority === 'MIN_COST')) return err(c, 'Fuel objective not allowed for walking', 400, 'VALIDATION_ERROR');
  const result = await optimizeFn({ origin, destinations, vehicle, priority });
  return json(c, result);
});

// Location search (geocode list)
app.get('/api/v1/locations/search', async (c) => {
  const q = c.req.query('q') || '';
  if (q.length < 2) return json(c, []);
  const pt = await geocodeFn(q);
  return json(c, pt ? [pt] : []);
});

// Trips
app.get('/api/v1/trips', async (c) => {
  const u = await getUserFromRequest(c.env, c.req.raw);
  if (!u) return err(c, 'Unauthorized', 401, 'UNAUTHORIZED');
  const trips = await listTrips(c.env, u.userId);
  return json(c, trips);
});

app.get('/api/v1/trips/:id', async (c) => {
  const u = await getUserFromRequest(c.env, c.req.raw);
  if (!u) return err(c, 'Unauthorized', 401, 'UNAUTHORIZED');
  const trip = await getTrip(c.env, u.userId, parseInt(c.req.param('id'), 10));
  if (!trip) return err(c, 'Not found', 404, 'NOT_FOUND');
  return json(c, trip);
});

app.post('/api/v1/trips', async (c) => {
  const u = await getUserFromRequest(c.env, c.req.raw);
  if (!u) return err(c, 'Unauthorized', 401, 'UNAUTHORIZED');
  const body = await c.req.json().catch(() => ({}));
  const trip = await saveTrip(c.env, u.userId, body);
  return json(c, trip, 201);
});

app.patch('/api/v1/trips/:id/stops/:stopId', async (c) => {
  const u = await getUserFromRequest(c.env, c.req.raw);
  if (!u) return err(c, 'Unauthorized', 401, 'UNAUTHORIZED');
  const body = await c.req.json().catch(() => ({}));
  const trip = await updateStopDelivery(c.env, u.userId, parseInt(c.req.param('id'), 10), parseInt(c.req.param('stopId'), 10), !!body.delivered);
  if (!trip) return err(c, 'Not found', 404, 'NOT_FOUND');
  return json(c, trip);
});

// Assistant
app.post('/api/v1/assistant', async (c) => {
  const u = await getUserFromRequest(c.env, c.req.raw);
  if (!u) return err(c, 'Unauthorized', 401, 'UNAUTHORIZED');
  const body = await c.req.json().catch(() => ({}));
  const result = await answerAssistant(c.env, u.userId, body.message || '');
  return json(c, result);
});

// Static assets fallback
app.all('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
