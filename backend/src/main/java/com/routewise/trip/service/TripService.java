package com.routewise.trip.service;

import com.routewise.auth.entity.User;
import com.routewise.auth.repository.UserRepository;
import com.routewise.common.exception.ApiException;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.trip.dto.SaveTripRequest;
import com.routewise.trip.dto.TripResponse;
import com.routewise.trip.dto.TripStopResponse;
import com.routewise.trip.dto.TripSummaryResponse;
import com.routewise.trip.entity.DeliveryStatus;
import com.routewise.trip.entity.Trip;
import com.routewise.trip.entity.TripStatus;
import com.routewise.trip.entity.TripStop;
import com.routewise.trip.repository.TripRepository;
import com.routewise.trip.repository.TripStopRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * Manages saved trips, active-trip switching, idempotent saves, and delivery status updates.
 * Trips store the route engine response that the user explicitly saved; routes are never recalculated here.
 */
@Service
public class TripService {

    private static final double TOTAL_TOLERANCE_METERS = 1.0;
    private static final double TOTAL_TOLERANCE_SECONDS = 1.0;

    private final TripRepository tripRepository;
    private final TripStopRepository tripStopRepository;
    private final UserRepository userRepository;

    public TripService(
            TripRepository tripRepository,
            TripStopRepository tripStopRepository,
            UserRepository userRepository
    ) {
        this.tripRepository = tripRepository;
        this.tripStopRepository = tripStopRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public SaveTripResult saveTrip(Long userId, String headerIdempotencyKey, SaveTripRequest request) {
        validateRequest(request);

        String idempotencyKey = resolveIdempotencyKey(headerIdempotencyKey, request.idempotencyKey());

        // Serialize all saves for this user before any normal read, so the transaction snapshot
        // cannot be older than the previous save. Both lookups below are locking reads.
        tripRepository.lockUserRow(userId);

        boolean roundTrip = Boolean.TRUE.equals(request.roundTrip());
        String fingerprint = computeFingerprint(request, roundTrip);

        if (idempotencyKey != null) {
            Optional<Trip> existingByKey =
                    tripRepository.findByUserIdAndIdempotencyKeyForUpdate(userId, idempotencyKey);
            if (existingByKey.isPresent()) {
                Trip existing = existingByKey.get();
                if (!existing.getRequestFingerprint().equals(fingerprint)) {
                    throw new ApiException(
                            HttpStatus.CONFLICT,
                            "IDEMPOTENCY_CONFLICT",
                            "This idempotency key was already used with a different route"
                    );
                }
                return new SaveTripResult(toTripResponse(existing), false);
            }
        }

        Optional<Trip> existingActive =
                tripRepository.findByUserIdAndStatusForUpdate(userId, TripStatus.ACTIVE);
        if (existingActive.isPresent()) {
            Trip activeTrip = existingActive.get();
            if (activeTrip.getRequestFingerprint().equals(fingerprint)) {
                // Same route saved again without an idempotency key; return the active trip.
                return new SaveTripResult(toTripResponse(activeTrip), false);
            }
            Instant now = Instant.now();
            activeTrip.markCompleted(now);
            tripRepository.save(activeTrip);
        }

        User user = userRepository.getReferenceById(userId);
        Trip trip = new Trip(
                user,
                request.vehicleType(),
                roundTrip,
                request.origin(),
                request.totalDistanceMeters(),
                request.totalDurationSeconds(),
                idempotencyKey,
                fingerprint
        );
        for (SaveTripRequest.SavedStop stop : request.orderedStops()) {
            trip.addStop(new TripStop(
                    stop.visitOrder(),
                    stop.inputOrder(),
                    stop.location(),
                    stop.legDistanceMeters(),
                    stop.legDurationSeconds()
            ));
        }

        try {
            Trip saved = tripRepository.saveAndFlush(trip);
            return new SaveTripResult(toTripResponse(saved), true);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_TRIP",
                    "A trip with this idempotency key already exists"
            );
        }
    }

    @Transactional(readOnly = true)
    public List<TripSummaryResponse> listTrips(Long userId) {
        return tripRepository.findByUser_IdOrderByCreatedAtDesc(userId).stream()
                .map(TripService::toSummaryResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public TripResponse getActiveTrip(Long userId) {
        Trip trip = tripRepository.findByUser_IdAndStatus(userId, TripStatus.ACTIVE)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "NO_ACTIVE_TRIP",
                        "No active trip found for this user"
                ));
        return toTripResponse(trip);
    }

    @Transactional(readOnly = true)
    public TripResponse getTrip(Long userId, Long tripId) {
        Trip trip = tripRepository.findByIdAndUser_Id(tripId, userId)
                .orElseThrow(TripService::tripNotFound);
        return toTripResponse(trip);
    }

    @Transactional
    public TripStopResponse markStopDelivered(Long userId, Long tripId, Long stopId) {
        // Lock in the same user -> trip order as saveTrip so the two paths cannot deadlock.
        tripRepository.lockUserRow(userId);

        Trip trip = tripRepository.findByUserIdAndIdForUpdate(userId, tripId)
                .orElseThrow(TripService::tripNotFound);

        requireOwnedStop(trip, stopId);

        if (trip.getStatus() != TripStatus.ACTIVE) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "TRIP_NOT_ACTIVE",
                    "Only stops of the active trip can be marked as delivered"
            );
        }

        TripStop stop = tripStopRepository.findByIdAndTripIdForUpdate(stopId, tripId)
                .orElseThrow(TripService::stopNotFound);

        if (stop.getDeliveryStatus() != DeliveryStatus.DELIVERED) {
            Instant now = Instant.now();
            stop.markDelivered(now);
            trip.touchUpdatedAt(now);
            tripRepository.saveAndFlush(trip);
        }
        return toStopResponse(stop);
    }

    /**
     * Checks the stop exists inside the owned trip before any other state check,
     * so a stop id from another trip is reported as STOP_NOT_FOUND.
     */
    private static void requireOwnedStop(Trip trip, Long stopId) {
        boolean belongsToTrip = trip.getStops().stream()
                .anyMatch(candidate -> candidate.getId().equals(stopId));
        if (!belongsToTrip) {
            throw stopNotFound();
        }
    }

    private static void validateRequest(SaveTripRequest request) {
        List<SaveTripRequest.SavedStop> stops = request.orderedStops();
        int count = stops.size();

        requireFinite(request.origin().latitude(), "origin.latitude");
        requireFinite(request.origin().longitude(), "origin.longitude");
        double totalDistance = requireFinite(request.totalDistanceMeters(), "totalDistanceMeters");
        double totalDuration = requireFinite(request.totalDurationSeconds(), "totalDurationSeconds");

        Set<Integer> visitOrders = new HashSet<>();
        Set<Integer> inputOrders = new HashSet<>();
        double sumLegDistance = 0.0;
        double sumLegDuration = 0.0;
        for (SaveTripRequest.SavedStop stop : stops) {
            if (stop == null) {
                throw validationError("orderedStops must not contain null entries");
            }
            if (stop.location() == null) {
                throw validationError("orderedStops: stop location is required");
            }
            if (stop.visitOrder() == null || stop.visitOrder() > count) {
                throw validationError("orderedStops: visitOrder must be between 1 and " + count);
            }
            if (!visitOrders.add(stop.visitOrder())) {
                throw validationError("orderedStops: visitOrder values must be unique");
            }
            if (stop.inputOrder() == null || stop.inputOrder() > count) {
                throw validationError("orderedStops: inputOrder must be between 1 and " + count);
            }
            if (!inputOrders.add(stop.inputOrder())) {
                throw validationError("orderedStops: inputOrder values must be unique");
            }
            requireFinite(stop.location().latitude(), "stop latitude");
            requireFinite(stop.location().longitude(), "stop longitude");
            sumLegDistance += requireFinite(stop.legDistanceMeters(), "legDistanceMeters");
            sumLegDuration += requireFinite(stop.legDurationSeconds(), "legDurationSeconds");
        }

        boolean roundTrip = Boolean.TRUE.equals(request.roundTrip());
        if (!roundTrip && Math.abs(totalDistance - sumLegDistance) > TOTAL_TOLERANCE_METERS) {
            throw validationError("totalDistanceMeters must equal the sum of the stop leg distances");
        }
        if (roundTrip && totalDistance + TOTAL_TOLERANCE_METERS < sumLegDistance) {
            throw validationError("totalDistanceMeters must include all stop leg distances");
        }
        if (!roundTrip && Math.abs(totalDuration - sumLegDuration) > TOTAL_TOLERANCE_SECONDS) {
            throw validationError("totalDurationSeconds must equal the sum of the stop leg durations");
        }
        if (roundTrip && totalDuration + TOTAL_TOLERANCE_SECONDS < sumLegDuration) {
            throw validationError("totalDurationSeconds must include all stop leg durations");
        }
    }

    private static double requireFinite(Double value, String field) {
        if (value == null || !Double.isFinite(value)) {
            throw validationError(field + " must be a finite number");
        }
        return value;
    }

    private static String resolveIdempotencyKey(String headerKey, String bodyKey) {
        String candidate = StringUtils.hasText(headerKey) ? headerKey : bodyKey;
        if (!StringUtils.hasText(candidate)) {
            return null;
        }
        String trimmed = candidate.trim();
        if (trimmed.length() > 100) {
            throw validationError("idempotencyKey must not exceed 100 characters");
        }
        return trimmed;
    }

    private static String computeFingerprint(SaveTripRequest request, boolean roundTrip) {
        StringBuilder builder = new StringBuilder();
        LocationPointDto origin = request.origin();
        builder.append("vehicle=").append(request.vehicleType().name())
                .append("|roundTrip=").append(roundTrip)
                .append("|origin=").append(origin.label().trim())
                .append('|').append(formatCoord(origin.latitude()))
                .append('|').append(formatCoord(origin.longitude()))
                .append("|totalDistance=").append(formatMetric(request.totalDistanceMeters()))
                .append("|totalDuration=").append(formatMetric(request.totalDurationSeconds()));
        for (SaveTripRequest.SavedStop stop : request.orderedStops()) {
            LocationPointDto location = stop.location();
            builder.append("|stop=").append(stop.visitOrder())
                    .append(':').append(stop.inputOrder())
                    .append(':').append(location.label().trim())
                    .append(':').append(formatCoord(location.latitude()))
                    .append(':').append(formatCoord(location.longitude()))
                    .append(':').append(formatMetric(stop.legDistanceMeters()))
                    .append(':').append(formatMetric(stop.legDurationSeconds()));
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(builder.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }

    private static String formatCoord(double value) {
        return String.format(Locale.ROOT, "%.6f", value);
    }

    private static String formatMetric(double value) {
        return String.format(Locale.ROOT, "%.2f", value);
    }

    private static ApiException validationError(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", message);
    }

    private static ApiException tripNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "TRIP_NOT_FOUND", "Trip not found");
    }

    private static ApiException stopNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "STOP_NOT_FOUND", "Stop not found in this trip");
    }

    private static TripResponse toTripResponse(Trip trip) {
        List<TripStopResponse> stops = trip.getStops().stream()
                .map(TripService::toStopResponse)
                .toList();
        int deliveredCount = (int) trip.getStops().stream()
                .filter(stop -> stop.getDeliveryStatus() == DeliveryStatus.DELIVERED)
                .count();
        return new TripResponse(
                trip.getId(),
                trip.getStatus(),
                trip.getVehicleType(),
                trip.isRoundTrip(),
                toOrigin(trip),
                trip.getTotalDistanceMeters(),
                trip.getTotalDurationSeconds(),
                trip.getStops().size(),
                deliveredCount,
                trip.getCreatedAt(),
                trip.getUpdatedAt(),
                trip.getCompletedAt(),
                stops
        );
    }

    private static TripSummaryResponse toSummaryResponse(Trip trip) {
        int deliveredCount = (int) trip.getStops().stream()
                .filter(stop -> stop.getDeliveryStatus() == DeliveryStatus.DELIVERED)
                .count();
        return new TripSummaryResponse(
                trip.getId(),
                trip.getStatus(),
                trip.getVehicleType(),
                trip.isRoundTrip(),
                toOrigin(trip),
                trip.getTotalDistanceMeters(),
                trip.getTotalDurationSeconds(),
                trip.getStops().size(),
                deliveredCount,
                trip.getCreatedAt(),
                trip.getCompletedAt()
        );
    }

    private static TripStopResponse toStopResponse(TripStop stop) {
        return new TripStopResponse(
                stop.getId(),
                stop.getStopSequence(),
                stop.getInputOrder(),
                new LocationPointDto(
                        stop.getLabel(),
                        stop.getFormattedAddress(),
                        stop.getLatitude(),
                        stop.getLongitude(),
                        stop.getPlaceId(),
                        stop.getState(),
                        stop.getCountryCode()
                ),
                stop.getLegDistanceMeters(),
                stop.getLegDurationSeconds(),
                stop.getDeliveryStatus(),
                stop.getDeliveredAt()
        );
    }

    private static LocationPointDto toOrigin(Trip trip) {
        return new LocationPointDto(
                trip.getOriginLabel(),
                trip.getOriginFormattedAddress(),
                trip.getOriginLatitude(),
                trip.getOriginLongitude(),
                trip.getOriginPlaceId(),
                trip.getOriginState(),
                trip.getOriginCountryCode()
        );
    }

    public record SaveTripResult(TripResponse trip, boolean created) {
    }
}
