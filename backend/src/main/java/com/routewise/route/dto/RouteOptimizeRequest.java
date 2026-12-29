package com.routewise.route.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Request payload for deterministic multi-destination route optimization.
 */
public record RouteOptimizeRequest(
        @NotNull(message = "Origin location is required")
        @Valid
        LocationPointDto origin,

        @NotEmpty(message = "At least one destination is required")
        @Size(max = 25, message = "A maximum of 25 destinations is supported per request")
        List<@Valid LocationPointDto> destinations,

        @Size(max = 25, message = "A maximum of 25 delivery priorities is supported per request")
        List<DeliveryPriority> destinationPriorities,

        @NotNull(message = "Vehicle or travel mode is required")
        VehicleType vehicleType,

        @NotNull(message = "Optimization priority is required")
        OptimizationPriority priority,

        ShortestPathAlgorithm shortestPathAlgorithm,

        Boolean roundTrip,

        @DecimalMin(value = "1.0", message = "Fuel price must be at least 1 INR/L")
        @DecimalMax(value = "500.0", message = "Fuel price must not exceed 500 INR/L")
        Double fuelPriceInrPerLiter,

        @DecimalMin(value = "1.0", message = "Fuel efficiency must be at least 1 km/L")
        @DecimalMax(value = "150.0", message = "Fuel efficiency must not exceed 150 km/L")
        Double efficiencyKmPerLiter,

        Boolean includeExplanation,

        PriorityMode priorityMode
) {
    public RouteOptimizeRequest(
            LocationPointDto origin,
            List<LocationPointDto> destinations,
            VehicleType vehicleType,
            OptimizationPriority priority,
            ShortestPathAlgorithm shortestPathAlgorithm,
            Boolean roundTrip,
            Double fuelPriceInrPerLiter,
            Double efficiencyKmPerLiter,
            Boolean includeExplanation
    ) {
        this(origin, destinations, null, vehicleType, priority, shortestPathAlgorithm, roundTrip,
                fuelPriceInrPerLiter, efficiencyKmPerLiter, includeExplanation, null);
    }

    @AssertTrue(message = "Delivery priority list must match the destination count when it is provided")
    public boolean isDestinationPriorityCountValid() {
        if (destinationPriorities == null) {
            return true;
        }
        return destinationPriorities.size() == destinations.size();
    }

    @AssertTrue(message = "Walking mode does not support minimum fuel or minimum fuel cost priorities")
    public boolean isWalkingPriorityValid() {
        if (vehicleType == VehicleType.WALKING && priority != null && priority.requiresFuel()) {
            return false;
        }
        return true;
    }
}
