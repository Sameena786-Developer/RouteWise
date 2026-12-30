import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Loader2,
  LocateFixed,
  PlayCircle,
  Radio,
  RefreshCw,
  Route,
  TriangleAlert,
} from 'lucide-react';
import { useRouteConfig } from '../../hooks/useRouteConfig';
import { useVoiceCommand } from '../../hooks/useVoiceCommand';
import { useGeolocation } from '../../hooks/useGeolocation';
import { autocompleteLocations, reverseGeocode } from '../../services/geocoding/geocodingService';
import { buildOptimizePayload, optimizeRoute } from '../../services/routes/routeService';
import { buildSaveTripPayload, saveTrip } from '../../services/trips/tripService';
import {
  moveItem,
  resolvePriorityForVehicle,
  validatePlannerInput,
} from '../../utils/plannerValidation';
import { parsePlannerCommand } from '../../utils/parsePlannerCommand';
import { formatDistance, formatDuration } from '../../utils/formatMetrics';
import { pinLocationToReading } from '../../utils/geoCoordinates';
import { PlannerForm } from '../../components/planner/PlannerForm';
import { VoiceCommandBar } from '../../components/planner/VoiceCommandBar';
import { ResultsPanel } from '../../components/planner/ResultsPanel';
import { RouteMap } from '../../components/maps/RouteMap';
import { LiveNavigationPanel } from '../../components/planner/LiveNavigationPanel';
import '../planner/PlannerPage.css';

// Demo tour: real autocomplete and real routing calls, typed out step by step.
const DEMO_START = 'Davanagere';
const DEMO_STOPS = ['Harihar', 'Ranebennur', 'Byadgi'];
const DEMO_TOTAL_STEPS = 1 + DEMO_STOPS.length + 1;
const DEMO_TYPE_SPEED_MS = 65;

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const ERROR_GUIDANCE = {
  UNAUTHORIZED: 'Your session expired. Sign in again to plan a route.',
  VALIDATION_ERROR: 'Check the highlighted fields and try again.',
  UNROUTABLE_LOCATION:
    'One stop cannot be reached by road. Choose a nearby place or remove the stop.',
  PROVIDER_RATE_LIMITED: 'The route service is busy. Wait a moment, then try again.',
  PROVIDER_UNAVAILABLE: 'The route service is not reachable. Try again later.',
  PROVIDER_TIMEOUT: 'The route service timed out. Try again.',
  TIMEOUT: 'The request timed out. Try again.',
  NETWORK_ERROR: 'Cannot connect right now. Check your connection and try again.',
};

export function PlannerPage() {
  const navigate = useNavigate();
  const { config, status: configStatus, error: configError, retry: retryConfig } = useRouteConfig();
  const voice = useVoiceCommand({ onFinal: handleVoiceApply });
  const geo = useGeolocation();

  const [origin, setOrigin] = useState(null);
  const [destinations, setDestinations] = useState([{ id: 1, location: null, deliveryPriority: 'MEDIUM' }]);
  const [vehicleType, setVehicleType] = useState(null);
  const [priority, setPriority] = useState(null);
  const [priorityMode, setPriorityMode] = useState('BALANCED');
  const [roundTrip, setRoundTrip] = useState(false);

  const [result, setResult] = useState(null);
  const [resultStale, setResultStale] = useState(false);
  const [savingTrip, setSavingTrip] = useState(false);
  const [savedTrip, setSavedTrip] = useState(null);
  const [saveTripError, setSaveTripError] = useState(null);
  const saveKeyRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState([]);
  const [voiceMessage, setVoiceMessage] = useState('');
  const [unresolved, setUnresolved] = useState([]);
  const [ambiguous, setAmbiguous] = useState([]);
  const [gpsNote, setGpsNote] = useState('');
  const [gpsAddress, setGpsAddress] = useState('');
  const [gpsFocus, setGpsFocus] = useState({ token: 0, latitude: null, longitude: null });
  const [navigationActive, setNavigationActive] = useState(false);
  const [navigationPaused, setNavigationPaused] = useState(false);
  const [navigationMuted, setNavigationMuted] = useState(false);
  const [demo, setDemo] = useState({ status: 'idle', step: 0, total: DEMO_TOTAL_STEPS, caption: '', summary: '' });
  const [demoTyping, setDemoTyping] = useState(null);

  const initialisedRef = useRef(false);
  const nextStopIdRef = useRef(2);
  const trackFocusPendingRef = useRef(false);
  const demoAbortRef = useRef(false);

  useEffect(
    () => () => {
      demoAbortRef.current = true;
    },
    []
  );

  useEffect(() => {
    if (!config || initialisedRef.current) {
      return;
    }
    initialisedRef.current = true;
    const vehicles = config.vehicles ?? [];
    const priorities = config.priorities ?? [];
    const preferredVehicle = vehicles.find((item) => item.id === 'CAR')?.id ?? vehicles[0]?.id ?? null;
    const preferredPriority =
      priorities.find((item) => item.id === 'MIN_DISTANCE')?.id ?? priorities[0]?.id ?? null;
    setVehicleType(preferredVehicle);
    setPriority(preferredPriority);
  }, [config]);

  useEffect(() => {
    if (trackFocusPendingRef.current && geo.tracking && geo.position) {
      focusOnReading(geo.position);
      trackFocusPendingRef.current = false;
    }
  }, [geo.position, geo.tracking]);

  useEffect(() => {
    if (!navigationActive || resultStale) {
      return undefined;
    }
    const timer = setInterval(() => {
      handleOptimize();
    }, 120000);
    return () => clearInterval(timer);
  }, [navigationActive, resultStale]);

  const limits = config?.limits;

  function markStale() {
    setResultStale((prev) => prev || Boolean(result));
  }

  function handleOriginSelect(suggestion) {
    setOrigin(suggestion);
    setErrors((prev) => prev.filter((item) => item.field !== 'origin'));
    markStale();
  }

  function handleOriginClear() {
    setOrigin(null);
    markStale();
  }

  function handleDestinationSelect(id, suggestion) {
    setDestinations((prev) =>
      prev.map((stop) => (stop.id === id ? { ...stop, location: suggestion } : stop))
    );
    setErrors((prev) => prev.filter((item) => !item.field.startsWith('destination-')));
    markStale();
  }

  function handleDestinationClear(id) {
    setDestinations((prev) =>
      prev.map((stop) => (stop.id === id ? { ...stop, location: null } : stop))
    );
    markStale();
  }

  function handleAddDestination() {
    const max = limits?.maxDestinations ?? 25;
    if (destinations.length >= max) {
      return;
    }
    setDestinations((prev) => [
      ...prev,
      { id: nextStopIdRef.current++, location: null, deliveryPriority: 'MEDIUM' },
    ]);
    markStale();
  }

  function handleRemoveDestination(id) {
    setErrors((prev) => prev.filter((item) => !item.field.startsWith('destination-')));
    if (destinations.length <= 1) {
      // Keep one input row so the form stays valid, but empty the only stop.
      setDestinations((prev) =>
        prev.map((stop) => (stop.id === id ? { ...stop, location: null } : stop))
      );
      markStale();
      return;
    }
    setDestinations((prev) => prev.filter((stop) => stop.id !== id));
    markStale();
  }

  function handleMoveDestination(fromIndex, toIndex) {
    setDestinations((prev) => moveItem(prev, fromIndex, toIndex));
    markStale();
  }

  function handleVehicleChange(nextVehicle) {
    setVehicleType(nextVehicle);
    setPriority((prev) => resolvePriorityForVehicle(nextVehicle, prev, config?.priorities ?? []));
    markStale();
  }

  function handlePriorityChange(nextPriority) {
    setPriority(nextPriority);
    markStale();
  }

  function handleRoundTripChange(nextRoundTrip) {
    setRoundTrip(nextRoundTrip);
    markStale();
  }

  function handleDeliveryPriorityChange(id, nextPriority) {
    setDestinations((prev) =>
      prev.map((stop) => (stop.id === id ? { ...stop, deliveryPriority: nextPriority } : stop))
    );
    markStale();
  }

  function handlePriorityModeChange(nextMode) {
    setPriorityMode(nextMode);
    markStale();
  }

  async function handleOptimize(overrides = {}) {
    if (!config) {
      return;
    }
    const effectiveOrigin = overrides.origin !== undefined ? overrides.origin : origin;
    const effectiveDestinations =
      overrides.destinations !== undefined ? overrides.destinations : destinations;
    const effectiveVehicleType =
      overrides.vehicleType !== undefined ? overrides.vehicleType : vehicleType;
    const effectivePriority =
      overrides.priority !== undefined ? overrides.priority : priority;
    const effectiveRoundTrip =
      overrides.roundTrip !== undefined ? overrides.roundTrip : roundTrip;

    const stopLocations = effectiveDestinations.map((stop) => stop.location ?? null);
    const { valid, errors: nextErrors } = validatePlannerInput({
      origin: effectiveOrigin,
      destinations: stopLocations,
      vehicleType: effectiveVehicleType,
      priority: effectivePriority,
      limits: config.limits,
    });
    setErrors(nextErrors);
    if (!valid) {
      setStatus(result ? 'success' : 'idle');
      setError(null);
      return null;
    }

    setStatus('loading');
    setError(null);
    try {
      const payload = buildOptimizePayload({
        origin: effectiveOrigin,
        destinations: effectiveDestinations,
        vehicleType: effectiveVehicleType,
        priority: effectivePriority,
        priorityMode,
        roundTrip: effectiveRoundTrip,
      });
      const data = await optimizeRoute(payload);
      if (!data) {
        throw Object.assign(new Error('No route was returned. Try again.'), {
          code: 'EMPTY_RESPONSE',
        });
      }
      setResult(data);
      setResultStale(false);
      setStatus('success');
      setNavigationActive(false);
      setNavigationPaused(false);
      setSavedTrip(null);
      setSaveTripError(null);
      saveKeyRef.current =
        (typeof crypto !== 'undefined' && crypto.randomUUID)
          ? crypto.randomUUID()
          : String(Date.now());
      return data;
    } catch (err) {
      if (err?.status === 401) {
        navigate('/login', { replace: true, state: { from: '/planner' } });
        return null;
      }
      setStatus('error');
      setError({
        message: err?.message || 'Route optimization failed',
        code: err?.code || 'ERROR',
        details: Array.isArray(err?.details) ? err.details : [],
      });
      return null;
    }
  }

  async function handleSaveTrip() {
    if (!result || resultStale || savingTrip) {
      return;
    }
    setSavingTrip(true);
    setSaveTripError(null);
    try {
      const payload = buildSaveTripPayload(result);
      const trip = await saveTrip(payload, saveKeyRef.current);
      setSavedTrip(trip);
    } catch (err) {
      if (err?.status === 401) {
        navigate('/login', { replace: true, state: { from: '/planner' } });
        return;
      }
      setSaveTripError(err?.message || 'Could not save the trip. Try again.');
    } finally {
      setSavingTrip(false);
    }
  }

  async function resolveLocationText(text) {
    const suggestions = await autocompleteLocations(text, { limit: 4 });
    if (suggestions.length === 0) {
      return { status: 'missing' };
    }
    const best = suggestions[0];
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2);
    const bestText = `${best.label ?? ''} ${best.formattedAddress ?? ''}`.toLowerCase();
    const missingWord = words.find((word) => !bestText.includes(word));
    // If the best result omits a word the user said and other places match, ask.
    if (suggestions.length > 1 && words.length > 0 && missingWord) {
      return { status: 'ambiguous', options: suggestions.slice(0, 3) };
    }
    return { status: 'ok', location: best };
  }

  function focusOnReading(reading) {
    setGpsFocus((prev) => ({
      token: prev.token + 1,
      latitude: reading.latitude,
      longitude: reading.longitude,
    }));
  }

  async function handleShowMyLocation() {
    const reading = await geo.locate(focusOnReading);
    if (reading) {
      focusOnReading(reading);
      setGpsNote('');
      try {
        const resolved = await reverseGeocode(reading.latitude, reading.longitude, {
          timeoutMs: 12000,
        });
        setGpsAddress(
          resolved?.formattedAddress || resolved?.label || 'Current location'
        );
      } catch {
        setGpsAddress('Current location');
      }
    }
  }

  async function handleUseCurrentLocation() {
    const reading = await geo.locate(focusOnReading);
    if (!reading) {
      return;
    }
    focusOnReading(reading);
    setGpsNote('Finding the address for your location…');
    const coordinateFallback = {
      label: 'Current GPS location',
      formattedAddress: 'Current GPS location',
      latitude: reading.latitude,
      longitude: reading.longitude,
      placeId: null,
      state: null,
      countryCode: 'IN',
    };
    try {
      const resolved = await reverseGeocode(reading.latitude, reading.longitude, {
        timeoutMs: 12000,
      });
      if (!resolved) {
        handleOriginSelect(coordinateFallback);
        setGpsAddress('Current GPS location');
        setGpsNote('No address was found, so the GPS coordinates are used as your start.');
        return;
      }
      // Keep the start marker on the real GPS point. Reverse geocoding supplies the label only.
      handleOriginSelect(pinLocationToReading(resolved, reading));
      setGpsAddress(resolved.formattedAddress || resolved.label || 'Current GPS location');
      setGpsNote('');
    } catch {
      handleOriginSelect(coordinateFallback);
      setGpsAddress('Current GPS location');
      setGpsNote('Address lookup failed, so the GPS coordinates are used as your start.');
    }
  }

  function handleToggleTracking() {
    if (geo.tracking) {
      geo.stopTracking();
      setGpsNote('Location tracking stopped.');
      return;
    }
    geo.startTracking();
    trackFocusPendingRef.current = true;
    setGpsNote('Tracking your location. The map will center on your first fix.');
  }

  function handleStartNavigation() {
    if (!result || resultStale) {
      return;
    }
    geo.startTracking();
    setNavigationActive(true);
    setNavigationPaused(false);
    setGpsNote('Navigation started. Follow the instructions.');
  }

  function handlePauseNavigation() {
    geo.stopTracking();
    setNavigationPaused(true);
  }

  function handleResumeNavigation() {
    geo.startTracking();
    setNavigationPaused(false);
  }

  function handleStopNavigation() {
    geo.stopTracking();
    setNavigationActive(false);
    setNavigationPaused(false);
    setGpsNote('Navigation stopped.');
  }

  async function handleVoiceApply(text) {
    if (!config) {
      return;
    }
    const parsed = parsePlannerCommand(text);

    if (parsed.intent === 'REMOVE_LAST') {
      setUnresolved([]);
      setAmbiguous([]);
      if (destinations.length <= 1) {
        setVoiceMessage('A route needs at least one destination, so the last stop was kept.');
      } else {
        setDestinations((prev) => prev.slice(0, -1));
        setVoiceMessage('Removed the last destination. Review the fields, then optimize.');
        markStale();
      }
      return;
    }

    const applied = [];
    const missing = [];
    const ambiguousMatches = [];
    let nextVehicle = vehicleType;
    let nextOrigin = origin;
    let nextDestinations = destinations;

    if (parsed.vehicleType) {
      nextVehicle = parsed.vehicleType;
      applied.push(`mode ${nextVehicle}`);
    }
    const appliedPriority = parsed.priority
      ? parsed.priority
      : resolvePriorityForVehicle(nextVehicle, priority, config.priorities ?? []);
    const safePriority = resolvePriorityForVehicle(
      nextVehicle,
      appliedPriority,
      config.priorities ?? []
    );
    if (parsed.priority) {
      applied.push(`priority ${safePriority}`);
    }

    if (parsed.originText) {
      try {
        const outcome = await resolveLocationText(parsed.originText);
        if (outcome.status === 'ok') {
          nextOrigin = outcome.location;
          applied.push(`start ${outcome.location.label}`);
        } else if (outcome.status === 'ambiguous') {
          ambiguousMatches.push({
            text: parsed.originText,
            field: 'origin',
            options: outcome.options,
          });
        } else {
          missing.push(parsed.originText);
        }
      } catch {
        missing.push(parsed.originText);
      }
    }

    const foundStops = [];
    for (const stopText of parsed.destinationTexts) {
      try {
        const outcome = await resolveLocationText(stopText);
        if (outcome.status === 'ok') {
          foundStops.push(outcome.location);
        } else if (outcome.status === 'ambiguous') {
          ambiguousMatches.push({
            text: stopText,
            field: 'destination',
            options: outcome.options,
          });
        } else {
          missing.push(stopText);
        }
      } catch {
        missing.push(stopText);
      }
    }
    if (foundStops.length > 0) {
      const isAddCommand = /\badd\b/i.test(parsed.raw) && destinations.some((stop) => stop.location);
      if (isAddCommand) {
        const existing = new Set(
          destinations
            .filter((stop) => stop.location)
            .map((stop) => `${stop.location.label}|${stop.location.latitude}`.toLowerCase())
        );
        const additions = foundStops
          .filter((location) => !existing.has(`${location.label}|${location.latitude}`.toLowerCase()))
          .map((location) => ({
            id: nextStopIdRef.current++,
            location,
            deliveryPriority: 'MEDIUM',
          }));
        if (additions.length > 0) {
          nextDestinations = [...destinations, ...additions];
          applied.push(`${additions.length} new stop${additions.length === 1 ? '' : 's'} added`);
        }
      } else {
        nextDestinations = foundStops.map((location) => ({
          id: nextStopIdRef.current++,
          location,
          deliveryPriority: 'MEDIUM',
        }));
        applied.push(`${foundStops.length} stop${foundStops.length === 1 ? '' : 's'}`);
      }
    }

    setVehicleType(nextVehicle);
    setPriority(safePriority);
    setOrigin(nextOrigin);
    setDestinations(nextDestinations);
    setUnresolved(missing);
    setAmbiguous(ambiguousMatches);

    if (ambiguousMatches.length > 0) {
      setVoiceMessage(
        'Some names match more than one place. Choose the correct result in the field below.'
      );
      return;
    }

    // Apply runs the route when a start and at least one stop are known,
    // even if the spoken command did not say "optimize".
    const routeReady = Boolean(nextOrigin) && nextDestinations.some((stop) => stop.location);
    if (parsed.intent === 'OPTIMIZE' || routeReady) {
      setVoiceMessage(
        applied.length > 0
          ? `Applied: ${applied.join(', ')}. Optimizing now.`
          : 'Optimizing with the current inputs.'
      );
      await handleOptimize({
        origin: nextOrigin,
        destinations: nextDestinations,
        vehicleType: nextVehicle,
        priority: safePriority,
      });
      return;
    }

    setVoiceMessage(
      applied.length > 0
        ? `Applied: ${applied.join(', ')}. Review the fields, then optimize.`
        : 'No route fields were found in that command.'
    );
    markStale();
  }

  // A spoken place name can match more than one result. The choice buttons
  // finish the command, so the user never has to type the name again.
  async function handleChooseVoiceOption(match, option) {
    setAmbiguous((prev) => prev.filter((item) => !(item.text === match.text && item.field === match.field)));
    let nextOrigin = origin;
    let nextDestinations = destinations;

    if (match.field === 'origin') {
      nextOrigin = option;
      setOrigin(option);
    } else {
      const stops = destinations.filter((stop) => stop.location);
      nextDestinations = [...stops, { id: nextStopIdRef.current++, location: option }];
      setDestinations(nextDestinations);
    }

    if (nextOrigin && nextDestinations.some((stop) => stop.location)) {
      setVoiceMessage(`Selected ${option.label}. Optimizing now.`);
      await handleOptimize({ origin: nextOrigin, destinations: nextDestinations });
      return;
    }
    setVoiceMessage(`Selected ${option.label}. Add a start and one stop to optimize.`);
  }

  // ---- Demo tour -------------------------------------------------------
  // Every step uses the same real services as manual use: autocomplete for the
  // places and the routing API for the optimized order. Nothing is faked.
  async function demoType(field, stopId, text) {
    for (let i = 1; i <= text.length; i += 1) {
      if (demoAbortRef.current) {
        return;
      }
      setDemoTyping({ field, stopId, text: text.slice(0, i) });
      await wait(DEMO_TYPE_SPEED_MS);
    }
  }

  async function demoFindPlace(query) {
    try {
      const options = await autocompleteLocations(query, { limit: 3 });
      return options?.[0] ?? null;
    } catch {
      return null;
    }
  }

  function finishDemo(caption, summary = '', failed = false) {
    setDemoTyping(null);
    setDemo((prev) => ({
      ...prev,
      status: failed ? 'error' : 'done',
      caption,
      summary,
    }));
  }

  function stopDemo() {
    demoAbortRef.current = true;
    setDemoTyping(null);
    setDemo({ status: 'idle', step: 0, total: DEMO_TOTAL_STEPS, caption: '', summary: '' });
  }

  async function runDemo() {
    if (!config || demo.status === 'running') {
      return;
    }
    demoAbortRef.current = false;
    voice.stop();
    setVoiceMessage('');
    setUnresolved([]);
    setAmbiguous([]);
    setErrors([]);
    setError(null);
    setResult(null);
    setResultStale(false);
    setStatus('idle');
    setOrigin(null);
    setDemoTyping(null);
    const demoPriority = resolvePriorityForVehicle(
      'CAR',
      'MIN_DISTANCE',
      config.priorities ?? []
    );
    setVehicleType('CAR');
    setPriority(demoPriority);
    setRoundTrip(false);

    let stops = [{ id: nextStopIdRef.current++, location: null, deliveryPriority: 'MEDIUM' }];
    setDestinations(stops);
    setDemo({
      status: 'running',
      step: 0,
      total: DEMO_TOTAL_STEPS,
      caption: 'Clearing the planner for a fresh run…',
      summary: '',
    });

    await wait(620);
    if (demoAbortRef.current) {
      return;
    }

    // Step 1: starting location
    setDemo((prev) => ({
      ...prev,
      step: 1,
      caption: `Typing the starting location: ${DEMO_START}`,
    }));
    await demoType('origin', null, DEMO_START);
    if (demoAbortRef.current) {
      return;
    }
    const originPlace = await demoFindPlace(DEMO_START);
    setDemoTyping(null);
    if (!originPlace) {
      finishDemo('The place search did not answer. Play the demo again.', '', true);
      return;
    }
    setOrigin(originPlace);
    await wait(620);

    // Steps 2..n: delivery stops, each typed and picked from real results
    for (let index = 0; index < DEMO_STOPS.length; index += 1) {
      if (demoAbortRef.current) {
        return;
      }
      const name = DEMO_STOPS[index];
      if (index > 0) {
        stops = [...stops, { id: nextStopIdRef.current++, location: null, deliveryPriority: 'MEDIUM' }];
        setDestinations(stops);
        await wait(380);
      }
      if (demoAbortRef.current) {
        return;
      }
      setDemo((prev) => ({
        ...prev,
        step: index + 2,
        caption: `Adding stop ${index + 1}: ${name}`,
      }));
      await demoType('stop', stops[index].id, name);
      if (demoAbortRef.current) {
        return;
      }
      const place = await demoFindPlace(name);
      setDemoTyping(null);
      if (!place) {
        finishDemo(`No place was found for ${name}. Play the demo again.`, '', true);
        return;
      }
      stops = stops.map((stop, stopIndex) =>
        stopIndex === index ? { ...stop, location: place } : stop
      );
      setDestinations(stops);
      await wait(560);
    }

    if (demoAbortRef.current) {
      return;
    }

    // Last step: real optimization
    setDemo((prev) => ({
      ...prev,
      step: DEMO_TOTAL_STEPS,
      caption: 'Optimizing the stop order on real road distances…',
    }));
    await wait(520);
    const data = await handleOptimize({
      origin: originPlace,
      destinations: stops,
      vehicleType: 'CAR',
      priority: demoPriority,
      roundTrip: false,
    });
    if (demoAbortRef.current) {
      return;
    }
    if (!data) {
      finishDemo('The route service did not return a route. Play the demo again.', '', true);
      return;
    }
    const summary = data.summary ?? {};
    const order = data.optimizationInfo?.exactOptimal ? 'optimal' : 'heuristic';
    finishDemo(
      `${stops.length} stops planned on real roads. This is live provider data, not a recording.`,
      `${formatDistance(summary.totalDistanceMeters)} · ${formatDuration(
        summary.totalDurationSeconds
      )} · ${order} order`
    );
  }

  const guidance = error ? ERROR_GUIDANCE[error.code] : null;

  return (
    <section className="rw-planner-page">
      <div className="container rw-planner-page__inner">
        <header className="rw-planner-page__header animate-enter">
          <span className="rw-planner-page__kicker">
            <Route size={14} aria-hidden="true" />
            Delivery route planner
          </span>
          <h1>Plan the best order for your stops</h1>
          <p>Add your start and delivery stops, choose a vehicle, then optimize the route.</p>
          <button
            type="button"
            className="rw-demo-button"
            onClick={runDemo}
            disabled={!config || demo.status === 'running' || status === 'loading'}
          >
            <PlayCircle size={16} aria-hidden="true" />
            {demo.status === 'running' ? 'Demo running…' : 'Watch demo'}
          </button>
        </header>

        {configStatus === 'loading' && (
          <div className="rw-planner-state" role="status">
            <Loader2 size={20} className="rw-spin" aria-hidden="true" />
            <span>Loading planner…</span>
          </div>
        )}

        {configStatus === 'error' && (
          <div className="rw-planner-state rw-planner-state--error" role="alert">
            <AlertTriangle size={20} aria-hidden="true" />
            <div>
              <strong>The planner is unavailable.</strong>
              <p>{configError}</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={retryConfig}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {config && (
          <>
          <div className="rw-planner-page__grid">
            <aside className="rw-planner-page__panel">
              <VoiceCommandBar
                supported={voice.supported}
                listening={voice.listening}
                transcript={voice.transcript}
                error={voice.error}
                disabled={status === 'loading'}
                onStart={voice.start}
                onStop={voice.stop}
                onApply={handleVoiceApply}
                applyMessage={voiceMessage}
                unresolved={unresolved}
                ambiguous={ambiguous}
                onChooseOption={handleChooseVoiceOption}
              />

              <PlannerForm
                config={config}
                origin={origin}
                onOriginSelect={handleOriginSelect}
                onOriginClear={handleOriginClear}
                destinations={destinations}
                onDestinationSelect={handleDestinationSelect}
                onDestinationClear={handleDestinationClear}
                onAddDestination={handleAddDestination}
                onRemoveDestination={handleRemoveDestination}
                onMoveDestination={handleMoveDestination}
                vehicleType={vehicleType}
                onVehicleChange={handleVehicleChange}
                priority={priority}
                onPriorityChange={handlePriorityChange}
                priorityMode={priorityMode}
                onPriorityModeChange={handlePriorityModeChange}
                onDeliveryPriorityChange={handleDeliveryPriorityChange}
                roundTrip={roundTrip}
                onRoundTripChange={handleRoundTripChange}
                errors={errors}
                disabled={status === 'loading'}
                loading={status === 'loading'}
                onSubmit={handleOptimize}
                onUseCurrentLocation={handleUseCurrentLocation}
                locating={geo.locating}
                gpsSupported={geo.supported}
                typing={demoTyping}
              />
            </aside>

            <div className="rw-planner-page__map-card">
              <div className="rw-planner-page__map-bar">
                <span className="rw-planner-page__map-title">Route map</span>
                <div className="rw-planner-page__gps">
                  <button
                    type="button"
                    className={`rw-planner-page__track ${geo.tracking ? 'is-active' : ''}`}
                    onClick={handleToggleTracking}
                    disabled={!geo.supported}
                    aria-pressed={geo.tracking}
                    title={geo.supported ? 'Track your location during the journey' : 'Location is not available in this browser'}
                  >
                    {geo.tracking ? <Radio size={14} aria-hidden="true" /> : <LocateFixed size={14} aria-hidden="true" />}
                    {geo.tracking ? 'Stop tracking' : 'Track me'}
                  </button>
                </div>
              </div>
              {geo.error && (
                <p
                  className="rw-planner-page__map-note is-error"
                  role="status"
                >
                  {geo.error}
                </p>
              )}
              <RouteMap
                result={result}
                walking={result?.optimizationInfo?.vehicleType === 'WALKING'}
                gpsPosition={geo.position}
                gpsAddress={gpsAddress}
                gpsFocus={gpsFocus}
                onLocateMe={handleShowMyLocation}
                locating={geo.locating}
                draftOrigin={origin}
                draftDestinations={destinations}
                showDraft={!result || resultStale}
              />
              {demo.status !== 'idle' && (
                <div
                  className={`rw-demo-card ${demo.status === 'done' ? 'is-done' : ''} ${
                    demo.status === 'error' ? 'is-error' : ''
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <div className="rw-demo-card__head">
                    <span className="rw-demo-card__badge">
                      {demo.status === 'done' ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <PlayCircle size={13} aria-hidden="true" />
                      )}
                      {demo.status === 'done'
                        ? 'Demo complete'
                        : demo.status === 'error'
                          ? 'Demo stopped'
                          : `Demo step ${demo.step} of ${demo.total}`}
                    </span>
                    <button
                      type="button"
                      className="rw-demo-card__close"
                      onClick={stopDemo}
                      aria-label={demo.status === 'running' ? 'Stop the demo' : 'Close the demo'}
                    >
                      {demo.status === 'running' ? 'Stop' : 'Close'}
                    </button>
                  </div>
                  <p className="rw-demo-card__caption">{demo.caption}</p>
                  {demo.summary && <p className="rw-demo-card__summary">{demo.summary}</p>}
                  <div className="rw-demo-card__bar" aria-hidden="true">
                    <span
                      style={{ width: `${Math.round((demo.step / demo.total) * 100)}%` }}
                    />
                  </div>
                  {demo.status !== 'running' && (
                    <button type="button" className="rw-demo-card__replay" onClick={runDemo}>
                      <PlayCircle size={14} aria-hidden="true" />
                      Play again
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="rw-planner-page__results-area">
              {status === 'error' && error && (
                <div className="rw-alert" role="alert">
                  <TriangleAlert size={18} aria-hidden="true" />
                  <div className="rw-alert__body">
                    <strong>Route optimization failed</strong>
                    <p>{error.message}</p>
                    {guidance && <p className="rw-alert__guidance">{guidance}</p>}
                    {error.details.length > 0 && (
                      <ul className="rw-alert__details">
                        {error.details.map((detail) => (
                          <li key={typeof detail === 'string' ? detail : JSON.stringify(detail)}>
                            {typeof detail === 'string' ? detail : detail.message || JSON.stringify(detail)}
                          </li>
                        ))}
                      </ul>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={() => handleOptimize()}>
                      <RefreshCw size={14} aria-hidden="true" />
                      Try again
                    </button>
                  </div>
                </div>
              )}

              {resultStale && result && (
                <div className="rw-alert rw-alert--stale">
                  <TriangleAlert size={18} aria-hidden="true" />
                  <div className="rw-alert__body">
                    <strong>This result is out of date</strong>
                    <p>
                      You changed the route inputs. The map and metrics below belong to the earlier
                      inputs.
                    </p>
                    <button type="button" className="btn btn-secondary" onClick={() => handleOptimize()}>
                      Optimize again
                    </button>
                  </div>
                </div>
              )}

              {status === 'loading' && (
                <div className="rw-planner-state" role="status">
                  <Loader2 size={20} className="rw-spin" aria-hidden="true" />
                  <span>Fetching road distances and optimizing the order…</span>
                </div>
              )}

              <ResultsPanel result={result} config={config} onRefreshTraffic={() => handleOptimize()} />

              {result && !resultStale && (
                <LiveNavigationPanel
                  result={result}
                  geo={geo}
                  active={navigationActive}
                  paused={navigationPaused}
                  muted={navigationMuted}
                  onToggleMute={() => setNavigationMuted((value) => !value)}
                  onStart={handleStartNavigation}
                  onPause={handlePauseNavigation}
                  onResume={handleResumeNavigation}
                  onStop={handleStopNavigation}
                  onRecalculate={() => handleOptimize()}
                />
              )}

              {result && !resultStale && (
                <div className="rw-save-trip">
                  <button
                    type="button"
                    className="btn btn-primary rw-save-trip__button"
                    onClick={handleSaveTrip}
                    disabled={savingTrip || Boolean(savedTrip)}
                  >
                    {savingTrip ? (
                      <>
                        <Loader2 size={14} className="rw-spin" aria-hidden="true" />
                        Saving trip…
                      </>
                    ) : savedTrip ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        Trip saved
                      </>
                    ) : (
                      'Save Trip'
                    )}
                  </button>
                  {savedTrip && (
                    <p className="rw-save-trip__success" role="status">
                      Saved as trip #{savedTrip.id}.{' '}
                      <Link to={`/trips/${savedTrip.id}`}>Open saved trip</Link>
                      {' · '}
                      <Link to="/trips">My trips</Link>
                    </p>
                  )}
                  {saveTripError && (
                    <p className="rw-save-trip__error" role="alert">
                      {saveTripError}
                    </p>
                  )}
                  {!savedTrip && (
                    <p className="rw-save-trip__hint">
                      Saves the optimized route above to your account.
                    </p>
                  )}
                </div>
              )}
          </div>
          </>
        )}

        <p className="rw-planner-page__back">
          <Link to="/">Back to home</Link>
        </p>
      </div>
    </section>
  );
}
