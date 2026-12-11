import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';
import { useLocationAutocomplete } from '../../hooks/useLocationAutocomplete';

/**
 * Accessible combobox backed by the authenticated autocomplete endpoint.
 * Only a suggestion selected here can become a planner stop, so coordinates are always real.
 */
export function LocationAutocomplete({
  id,
  label,
  placeholder = 'Search a street, locality or landmark (e.g. Davangere)',
  value,
  onSelect,
  onClear,
  minQueryLength = 2,
  limit = 6,
  disabled = false,
  fieldError,
}) {
  const { query, setQuery, suggestions, loading, error, reset } = useLocationAutocomplete({
    enabled: !disabled,
    minQueryLength,
    limit,
  });
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const queryRef = useRef(query);
  const appliedValueRef = useRef(null);
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  // Sync external value changes (e.g. voice command) without overwriting active typing.
  useEffect(() => {
    if (value && value !== appliedValueRef.current) {
      appliedValueRef.current = value;
      if (value.label && value.label !== queryRef.current) {
        setQuery(value.label);
      }
    }
    if (!value) {
      appliedValueRef.current = null;
    }
  }, [value, setQuery]);

  const handleSelect = useCallback(
    (suggestion) => {
      appliedValueRef.current = suggestion;
      setQuery(suggestion.label);
      setOpen(false);
      setActiveIndex(-1);
      onSelect?.(suggestion);
    },
    [onSelect, setQuery]
  );

  function handleChange(event) {
    const next = event.target.value;
    setQuery(next);
    setOpen(true);
    setActiveIndex(-1);
    if (value) {
      onClear?.();
    }
  }

  function handleClear() {
    reset();
    appliedValueRef.current = null;
    setOpen(false);
    setActiveIndex(-1);
    onClear?.();
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => Math.min(prev + 1, suggestions.length - 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
      return;
    }
    if (event.key === 'Enter') {
      if (open && suggestions.length > 0) {
        event.preventDefault();
        const choice = suggestions[activeIndex >= 0 ? activeIndex : 0];
        if (choice) {
          handleSelect(choice);
        }
      }
      return;
    }
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  function handleBlur(event) {
    if (containerRef.current && !containerRef.current.contains(event.relatedTarget)) {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  const showList =
    open &&
    !disabled &&
    (loading || Boolean(error) || suggestions.length > 0 || query.trim().length >= minQueryLength);

  return (
    <div className="rw-field" ref={containerRef} onBlur={handleBlur}>
      <label className="rw-field__label" htmlFor={id}>
        {label}
      </label>

      <div className={`rw-autocomplete ${fieldError ? 'has-error' : ''} ${disabled ? 'is-disabled' : ''}`}>
        <MapPin size={15} className="rw-autocomplete__icon" aria-hidden="true" />
        <input
          id={id}
          className="rw-autocomplete__input"
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 && suggestions[activeIndex]
              ? `${id}-option-${activeIndex}`
              : undefined
          }
          aria-invalid={Boolean(fieldError)}
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          onChange={handleChange}
          onFocus={() => {
            if (suggestions.length > 0) {
              setOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
        />
        {loading && <Loader2 size={15} className="rw-spin rw-autocomplete__status" aria-hidden="true" />}
        {(query || value) && !loading && !disabled && (
          <button
            type="button"
            className="rw-autocomplete__clear"
            onClick={handleClear}
            aria-label={`Clear ${label}`}
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {showList && (
        <ul className="rw-autocomplete__list" id={listboxId} role="listbox" aria-label={`${label} suggestions`}>
          {loading && suggestions.length === 0 && (
            <li className="rw-autocomplete__hint" role="presentation">Searching…</li>
          )}
          {error && (
            <li className="rw-autocomplete__hint rw-autocomplete__hint--error" role="presentation">
              {error}
            </li>
          )}
          {!error &&
            suggestions.map((suggestion, index) => (
              <li key={`${suggestion.placeId || suggestion.label}-${index}`} role="presentation">
                <button
                  type="button"
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={`rw-autocomplete__option ${index === activeIndex ? 'is-active' : ''}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleSelect(suggestion)}
                >
                  <span className="rw-autocomplete__option-label">{suggestion.label}</span>
                  {suggestion.formattedAddress && (
                    <span className="rw-autocomplete__option-detail">{suggestion.formattedAddress}</span>
                  )}
                  {suggestion.state && (
                    <span className="rw-autocomplete__option-tags">
                      <span>{suggestion.state}</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          {!loading && !error && query.trim().length >= minQueryLength && suggestions.length === 0 && (
            <li className="rw-autocomplete__hint" role="presentation">
              No matching place found. Try a nearby town or landmark.
            </li>
          )}
        </ul>
      )}

      {fieldError && <p className="rw-field__error">{fieldError}</p>}
    </div>
  );
}
