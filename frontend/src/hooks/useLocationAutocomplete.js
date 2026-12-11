import { useCallback, useEffect, useRef, useState } from 'react';
import { autocompleteLocations } from '../services/geocoding/geocodingService';

const DEBOUNCE_MS = 300;

/**
 * Debounced India-restricted location autocomplete.
 * Cancels in-flight requests when the query changes or the component unmounts.
 */
export function useLocationAutocomplete({ enabled = true, minQueryLength = 2, limit = 6 } = {}) {
  const [query, setQueryState] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const timerRef = useRef(null);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const setQuery = useCallback((next) => {
    setQueryState(next);
    if (next.trim().length < minQueryLength) {
      cancel();
      setSuggestions([]);
      setLoading(false);
      setError(null);
    }
  }, [cancel, minQueryLength]);

  const reset = useCallback(() => {
    cancel();
    setQueryState('');
    setSuggestions([]);
    setLoading(false);
    setError(null);
  }, [cancel]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const trimmed = query.trim();
    if (trimmed.length < minQueryLength) {
      return undefined;
    }

    setLoading(true);
    setError(null);
    timerRef.current = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const results = await autocompleteLocations(trimmed, { limit, signal: controller.signal });
        if (!controller.signal.aborted) {
          setSuggestions(results);
          setLoading(false);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setError(err?.message || 'Location search failed');
          setLoading(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [query, enabled, limit, minQueryLength]);

  useEffect(() => cancel, [cancel]);

  return { query, setQuery, suggestions, loading, error, reset };
}
