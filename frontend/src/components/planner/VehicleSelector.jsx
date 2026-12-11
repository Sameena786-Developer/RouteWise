import React from 'react';
import { Bike, Car, Footprints, Truck } from 'lucide-react';

const VEHICLE_ICONS = {
  CAR: Car,
  MOTORCYCLE: Bike,
  VAN: Truck,
  WALKING: Footprints,
};

/**
 * Travel mode selector driven by GET /routes/config vehicles.
 */
export function VehicleSelector({ vehicles, value, onChange, disabled, fieldError }) {
  return (
    <div className="rw-field">
      <span className="rw-field__label">Vehicle or travel mode</span>
      <div className="rw-segmented" role="group" aria-label="Vehicle or travel mode">
        {vehicles.map((vehicle) => {
          const Icon = VEHICLE_ICONS[vehicle.id] || Car;
          const selected = value === vehicle.id;
          return (
            <button
              key={vehicle.id}
              type="button"
              className={`rw-segmented__item ${selected ? 'is-selected' : ''}`}
              aria-pressed={selected}
              onClick={() => onChange(vehicle.id)}
              disabled={disabled}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{vehicle.label}</span>
            </button>
          );
        })}
      </div>
      {value === 'WALKING' && (
        <p className="rw-field__hint">
          Walking routes do not show fuel or fuel cost, because no fuel is used.
        </p>
      )}
      {fieldError && <p className="rw-field__error">{fieldError}</p>}
    </div>
  );
}
