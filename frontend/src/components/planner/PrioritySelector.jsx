import React from 'react';
import { Clock, Fuel, IndianRupee, Route, Scale } from 'lucide-react';

const PRIORITY_ICONS = {
  MIN_TIME: Clock,
  MIN_DISTANCE: Route,
  MIN_FUEL: Fuel,
  MIN_COST: IndianRupee,
  BALANCED: Scale,
};

/**
 * Optimization priority selector. Fuel and cost options are disabled for walking.
 */
export function PrioritySelector({ priorities, value, onChange, vehicleType, disabled }) {
  return (
    <div className="rw-field">
      <span className="rw-field__label">Optimization priority</span>
      <div className="rw-priorities" role="group" aria-label="Optimization priority">
        {priorities.map((priority) => {
          const Icon = PRIORITY_ICONS[priority.id] || Route;
          const selected = value === priority.id;
          const walkingBlocked = vehicleType === 'WALKING' && priority.allowedForWalking === false;
          return (
            <button
              key={priority.id}
              type="button"
              className={`rw-priority ${selected ? 'is-selected' : ''}`}
              aria-pressed={selected}
              onClick={() => onChange(priority.id)}
              disabled={disabled || walkingBlocked}
              title={
                walkingBlocked
                  ? 'Not available for walking, because walking uses no fuel.'
                  : priority.label
              }
            >
              <Icon size={15} aria-hidden="true" />
              <span>{priority.label}</span>
            </button>
          );
        })}
      </div>
      {vehicleType === 'WALKING' && (
        <p className="rw-field__hint">
          Fuel and cost priorities are disabled in walking mode.
        </p>
      )}
    </div>
  );
}
