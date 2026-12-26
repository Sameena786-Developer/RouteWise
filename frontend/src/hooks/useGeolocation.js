import { useCallback, useEffect, useRef, useState } from 'react';

const GOOD_ACCURACY_M = 20;
const ACCEPTABLE_ACCURACY_M = 60;
const ACCEPTABLE_GRACE_MS = 1500;
const LOCATE_TIMEOUT_MS = 15000;
const TRACK_TIMEOUT_MS = 20000;

function toReading(geoPosition) {
  return {
    latitude: geoPosition.coords.latitude,
    longitude: geoPosition.coords.longitude,
    accuracy: Number.isFinite(geoPosition.coords.accuracy) ? geoPosition.coords.accuracy : null,
    timestamp: geoPosition.timestamp,
  };
}

function accuracyOf(reading) {
  return Number.isFinite(reading?.accuracy) ? reading.accuracy : Infinity;
}

function isMoreAccurate(candidate, current) {
  if (!current) {
    return true;
  }
  return accuracyOf(candidate) < accuracyOf(current);
}

function describeError(err) {
  switch (err?.code) {
    case 1:
      return 'Location permission was blocked. Allow location access in your browser, then try again.';
    case 2:
      return 'Your location is not available right now. Turn on device location services, move to an open area, then try again.';
    case 3:
      return 'Location lookup timed out. Try again in an open area.';
    default:
      return 'Could not get your location. Check the device settings and try again.';
  }
}

function securePageMessage(secureContext) {
  return secureContext
    ? 'This browser does not provide device location.'
    : 'Location needs a secure page. Open the app on HTTPS or localhost.';
}

/**
 * Browser Geolocation API wrapper.
 * One-off reads and continuous tracking are separate, so tracking never moves the
 * map unless the user asks for it.
 *
 * A one-off read uses a fresh watch (maximumAge: 0), so the browser cannot return an
 * old cached point. It keeps the best reading, finishes early on a precise device GPS
 * fix, and waits briefly for the device to improve a coarse network fix.
 */
export function useGeolocation() {
  const secureContext = typeof window === 'undefined' || window.isSecureContext !== false;
  const supported =
    typeof navigator !== 'undefined' && Boolean(navigator.geolocation) && secureContext;

  const [position, setPosition] = useState(null);
  const [error, setError] = useState(null);
  const [locating, setLocating] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [permission, setPermission] = useState('unknown');
  const watchRef = useRef(null);
  const locateRef = useRef(null);

  const stopTracking = useCallback(() => {
    if (watchRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
    }
    watchRef.current = null;
    setTracking(false);
  }, []);

  const locate = useCallback((onReadingOrOptions) => {
    const onReading =
      typeof onReadingOrOptions === 'function'
        ? onReadingOrOptions
        : onReadingOrOptions?.onReading;
    if (!supported) {
      setError(securePageMessage(secureContext));
      return Promise.resolve(null);
    }
    if (locateRef.current) {
      return locateRef.current.promise;
    }

    setLocating(true);
    setError(null);

    let resolveOuter = null;
    const promise = new Promise((resolve) => {
      resolveOuter = resolve;
    });

    let settled = false;
    let best = null;
    let firstReadingSent = false;
    const watchIds = [];
    let hardTimer = null;
    let graceTimer = null;
    let fallbackTimer = null;
    let fallbackStarted = false;

    function clearTimersAndWatches() {
      watchIds.splice(0).forEach((id) => {
        try {
          navigator.geolocation.clearWatch(id);
        } catch {
          // ignore
        }
      });
      if (hardTimer !== null) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
      if (graceTimer !== null) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    }

    function finish(reading, err) {
      if (settled) {
        return;
      }
      settled = true;
      clearTimersAndWatches();
      locateRef.current = null;
      if (reading) {
        setPosition(reading);
        setError(null);
      } else {
        setError(describeError(err));
      }
      setLocating(false);
      resolveOuter(reading);
    }

    function cancel() {
      if (settled) {
        return;
      }
      settled = true;
      clearTimersAndWatches();
      locateRef.current = null;
      resolveOuter(null);
    }

    locateRef.current = { promise, cancel };

    function accept(geoPosition) {
      if (settled) {
        return;
      }
      const reading = toReading(geoPosition);
      if (isMoreAccurate(reading, best)) {
        best = reading;
        setPosition(reading);
        if (!firstReadingSent) {
          firstReadingSent = true;
          onReading?.(reading);
        }
      }
      if (accuracyOf(best) <= GOOD_ACCURACY_M) {
        finish(best);
        return;
      }
      // A usable fix arrived. Give the device a short moment to send a better one.
      if (accuracyOf(best) <= ACCEPTABLE_ACCURACY_M && graceTimer === null) {
        graceTimer = setTimeout(() => finish(best), ACCEPTABLE_GRACE_MS);
      }
    }

    function handleError(err) {
      if (settled) {
        return;
      }
      if (best) {
        finish(best);
        return;
      }
      // Permission denial is final.
      if (err?.code === 1) {
        finish(null, err);
        return;
      }
      // Position unavailable or timeout: try a low-accuracy network fallback.
      startFallback();
    }

    function startFallback() {
      if (settled || best || fallbackStarted) {
        return;
      }
      fallbackStarted = true;
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      try {
        const id = navigator.geolocation.watchPosition(accept, handleError, {
          enableHighAccuracy: false,
          timeout: LOCATE_TIMEOUT_MS,
          maximumAge: 0,
        });
        watchIds.push(id);
      } catch {
        // ignore
      }
    }

    // Primary: ask for a precise device GPS fix.
    try {
      const id = navigator.geolocation.watchPosition(accept, handleError, {
        enableHighAccuracy: true,
        timeout: LOCATE_TIMEOUT_MS,
        maximumAge: 0,
      });
      watchIds.push(id);
    } catch {
      startFallback();
    }

    // If no precise fix arrives, fall back to a network location.
    fallbackTimer = setTimeout(() => startFallback(), 5000);

    // Stop waiting if no usable fix arrives.
    hardTimer = setTimeout(() => finish(best, best ? null : { code: 3 }), LOCATE_TIMEOUT_MS + 1000);

    return promise;
  }, [supported, secureContext]);

  const startTracking = useCallback(() => {
    if (!supported) {
      setError(securePageMessage(secureContext));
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
      { enableHighAccuracy: true, timeout: TRACK_TIMEOUT_MS, maximumAge: 0 }
    );
    setTracking(true);
  }, [supported, secureContext, stopTracking]);

  useEffect(
    () => () => {
      if (locateRef.current) {
        locateRef.current.cancel();
      }
      stopTracking();
    },
    [stopTracking]
  );

  // Track the browser permission state when the Permissions API is available.
  // This is informational only; it never grants or requests permission.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions || typeof navigator.permissions.query !== 'function') {
      setPermission('unsupported');
      return undefined;
    }
    let status = null;
    let cancelled = false;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((result) => {
        if (cancelled) {
          return;
        }
        status = result;
        setPermission(result.state);
        result.onchange = () => {
          if (!cancelled) {
            setPermission(result.state);
          }
        };
      })
      .catch(() => {
        if (!cancelled) {
          setPermission('unknown');
        }
      });
    return () => {
      cancelled = true;
      if (status) {
        status.onchange = null;
      }
    };
  }, []);

  return { supported, position, error, locating, tracking, permission, secureContext, locate, startTracking, stopTracking };
}
