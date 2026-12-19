package com.routewise.trip.dto;

import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Explicit request to save the output of an existing route optimization.
 * The backend stores this snapshot and does not call the routing engine again.
 */
public record SaveTripRequest(
        @Size(max = 100, message = "Idempotency key must not exceed 100 characters")
        String idempotencyKey,

        @NotNull(message = "Origin location is required")
        @Valid
        LocationPointDto origin,

        @NotNull(message = "Vehicle or travel mode is required")
        VehicleType vehicleType,

        Boolean roundTrip,

        @NotNull(message = "Total distance is required")
        @DecimalMin(value = "0.0", message = "Total distance must not be negative")
        Double totalDistanceMeters,

        @NotNull(message = "Total duration is required")
        @DecimalMin(value = "0.0", message = "Total duration must not be negative")
        Double totalDurationSeconds,

        @NotEmpty(message = "At least one ordered stop is required")
        @Size(max = 25, message = "A maximum of 25 stops is supported per trip")
        List<@NotNull(message = "Stop must not be null") @Valid SavedStop> orderedStops
) {
    public record SavedStop(
            @NotNull(message = "Visit order is required")
            @Min(value = 1, message = "Visit order must start at 1")
            Integer visitOrder,

            @NotNull(message = "Input order is required")
            @Min(value = 1, message = "Input order must start at 1")
            Integer inputOrder,

            @NotNull(message = "Stop location is required")
            @Valid
            LocationPointDto location,

            @NotNull(message = "Leg distance is required")
            @DecimalMin(value = "0.0", message = "Leg distance must not be negative")
            Double legDistanceMeters,

            @NotNull(message = "Leg duration is required")
            @DecimalMin(value = "0.0", message = "Leg duration must not be negative")
            Double legDurationSeconds
    ) {
    }
}
