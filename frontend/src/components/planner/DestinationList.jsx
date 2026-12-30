import React, { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { LocationAutocomplete } from './LocationAutocomplete';

/**
 * Ordered delivery stop inputs. Stops can be dragged or moved with the arrow buttons.
 * The entered order is preserved and sent to the backend, which compares it against
 * the optimized order.
 */
export function DestinationList({
  destinations,
  maxDestinations,
  minQueryLength,
  errors,
  disabled,
  onSelect,
  onClear,
  onAdd,
  onRemove,
  onMove,
  onDeliveryPriorityChange,
  typing = null,
}) {
  const atLimit = destinations.length >= maxDestinations;
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

  function errorFor(index) {
    return errors.find((item) => item.field === `destination-${index}`)?.message;
  }

  function handleDrop(index) {
    setOverIndex(null);
    if (dragIndex === null || dragIndex === index) {
      setDragIndex(null);
      return;
    }
    onMove(dragIndex, index);
    setDragIndex(null);
  }

  return (
    <div className="rw-stops">
      <div className="rw-stops__header">
        <span className="rw-stops__title">Delivery destinations</span>
        <span className="rw-stops__count">
          {destinations.length} / {maxDestinations}
        </span>
      </div>

      <ol className="rw-stops__list">
        {destinations.map((stop, index) => (
          <li
            className={`rw-stops__item ${dragIndex === index ? 'is-dragging' : ''} ${
              overIndex === index && dragIndex !== null && dragIndex !== index ? 'is-drop-target' : ''
            }`}
            key={stop.id}
            onDragOver={(event) => {
              if (dragIndex === null) {
                return;
              }
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setOverIndex(index);
            }}
            onDragLeave={() => setOverIndex((value) => (value === index ? null : value))}
            onDrop={(event) => {
              event.preventDefault();
              handleDrop(index);
            }}
          >
            <span
              className="rw-stops__handle"
              draggable={!disabled}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(index));
                setDragIndex(index);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              title="Drag to reorder"
              aria-hidden="true"
            >
              <GripVertical size={14} />
            </span>
            <span className="rw-stops__index" aria-hidden="true">
              {index + 1}
            </span>
            <div className="rw-stops__field">
              <label className="rw-stops__priority">
                <span>Priority</span>
                <select
                  className="rw-select rw-select--compact"
                  value={stop.deliveryPriority || 'MEDIUM'}
                  onChange={(event) =>
                    onDeliveryPriorityChange?.(stop.id, event.target.value)
                  }
                  disabled={disabled}
                  aria-label={`Delivery priority for stop ${index + 1}`}
                >
                  <option value="HIGH">High (urgent)</option>
                  <option value="MEDIUM">Medium (normal)</option>
                  <option value="LOW">Low (non-urgent)</option>
                </select>
              </label>
              <LocationAutocomplete
                id={`destination-${stop.id}`}
                label={`Stop ${index + 1}`}
                placeholder="Search delivery stop"
                value={stop.location}
                onSelect={(suggestion) => onSelect(stop.id, suggestion)}
                onClear={() => onClear(stop.id)}
                minQueryLength={minQueryLength}
                disabled={disabled}
                fieldError={errorFor(index)}
                typingText={typing?.stopId === stop.id ? typing.text : null}
              />
            </div>
            <div className="rw-stops__actions">
              <button
                type="button"
                className="rw-icon-button"
                onClick={() => onMove(index, index - 1)}
                disabled={disabled || index === 0}
                aria-label={`Move stop ${index + 1} up`}
                title="Move up"
              >
                <ArrowUp size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="rw-icon-button"
                onClick={() => onMove(index, index + 1)}
                disabled={disabled || index === destinations.length - 1}
                aria-label={`Move stop ${index + 1} down`}
                title="Move down"
              >
                <ArrowDown size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="rw-icon-button rw-icon-button--danger"
                onClick={() => onRemove(stop.id)}
                disabled={disabled}
                aria-label={
                  destinations.length <= 1 ? `Clear stop ${index + 1}` : `Remove stop ${index + 1}`
                }
                title={destinations.length <= 1 ? 'Clear this stop' : 'Remove stop'}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ol>

      {errors.find((item) => item.field === 'destinations') && (
        <p className="rw-field__error">{errors.find((item) => item.field === 'destinations').message}</p>
      )}

      <button
        type="button"
        className="rw-add-stop"
        onClick={onAdd}
        disabled={disabled || atLimit}
      >
        <Plus size={15} aria-hidden="true" />
        {atLimit ? `Destination limit reached (${maxDestinations})` : 'Add destination'}
      </button>
    </div>
  );
}
