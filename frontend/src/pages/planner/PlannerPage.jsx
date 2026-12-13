import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Loader2,
  LocateFixed,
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
import {
  moveItem,
  resolvePriorityForVehicle,
  validatePlannerInput,
} from '../../utils/plannerValidation';
import { parsePlannerCommand } from '../../utils/parsePlannerCommand';
import { PlannerForm } from '../../components/planner/PlannerForm';
import { VoiceCommandBar } from '../../components/planner/VoiceCommandBar';
import { ResultsPanel } from '../../components/planner/ResultsPanel';
import { RouteMap } from '../../components/maps/RouteMap';
import '../planner/PlannerPage.css';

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
  const [destinations, setDestinations] = useState([{ id: 1, location: null }]);
  const [vehicleType, setVehicleType] = useState(null);
  const [priority, setPriority] = useState(null);
  const [roundTrip, setRoundTrip] = useState(false);

  const [result, setResult] = useState(null);
  const [resultStale, setResultStale] = useState(false);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState([]);
  const [voiceMessage, setVoiceMessage] = useState('');
  const [unresolved, setUnresolved] = useState([]);
  const [ambiguous, setAmbiguous] = useState([]);
  const [gpsNote, setGpsNote] = useState('');
  const [gpsFocusToken, setGpsFocusToken] = useState(0);

  const initialisedRef = useRef(false);
  const nextStopIdRef = useRef(2);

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
    setDestinations((prev) => [...prev, { id: nextStopIdRef.current++, location: null }]);
    markStale();
  }

  function handleRemoveDestination(id) {
    if (destinations.length <= 1) {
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
      return;
    }

    setStatus('loading');
    setError(null);
    try {
      const payload = buildOptimizePayload({
        origin: effectiveOrigin,
        destinations: stopLocations,
        vehicleType: effectiveVehicleType,
        priority: effectivePriority,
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
    } catch (err) {
      if (err?.status === 401) {
        navigate('/login', { replace: true, state: { from: '/planner' } });
        return;
      }
      setStatus('error');
      setError({
        message: err?.message || 'Route optimization failed',
        code: err?.code || 'ERROR',
        details: Array.isArray(err?.details) ? err.details : [],
      });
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

  async function handleShowMyLocation() {
    const reading = await geo.locate();
    if (reading) {
      setGpsFocusToken((value) => value + 1);
      setGpsNote(
        `Current location shown${reading.accuracy ? ` with about ${Math.round(reading.accuracy)} m accuracy` : ''}.`
      );
    }
  }

  async function handleUseCurrentLocation() {
    const reading = await geo.locate();
    if (!reading) {
      return;
    }
    setGpsFocusToken((value) => value + 1);
    setGpsNote('Finding the address for your location…');
    const coordinateFallback = {
      label: 'Current GPS location',
      formattedAddress: `${reading.latitude.toFixed(5)}, ${reading.longitude.toFixed(5)}`,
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
        setGpsNote('No address was found, so the GPS coordinates are used as your start.');
        return;
      }
      handleOriginSelect({
        ...resolved,
        latitude: Number.isFinite(resolved.latitude) ? resolved.latitude : reading.latitude,
        longitude: Number.isFinite(resolved.longitude) ? resolved.longitude : reading.longitude,
      });
      setGpsNote(
        `Start set to your current location${reading.accuracy ? ` (about ${Math.round(reading.accuracy)} m accuracy)` : ''}.`
      );
    } catch {
      handleOriginSelect(coordinateFallback);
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
    setGpsNote('Tracking your location. The map moves only when you press the locate control.');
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
          .map((location) => ({ id: nextStopIdRef.current++, location }));
        if (additions.length > 0) {
          nextDestinations = [...destinations, ...additions];
          applied.push(`${additions.length} new stop${additions.length === 1 ? '' : 's'} added`);
        }
      } else {
        nextDestinations = foundStops.map((location) => ({
          id: nextStopIdRef.current++,
          location,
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
                roundTrip={roundTrip}
                onRoundTripChange={handleRoundTripChange}
                errors={errors}
                disabled={status === 'loading'}
                loading={status === 'loading'}
                onSubmit={handleOptimize}
                onUseCurrentLocation={handleUseCurrentLocation}
                locating={geo.locating}
                gpsSupported={geo.supported}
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
                  {geo.position && (
                    <span className="rw-planner-page__gps-meta">
                      {Number.isFinite(geo.position.accuracy)
                        ? `±${Math.round(geo.position.accuracy)} m · `
                        : ''}
                      {new Date(geo.position.timestamp).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              </div>
              {(geo.error || gpsNote) && (
                <p
                  className={`rw-planner-page__map-note ${geo.error ? 'is-error' : ''}`}
                  role="status"
                >
                  {geo.error || gpsNote}
                </p>
              )}
              <RouteMap
                result={result}
                walking={result?.optimizationInfo?.vehicleType === 'WALKING'}
                gpsPosition={geo.position}
                gpsFocusToken={gpsFocusToken}
                onLocateMe={handleShowMyLocation}
                locating={geo.locating}
                draftOrigin={origin}
                draftDestinations={destinations}
                showDraft={!result || resultStale}
              />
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

              <ResultsPanel result={result} config={config} />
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
