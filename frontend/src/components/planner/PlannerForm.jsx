import React from 'react';
import { Loader2, LocateFixed, Route } from 'lucide-react';
import { LocationAutocomplete } from './LocationAutocomplete';
import { DestinationList } from './DestinationList';
import { VehicleSelector } from './VehicleSelector';
import { PrioritySelector } from './PrioritySelector';
import './PlannerForm.css';

/**
 * Planner input form. Every stop must come from a real autocomplete suggestion.
 */
export function PlannerForm({
  config,
  origin,
  onOriginSelect,
  onOriginClear,
  destinations,
  onDestinationSelect,
  onDestinationClear,
  onAddDestination,
  onRemoveDestination,
  onMoveDestination,
  onDeliveryPriorityChange,
  priorityMode,
  onPriorityModeChange,
  vehicleType,
  onVehicleChange,
  priority,
  onPriorityChange,
  roundTrip,
  onRoundTripChange,
  errors,
  disabled,
  loading,
  onSubmit,
  onUseCurrentLocation,
  locating,
  gpsSupported = true,
  typing = null,
}) {
  const limits = config.limits;
  const originError = errors.find((item) => item.field === 'origin')?.message;
  const vehicleError = errors.find((item) => item.field === 'vehicleType')?.message;
  const priorityError = errors.find((item) => item.field === 'priority')?.message;

  return (
    <form
      className="rw-planner-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      noValidate
    >
      <div className="rw-planner-form__section">
        <div className="rw-planner-form__heading">
          <span className="rw-planner-form__step">1</span>
          <h2>Route stops</h2>
        </div>

        <LocationAutocomplete
          id="planner-origin"
          label="Starting location"
          placeholder="Search where the run starts"
          value={origin}
          onSelect={onOriginSelect}
          onClear={onOriginClear}
          minQueryLength={limits.minQueryLength}
          disabled={disabled}
          fieldError={originError}
          typingText={typing?.field === 'origin' ? typing.text : null}
        />

        <div className="rw-field__actions">
          <button
            type="button"
            className="rw-locate"
            onClick={onUseCurrentLocation}
            disabled={disabled || locating || !gpsSupported}
          >
            {locating ? (
              <Loader2 size={14} className="rw-spin" aria-hidden="true" />
            ) : (
              <LocateFixed size={14} aria-hidden="true" />
            )}
            {locating ? 'Finding your location…' : 'Use my current location'}
          </button>
          {!gpsSupported && (
            <span className="rw-field__hint">
              Location needs HTTPS or localhost and a browser with location support.
            </span>
          )}
        </div>

        <DestinationList
          destinations={destinations}
          maxDestinations={limits.maxDestinations}
          minQueryLength={limits.minQueryLength}
          errors={errors}
          disabled={disabled}
          onSelect={onDestinationSelect}
          onClear={onDestinationClear}
          onAdd={onAddDestination}
          onRemove={onRemoveDestination}
          onMove={onMoveDestination}
          onDeliveryPriorityChange={onDeliveryPriorityChange}
          typing={typing?.field === 'stop' ? typing : null}
        />

        <label className="rw-checkbox">
          <input
            type="checkbox"
            checked={roundTrip}
            onChange={(event) => onRoundTripChange(event.target.checked)}
            disabled={disabled}
          />
          <span>Return to the starting location after the last stop</span>
        </label>
      </div>

      <div className="rw-planner-form__section">
        <div className="rw-planner-form__heading">
          <span className="rw-planner-form__step">2</span>
          <h2>Vehicle</h2>
        </div>
        <VehicleSelector
          vehicles={config.vehicles}
          value={vehicleType}
          onChange={onVehicleChange}
          disabled={disabled}
          fieldError={vehicleError}
        />
      </div>

      <div className="rw-planner-form__section">
        <div className="rw-planner-form__heading">
          <span className="rw-planner-form__step">3</span>
          <h2>Priority</h2>
        </div>
        <PrioritySelector
          priorities={config.priorities}
          value={priority}
          onChange={onPriorityChange}
          vehicleType={vehicleType}
          disabled={disabled}
        />
        <label className="rw-field">
          <span className="rw-field__label">Delivery priority mode</span>
          <select
            className="rw-select"
            value={priorityMode || 'BALANCED'}
            onChange={(event) => onPriorityModeChange?.(event.target.value)}
            disabled={disabled}
            aria-label="Delivery priority mode"
          >
            <option value="STRICT">Strict priority: high, then medium, then low</option>
            <option value="BALANCED">Balanced priority: prefer urgent stops while balancing distance and time</option>
          </select>
          <span className="rw-field__hint">
            {priorityMode === 'STRICT'
              ? 'High-priority deliveries are completed before medium and low stops.'
              : 'Urgent stops are preferred while total distance and travel time stay balanced.'}
          </span>
        </label>
        {priorityError && <p className="rw-field__error">{priorityError}</p>}
      </div>

      <button type="submit" className="btn btn-primary rw-planner-form__submit" disabled={disabled || loading}>
        {loading ? (
          <>
            <Loader2 size={16} className="rw-spin" aria-hidden="true" />
            Optimizing route…
          </>
        ) : (
          <>
            <Route size={16} aria-hidden="true" />
            Optimize route
          </>
        )}
      </button>
    </form>
  );
}
