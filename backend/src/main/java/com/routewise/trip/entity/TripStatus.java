package com.routewise.trip.entity;

/**
 * Lifecycle state of a saved trip. A user has at most one ACTIVE trip at a time.
 */
public enum TripStatus {
    ACTIVE,
    COMPLETED
}
