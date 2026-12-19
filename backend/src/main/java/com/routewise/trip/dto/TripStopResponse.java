package com.routewise.trip.dto;

import com.routewise.route.dto.LocationPointDto;
import com.routewise.trip.entity.DeliveryStatus;
import java.time.Instant;

public record TripStopResponse(
        Long id,
        int stopSequence,
        int inputOrder,
        LocationPointDto location,
        double legDistanceMeters,
        double legDurationSeconds,
        DeliveryStatus deliveryStatus,
        Instant deliveredAt
) {
}
