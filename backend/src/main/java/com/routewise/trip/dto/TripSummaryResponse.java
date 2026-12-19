package com.routewise.trip.dto;

import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import com.routewise.trip.entity.TripStatus;
import java.time.Instant;

public record TripSummaryResponse(
        Long id,
        TripStatus status,
        VehicleType vehicleType,
        boolean roundTrip,
        LocationPointDto origin,
        double totalDistanceMeters,
        double totalDurationSeconds,
        int stopCount,
        int deliveredStopCount,
        Instant createdAt,
        Instant completedAt
) {
}
