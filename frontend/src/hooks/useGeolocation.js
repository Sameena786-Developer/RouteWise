import { useCallback, useEffect, useRef, useState } from 'react';

function toReading(geoPosition) {
  return {
    latitude: geoPosition.coords.latitude,
    longitude: geoPosition.coords.longitude,
    accuracy: Number.isFinite(geoPosition.coords.accuracy) ? geoPosition.coords.accuracy : null,
    timestamp: geoPosition.timestamp,
  };
}

function describeError(err) {
  switch (err?.code) {
    case 1:
      return 'Location permission was blocked. Allow location access in your browser, then try again.';
    case 2:
      return 'Your location is not available right now. Move to an open area or check the device settings.';
    case 3:
      return 'Location lookup timed out. Try again.';
    default:
      return 'Could not get your location. Check the device settings and try again.';
  }
}

/**
 * Browser Geolocation API wrapper.
 * One-off reads and continuous tracking are separate, so tracking never moves the
 * map unless the user asks for it.
 */
export function useGeolocation() {
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
  const [position, setPosition] = useState(null);
  const [error, setError] = useState(null);
  const [locating, setLocating] = useState(false);
  const [tracking, setTracking] = useState(false);
  const watchRef = useRef(null);

  const stopTracking = useCallback(() => {
    if (watchRef.current !== null && supported) {
      navigator.geolocation.clearWatch(watchRef.current);
    }
    watchRef.current = null;
    setTracking(false);
  }, [supported]);

  const locate = useCallback(() => {
    if (!supported) {
      setError('This browser does not provide device location.');
      return Promise.resolve(null);
    }
    setLocating(true);
    setError(null);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (geoPosition) => {
          const reading = toReading(geoPosition);
          setPosition(reading);
          setLocating(false);
          resolve(reading);
        },
        (err) => {
          setError(describeError(err));
          setLocating(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );
    });
  }, [supported]);

  const startTracking = useCallback(() => {
    if (!supported) {
      setError('This browser does not provide device location.');
      return;
    }
    if (watchRef.current !== null) {
      return;
    }
    setError(null);
    watchRef.current = navigator.geolocation.watchPosition(
      (geoPosition) => {
        setPosition(toReading(geoPosition));
      },
      (err) => {
        setError(describeError(err));
        stopTracking();
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 3000 }
    );
    setTracking(true);
  }, [supported, stopTracking]);

  useEffect(() => stopTracking, [stopTracking]);

  return { supported, position, error, locating, tracking, locate, startTracking, stopTracking };
}
