package com.routewise.route.service;

import com.routewise.common.exception.ApiException;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.RouteOptimizeRequest;
import com.routewise.route.dto.RouteOptimizeResponse;
import com.routewise.route.dto.DeliveryPriority;
import com.routewise.route.dto.PriorityMode;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.optimization.FuelEstimator;
import com.routewise.route.optimization.RouteOptimizationEngine;
import com.routewise.route.provider.RouteDirectionsResult;
import com.routewise.route.provider.RouteMatrixResult;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Orchestrates request validation, matrix retrieval, deterministic route optimization,
 * road geometry fetching, fuel/cost estimation, and baseline comparisons.
 */
@Service
public class RoutePlanningService {

    private final RoutingGatewayService routingGatewayService;
    private final RouteOptimizationEngine optimizationEngine;
    private final FuelEstimator fuelEstimator;

    public RoutePlanningService(
            RoutingGatewayService routingGatewayService,
            RouteOptimizationEngine optimizationEngine,
            FuelEstimator fuelEstimator
    ) {
        this.routingGatewayService = routingGatewayService;
        this.optimizationEngine = optimizationEngine;
        this.fuelEstimator = fuelEstimator;
    }

    public RouteOptimizeResponse optimizeRoute(RouteOptimizeRequest request) {
        if (request.vehicleType() == VehicleType.WALKING && request.priority().requiresFuel()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "VALIDATION_ERROR",
                    "Walking mode does not support minimum fuel or minimum fuel cost priorities"
            );
        }

        boolean roundTrip = Boolean.TRUE.equals(request.roundTrip());
        List<LocationPointDto> originalDestinations = List.copyOf(request.destinations());
        List<DeliveryPriority> deliveryPriorities = request.destinationPriorities();
        if (deliveryPriorities == null) {
            deliveryPriorities = java.util.Collections.nCopies(originalDestinations.size(), DeliveryPriority.MEDIUM);
        }
        List<LocationPointDto> allLocations = new ArrayList<>(1 + originalDestinations.size());
        allLocations.add(request.origin());
        allLocations.addAll(originalDestinations);

        FuelEstimator.ResolvedAssumptions fuelAssumptions = fuelEstimator.resolveAssumptions(
                request.vehicleType(),
                request.efficiencyKmPerLiter(),
                request.fuelPriceInrPerLiter()
        );

        RouteMatrixResult matrix = routingGatewayService.fetchMatrix(allLocations, request.vehicleType());
        validateProviderMatrix(matrix);

        RouteOptimizationEngine.OptimizationResult optResult = optimizationEngine.optimize(
                allLocations,
                matrix,
                request.vehicleType(),
                request.priority(),
                request.shortestPathAlgorithm(),
                roundTrip,
                fuelAssumptions,
                deliveryPriorities,
                request.priorityMode()
        );

        List<LocationPointDto> orderedWaypoints = new ArrayList<>(1 + optResult.optimizedDestinationIndices().size() + (roundTrip ? 1 : 0));
        orderedWaypoints.add(request.origin());
        for (int destIdx : optResult.optimizedDestinationIndices()) {
            orderedWaypoints.add(originalDestinations.get(destIdx));
        }
        if (roundTrip) {
            orderedWaypoints.add(request.origin());
        }

        RouteDirectionsResult directions = routingGatewayService.fetchRoute(orderedWaypoints, request.vehicleType());

        List<RouteOptimizeResponse.OptimizedStop> orderedStops = new ArrayList<>(optResult.optimizedDestinationIndices().size());
        for (int i = 0; i < optResult.optimizedDestinationIndices().size(); i++) {
            int destIdx = optResult.optimizedDestinationIndices().get(i);
            RouteDirectionsResult.LegGeometry leg = directions.legs().get(i);
            Double legFuel = fuelEstimator.estimateFuelLiters(leg.distanceMeters(), fuelAssumptions);
            Double legCost = fuelEstimator.estimateCostInr(legFuel, fuelAssumptions);

            orderedStops.add(new RouteOptimizeResponse.OptimizedStop(
                    i + 1,
                    destIdx + 1,
                    originalDestinations.get(destIdx),
                    DeliveryPriority.fromNullable(deliveryPriorities.get(destIdx)),
                    new RouteOptimizeResponse.RouteLeg(
                            round2(leg.distanceMeters()),
                            round2(leg.durationSeconds()),
                            round3OrNull(legFuel),
                            round2OrNull(legCost),
                            leg.coordinates(),
                            mapSteps(leg.steps())
                    )
            ));
        }

        RouteOptimizeResponse.RouteLeg returnLeg = null;
        if (roundTrip && directions.legs().size() > optResult.optimizedDestinationIndices().size()) {
            RouteDirectionsResult.LegGeometry leg = directions.legs().get(optResult.optimizedDestinationIndices().size());
            Double retFuel = fuelEstimator.estimateFuelLiters(leg.distanceMeters(), fuelAssumptions);
            Double retCost = fuelEstimator.estimateCostInr(retFuel, fuelAssumptions);
            returnLeg = new RouteOptimizeResponse.RouteLeg(
                    round2(leg.distanceMeters()),
                    round2(leg.durationSeconds()),
                    round3OrNull(retFuel),
                    round2OrNull(retCost),
                    leg.coordinates(),
                    mapSteps(leg.steps())
            );
        }

        // Totals are the sum of the same per-leg measurements listed in the results,
        // so the summary distance and duration always match the stop legs.
        double totalDistance = 0.0;
        double totalDuration = 0.0;
        for (RouteDirectionsResult.LegGeometry leg : directions.legs()) {
            totalDistance += requireMetric(leg.distanceMeters(), "road distance");
            totalDuration += requireMetric(leg.durationSeconds(), "travel duration");
        }
        Double totalFuel = fuelEstimator.estimateFuelLiters(totalDistance, fuelAssumptions);
        Double totalCost = fuelEstimator.estimateCostInr(totalFuel, fuelAssumptions);

        Double baseFuel = fuelEstimator.estimateFuelLiters(optResult.baselineDistanceMeters(), fuelAssumptions);
        Double baseCost = fuelEstimator.estimateCostInr(baseFuel, fuelAssumptions);
        double distanceSaved = optResult.baselineDistanceMeters() - optResult.optimizedMatrixDistanceMeters();
        double durationSaved = optResult.baselineDurationSeconds() - optResult.optimizedMatrixDurationSeconds();
        Double optMatrixFuel = fuelEstimator.estimateFuelLiters(optResult.optimizedMatrixDistanceMeters(), fuelAssumptions);
        Double optMatrixCost = fuelEstimator.estimateCostInr(optMatrixFuel, fuelAssumptions);
        Double fuelSaved = (baseFuel != null && optMatrixFuel != null) ? round3OrNull(baseFuel - optMatrixFuel) : null;
        Double costSaved = (baseCost != null && optMatrixCost != null) ? round2OrNull(baseCost - optMatrixCost) : null;

        RouteOptimizeResponse.MapBounds bounds = computeBounds(allLocations, directions.fullPolyline());

        Set<String> warnings = new LinkedHashSet<>();
        warnings.addAll(matrix.warnings());
        warnings.addAll(directions.warnings());

        List<String> limitations = buildLimitations(request.vehicleType(), optResult.exactOptimal());

        RouteOptimizeResponse.ExplanationDto explanation = Boolean.TRUE.equals(request.includeExplanation())
                ? buildExplanation(
                        request,
                        optResult,
                        orderedStops,
                        round2(totalDistance),
                        round2(totalDuration),
                        round2(distanceSaved),
                        round2(durationSaved),
                        limitations
                )
                : null;

        return new RouteOptimizeResponse(
                request.origin(),
                originalDestinations,
                orderedStops,
                returnLeg,
                directions.fullPolyline(),
                bounds,
                new RouteOptimizeResponse.RouteSummary(
                        round2(totalDistance),
                        round2(totalDuration),
                        round3OrNull(totalFuel),
                        round2OrNull(totalCost),
                        new RouteOptimizeResponse.FuelAssumptions(
                                fuelAssumptions.applicable(),
                                fuelAssumptions.efficiencyKmPerLiter(),
                                fuelAssumptions.fuelPriceInrPerLiter(),
                                fuelAssumptions.note()
                        ),
                        new RouteOptimizeResponse.MetricIntegrity(
                                "Sum of provider road-network leg distances (" + directions.providerName() + ")",
                                "Provider static road-network duration estimate (" + directions.providerName() + "); excludes live traffic.",
                                fuelAssumptions.applicable()
                                        ? "Deterministic estimate from road distance and configured vehicle/fuel assumptions."
                                        : "Not applicable for walking mode.",
                                optResult.balancedObjectiveNote()
                        )
                ),
                new RouteOptimizeResponse.BaselineComparison(
                        round2(optResult.baselineDistanceMeters()),
                        round2(optResult.baselineDurationSeconds()),
                        round3OrNull(baseFuel),
                        round2OrNull(baseCost),
                        round2(distanceSaved),
                        round2(durationSaved),
                        fuelSaved,
                        costSaved
                ),
                new RouteOptimizeResponse.OptimizationInfo(
                        request.priority(),
                        PriorityMode.fromNullable(request.priorityMode()),
                        request.vehicleType(),
                        roundTrip,
                        optResult.orderAlgorithm(),
                        optResult.exactOptimal(),
                        optResult.orderAlgorithmNote(),
                        optResult.shortestPathDiagnostics(),
                        new RouteOptimizeResponse.ProviderInfo(
                                directions.providerName(),
                                matrix.fallbackUsed() || directions.fallbackUsed(),
                                List.copyOf(warnings),
                                limitations
                        )
                ),
                buildTrafficInfo(directions),
                explanation
        );
    }

    /**
     * Builds a deterministic explanation from the same backend values returned in the response.
     * No LLM is used, so every statement is grounded in saved route metrics and algorithm metadata.
     */
    private static RouteOptimizeResponse.ExplanationDto buildExplanation(
            RouteOptimizeRequest request,
            RouteOptimizationEngine.OptimizationResult optResult,
            List<RouteOptimizeResponse.OptimizedStop> orderedStops,
            double totalDistance,
            double totalDuration,
            double distanceSaved,
            double durationSaved,
            List<String> limitations
    ) {
        boolean roundTrip = Boolean.TRUE.equals(request.roundTrip());
        List<String> labels = new ArrayList<>();
        labels.add(request.origin().label());
        for (RouteOptimizeResponse.OptimizedStop stop : orderedStops) {
            labels.add(stop.location().label());
        }
        if (roundTrip) {
            labels.add(request.origin().label());
        }
        String orderText = String.join(" -> ", labels);
        String priorityLabel = request.priority().getDisplayName();
        String algorithmLabel = optResult.exactOptimal()
                ? "Held-Karp exact optimization"
                : "Nearest-Neighbour + 2-opt heuristic";

        String summaryText = "This " + request.vehicleType().getDisplayName() + " route starts at "
                + request.origin().label() + ", visits " + orderedStops.size()
                + (orderedStops.size() == 1 ? " stop" : " stops")
                + (roundTrip ? ", and returns to " + request.origin().label() : "")
                + ". Total saved road distance: " + formatDistance(totalDistance)
                + ". Total saved duration: " + formatDuration(totalDuration) + ".";

        String whyFirstStop;
        if (orderedStops.isEmpty()) {
            whyFirstStop = "No stop was ordered.";
        } else {
            RouteOptimizeResponse.OptimizedStop first = orderedStops.get(0);
            whyFirstStop = "The first stop is " + first.location().label()
                    + " with a saved first leg of " + formatDistance(first.legFromPrevious().distanceMeters())
                    + " and " + formatDuration(first.legFromPrevious().durationSeconds())
                    + ". The " + priorityLabel + " objective gave it the lowest total cost from the start among the compared orders.";
        }

        String whySequence = "The " + algorithmLabel + " chose the order " + orderText
                + " using provider road-network distance and duration costs.";

        String priorityAlignment = "Priority " + priorityLabel + " on " + request.vehicleType().getDisplayName()
                + " scores every stop-to-stop move with that objective"
                + (optResult.balancedObjectiveNote() != null && !optResult.balancedObjectiveNote().isBlank()
                        ? ": " + optResult.balancedObjectiveNote()
                        : ".");

        String benefitVsBaseline;
        if (distanceSaved > 0.0 || durationSaved > 0.0) {
            benefitVsBaseline = "Compared with the entered order, this saves "
                    + formatDistance(distanceSaved) + " and " + formatDuration(durationSaved) + ".";
        } else {
            benefitVsBaseline = "The optimized order matches the entered order, so the route metrics show no saving.";
        }

        return new RouteOptimizeResponse.ExplanationDto(
                "DETERMINISTIC_TEMPLATE",
                summaryText,
                whyFirstStop,
                whySequence,
                priorityAlignment,
                benefitVsBaseline,
                String.join(" ", limitations)
        );
    }

    private static String formatDistance(double meters) {
        return String.format(java.util.Locale.ROOT, "%.1f km", meters / 1000.0);
    }

    private static String formatDuration(double seconds) {
        long totalMinutes = Math.round(seconds / 60.0);
        long hours = totalMinutes / 60;
        long minutes = totalMinutes % 60;
        if (hours > 0) {
            return hours + " h " + minutes + " min";
        }
        return minutes + " min";
    }

    /**
     * Rejects provider matrices that contain missing, negative, NaN, or infinite values,
     * so a broken provider answer can never become a wrong distance or fuel figure.
     */
    private static void validateProviderMatrix(RouteMatrixResult matrix) {
        double[][] distances = matrix.distanceMeters();
        double[][] durations = matrix.durationSeconds();
        int n = distances == null ? 0 : distances.length;
        if (n == 0 || durations == null || durations.length != n) {
            throw invalidProviderData("Routing provider returned an incomplete distance matrix");
        }
        for (int i = 0; i < n; i++) {
            if (distances[i] == null || distances[i].length != n
                    || durations[i] == null || durations[i].length != n) {
                throw invalidProviderData("Routing provider returned an incomplete distance matrix row");
            }
            for (int j = 0; j < n; j++) {
                requireMetric(distances[i][j], "road distance");
                requireMetric(durations[i][j], "travel duration");
            }
        }
    }

    private static double requireMetric(double value, String label) {
        if (!Double.isFinite(value) || value < 0.0) {
            throw invalidProviderData("Routing provider returned an invalid " + label + ": " + value);
        }
        return value;
    }

    private static ApiException invalidProviderData(String message) {
        return new ApiException(HttpStatus.BAD_GATEWAY, "PROVIDER_INVALID_DATA", message);
    }

    private static List<RouteOptimizeResponse.RouteStep> mapSteps(
            List<RouteDirectionsResult.RouteStep> steps
    ) {
        if (steps == null) {
            return List.of();
        }
        return steps.stream()
                .map(step -> new RouteOptimizeResponse.RouteStep(
                        step.instruction(),
                        step.roadName(),
                        step.maneuver(),
                        round2(step.distanceMeters()),
                        round2(step.durationSeconds())
                ))
                .toList();
    }

    private static List<String> buildLimitations(VehicleType vehicleType, boolean exactOptimal) {
        List<String> limitations = new ArrayList<>();
        limitations.add("Travel durations rely on provider road-speed models and do not reflect live traffic, weather, or temporary road closures.");
        if (!exactOptimal) {
            limitations.add("More than 12 destinations used Nearest-Neighbour + 2-opt heuristic; global optimality is not mathematically guaranteed.");
        }
        if (vehicleType.isMotorized()) {
            limitations.add("Fuel consumption and fuel cost are calculated estimates from static efficiency and fuel-price assumptions, not live pump prices or telemetry.");
        }
        return limitations;
    }

    private static RouteOptimizeResponse.MapBounds computeBounds(
            List<LocationPointDto> locations,
            List<double[]> polyline
    ) {
        double minLat = Double.POSITIVE_INFINITY;
        double minLon = Double.POSITIVE_INFINITY;
        double maxLat = Double.NEGATIVE_INFINITY;
        double maxLon = Double.NEGATIVE_INFINITY;

        for (LocationPointDto loc : locations) {
            minLat = Math.min(minLat, loc.latitude());
            minLon = Math.min(minLon, loc.longitude());
            maxLat = Math.max(maxLat, loc.latitude());
            maxLon = Math.max(maxLon, loc.longitude());
        }
        for (double[] pt : polyline) {
            if (pt.length >= 2) {
                minLat = Math.min(minLat, pt[0]);
                minLon = Math.min(minLon, pt[1]);
                maxLat = Math.max(maxLat, pt[0]);
                maxLon = Math.max(maxLon, pt[1]);
            }
        }
        return new RouteOptimizeResponse.MapBounds(minLat, minLon, maxLat, maxLon);
    }

    private static RouteOptimizeResponse.TrafficInfo buildTrafficInfo(RouteDirectionsResult directions) {
        String provider = directions.providerName();
        boolean available = "tomtom".equalsIgnoreCase(provider) && !directions.fallbackUsed();
        double delaySeconds = directions.trafficDelaySeconds();
        double delayMinutes = Math.round((delaySeconds / 60.0) * 10.0) / 10.0;
        String status;
        String color;
        String message;
        if (!available) {
            status = "UNAVAILABLE";
            color = "GREY";
            message = "Live traffic unavailable – using standard routing.";
        } else if (delaySeconds <= 60.0) {
            status = "NORMAL";
            color = "GREEN";
            message = "Live traffic is flowing normally.";
        } else if (delaySeconds <= 300.0) {
            status = "MODERATE";
            color = "YELLOW";
            message = "Moderate traffic delay detected.";
        } else {
            status = "HEAVY";
            color = "RED";
            message = "Heavy traffic delay detected.";
        }
        return new RouteOptimizeResponse.TrafficInfo(
                available,
                status,
                color,
                delayMinutes,
                message,
                java.time.Instant.now().toString()
        );
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static Double round2OrNull(Double value) {
        return value == null ? null : Math.round(value * 100.0) / 100.0;
    }

    private static Double round3OrNull(Double value) {
        return value == null ? null : Math.round(value * 1000.0) / 1000.0;
    }
}
