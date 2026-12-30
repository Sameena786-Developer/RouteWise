import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Navigation, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { formatDistance, formatDuration } from '../../utils/formatMetrics';
import { hasValidCoordinates } from '../../utils/geoCoordinates';

function haversineMeters(a, b) {
  if (!a || !b) {
    return Infinity;
  }
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function nearestPolylineIndex(position, polyline) {
  if (!position || !Array.isArray(polyline) || polyline.length === 0) {
    return -1;
  }
  let bestIndex = 0;
  let bestDistance = Infinity;
  polyline.forEach((point, index) => {
    if (!Array.isArray(point) || point.length < 2) {
      return;
    }
    const distance = haversineMeters(position, { latitude: point[0], longitude: point[1] });
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });
  return bestIndex;
}

function remainingDistanceAlongPolyline(position, polyline) {
  const index = nearestPolylineIndex(position, polyline);
  if (index < 0 || !Array.isArray(polyline) || polyline.length === 0) {
    return null;
  }
  let total = haversineMeters(position, { latitude: polyline[index][0], longitude: polyline[index][1] });
  for (let i = index; i < polyline.length - 1; i += 1) {
    if (Array.isArray(polyline[i]) && Array.isArray(polyline[i + 1])) {
      total += haversineMeters(
        { latitude: polyline[i][0], longitude: polyline[i][1] },
        { latitude: polyline[i + 1][0], longitude: polyline[i + 1][1] }
      );
    }
  }
  return total;
}

const DEVIATION_METERS = 50;
const ARRIVAL_METERS = 30;

export function LiveNavigationPanel({ result, geo, active, paused, muted, onToggleMute, onStart, onPause, onResume, onStop, onRecalculate }) {
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listeningSupported, setListeningSupported] = useState(false);
  const [currentStopIndex, setCurrentStopIndex] = useState(0);
  const lastSpokenRef = useRef('');
  const lastArrivalRef = useRef('');

  useEffect(() => {
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    setListeningSupported(
      typeof window !== 'undefined' &&
        ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
    );
  }, []);

  useEffect(() => {
    setCurrentStopIndex(0);
    lastArrivalRef.current = '';
  }, [result]);

  const polyline = Array.isArray(result?.fullPolyline) ? result.fullPolyline : [];
  const stops = result?.orderedStops ?? [];
  const nextStop = stops[currentStopIndex] ?? null;
  const nextInstruction =
    nextStop?.legFromPrevious?.steps?.[0]?.instruction || 'Follow the optimized route to your first stop.';
  const remainingDistance = geo.position ? remainingDistanceAlongPolyline(geo.position, polyline) : null;
  const totalDistance = Number.isFinite(result?.summary?.totalDistanceMeters)
    ? result.summary.totalDistanceMeters
    : null;
  const totalDuration = Number.isFinite(result?.summary?.totalDurationSeconds)
    ? result.summary.totalDurationSeconds
    : null;
  const averageSpeed =
    totalDistance && totalDuration ? totalDistance / totalDuration : 8.33; // ~30 km/h fallback
  const estimatedArrivalSeconds =
    remainingDistance != null ? Math.max(0, remainingDistance / Math.max(averageSpeed, 1)) : null;
  const deviationDistance = geo.position && polyline.length > 0
    ? haversineMeters(geo.position, {
        latitude: polyline[nearestPolylineIndex(geo.position, polyline)][0],
        longitude: polyline[nearestPolylineIndex(geo.position, polyline)][1],
      })
    : 0;
  const isDeviated = active && !paused && deviationDistance > DEVIATION_METERS;
  const distanceToNextStop = geo.position && hasValidCoordinates(nextStop?.location)
    ? haversineMeters(geo.position, {
        latitude: nextStop.location.latitude,
        longitude: nextStop.location.longitude,
      })
    : null;
  const arrived = active && !paused && distanceToNextStop != null && distanceToNextStop <= ARRIVAL_METERS;

  useEffect(() => {
    if (!active || paused || muted || !speechSupported || !arrived || !nextStop) {
      return;
    }
    const arrivalKey = `${currentStopIndex}-${nextStop.location?.label ?? ''}`;
    if (lastArrivalRef.current === arrivalKey) {
      return;
    }
    lastArrivalRef.current = arrivalKey;
    const label = nextStop.location?.label || 'destination';
    const message = `You have arrived at ${label}.`;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech is optional.
    }
    // Advance to the next optimized stop after a short pause.
    const timer = setTimeout(() => {
      setCurrentStopIndex((index) => (index + 1 < stops.length ? index + 1 : index));
    }, 2000);
    return () => clearTimeout(timer);
  }, [active, paused, muted, speechSupported, arrived, nextStop, currentStopIndex, stops.length]);

  useEffect(() => {
    if (!active || paused || muted || !speechSupported || !nextInstruction) {
      return;
    }
    if (lastSpokenRef.current === nextInstruction) {
      return;
    }
    lastSpokenRef.current = nextInstruction;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(nextInstruction);
      utterance.rate = 1;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech is optional.
    }
  }, [active, paused, muted, speechSupported, nextInstruction]);

  useEffect(() => {
    if (!active) {
      lastSpokenRef.current = '';
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Speech is optional.
        }
      }
    }
  }, [active]);

  if (!result) {
    return null;
  }

  return (
    <section className="rw-navigation" aria-live="polite">
      <div className="rw-navigation__header">
        <h3>
          <Navigation size={16} aria-hidden="true" /> Live navigation
        </h3>
        <div className="rw-navigation__controls">
          <button type="button" onClick={onToggleMute} aria-pressed={muted} title={muted ? 'Unmute voice' : 'Mute voice'}>
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        </div>
      </div>

      {!active && (
        <button type="button" className="btn btn-primary" onClick={onStart}>
          <Play size={15} aria-hidden="true" /> Start navigation
        </button>
      )}

      {active && (
        <>
          <div className="rw-navigation__status">
            {paused ? 'Paused' : arrived ? 'Arrived at next stop' : 'Navigating'}
          </div>
          <p className="rw-navigation__instruction">{nextInstruction}</p>
          <div className="rw-navigation__metrics">
            {remainingDistance != null && <span>Remaining: {formatDistance(remainingDistance)}</span>}
            {estimatedArrivalSeconds != null && <span>ETA: {formatDuration(estimatedArrivalSeconds)}</span>}
            {distanceToNextStop != null && <span>Next stop: {formatDistance(distanceToNextStop)}</span>}
          </div>
          {isDeviated && (
            <div className="rw-navigation__warning" role="alert">
              You may be off the planned route. Recalculate to update the remaining stops.
              <button type="button" className="btn btn-secondary" onClick={onRecalculate}>
                Recalculate route
              </button>
            </div>
          )}
          {arrived && (
            <div className="rw-navigation__arrival" role="status">
              You have reached the next delivery location. Mark it as delivered when ready.
            </div>
          )}
          <div className="rw-navigation__buttons">
            {paused ? (
              <button type="button" className="btn btn-secondary" onClick={onResume}>
                <Play size={15} /> Resume
              </button>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={onPause}>
                <Pause size={15} /> Pause
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onStop}>
              <Square size={15} /> Stop
            </button>
          </div>
        </>
      )}

      {!speechSupported && (
        <p className="rw-navigation__note">Voice guidance is not supported in this browser. Text instructions are shown instead.</p>
      )}
      {listeningSupported && (
        <p className="rw-navigation__note">Voice commands are available through the planner voice bar.</p>
      )}
    </section>
  );
}
