package com.routewise.trip.controller;

import com.routewise.auth.entity.User;
import com.routewise.common.exception.ApiException;
import com.routewise.common.response.ApiResponse;
import com.routewise.trip.dto.SaveTripRequest;
import com.routewise.trip.dto.TripResponse;
import com.routewise.trip.dto.TripStopResponse;
import com.routewise.trip.dto.TripSummaryResponse;
import com.routewise.trip.service.TripService;
import com.routewise.trip.service.TripService.SaveTripResult;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes explicit trip saving, trip history, active trip lookup, and delivery status updates.
 */
@RestController
@RequestMapping("/api/v1/trips")
public class TripController {

    private final TripService tripService;

    public TripController(TripService tripService) {
        this.tripService = tripService;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<TripResponse>> saveTrip(
            @AuthenticationPrincipal User principal,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody SaveTripRequest request
    ) {
        User user = requireUser(principal);
        SaveTripResult result = tripService.saveTrip(user.getId(), idempotencyKey, request);
        if (result.created()) {
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(ApiResponse.ok("Trip saved successfully", result.trip()));
        }
        return ResponseEntity.ok(ApiResponse.ok("Trip already saved", result.trip()));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<TripSummaryResponse>>> listTrips(
            @AuthenticationPrincipal User principal
    ) {
        User user = requireUser(principal);
        return ResponseEntity.ok(ApiResponse.ok("Trips retrieved", tripService.listTrips(user.getId())));
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<TripResponse>> getActiveTrip(
            @AuthenticationPrincipal User principal
    ) {
        User user = requireUser(principal);
        return ResponseEntity.ok(ApiResponse.ok("Active trip retrieved", tripService.getActiveTrip(user.getId())));
    }

    @GetMapping("/{tripId}")
    public ResponseEntity<ApiResponse<TripResponse>> getTrip(
            @AuthenticationPrincipal User principal,
            @PathVariable Long tripId
    ) {
        User user = requireUser(principal);
        return ResponseEntity.ok(ApiResponse.ok("Trip retrieved", tripService.getTrip(user.getId(), tripId)));
    }

    @PatchMapping("/{tripId}/stops/{stopId}/delivered")
    public ResponseEntity<ApiResponse<TripStopResponse>> markStopDelivered(
            @AuthenticationPrincipal User principal,
            @PathVariable Long tripId,
            @PathVariable Long stopId
    ) {
        User user = requireUser(principal);
        TripStopResponse stop = tripService.markStopDelivered(user.getId(), tripId, stopId);
        return ResponseEntity.ok(ApiResponse.ok("Stop marked as delivered", stop));
    }

    private static User requireUser(User principal) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Authentication required");
        }
        return principal;
    }
}
