package com.routewise.route.dto;

import java.util.List;

/**
 * Immutable response containing the optimized visiting sequence, provider-derived route geometry,
 * documented estimates, baseline comparison, and grounded explanation.
 */
public record RouteOptimizeResponse(
        LocationPointDto origin,
        List<LocationPointDto> originalDestinations,
        List<OptimizedStop> orderedStops,
        RouteLeg returnLegToOrigin,
        List<double[]> fullPolyline,
        MapBounds bounds,
        RouteSummary summary,
        BaselineComparison baselineComparison,
        OptimizationInfo optimizationInfo,
        TrafficInfo traffic,
        ExplanationDto explanation
) {
    public record OptimizedStop(
            int visitOrder,
            int inputOrder,
            LocationPointDto location,
            DeliveryPriority deliveryPriority,
            RouteLeg legFromPrevious
    ) {
    }

    public record RouteLeg(
            double distanceMeters,
            double durationSeconds,
            Double estimatedFuelLiters,
            Double estimatedCostInr,
            List<double[]> coordinates,
            List<RouteStep> steps
    ) {
    }

    /**
     * Provider-returned navigation step for turn-by-turn display.
     */
    public record RouteStep(
            String instruction,
            String roadName,
            String maneuver,
            double distanceMeters,
            double durationSeconds
    ) {
    }

    public record MapBounds(
            double minLat,
            double minLon,
            double maxLat,
            double maxLon
    ) {
    }

    public record RouteSummary(
            double totalDistanceMeters,
            double totalDurationSeconds,
            Double estimatedFuelLiters,
            Double estimatedCostInr,
            FuelAssumptions fuelAssumptions,
            MetricIntegrity metricIntegrity
    ) {
    }

    public record FuelAssumptions(
            boolean applicable,
            Double efficiencyKmPerLiter,
            Double fuelPriceInrPerLiter,
            String note
    ) {
    }

    public record MetricIntegrity(
            String distanceSource,
            String durationSource,
            String fuelAndCostSource,
            String balancedObjectiveNote
    ) {
    }

    public record BaselineComparison(
            double asEnteredDistanceMeters,
            double asEnteredDurationSeconds,
            Double asEnteredFuelLiters,
            Double asEnteredCostInr,
            double distanceSavedMeters,
            double durationSavedSeconds,
            Double fuelSavedLiters,
            Double costSavedInr
    ) {
    }

    public record OptimizationInfo(
            OptimizationPriority priority,
            PriorityMode priorityMode,
            VehicleType vehicleType,
            boolean roundTrip,
            String orderAlgorithm,
            boolean exactOptimal,
            String orderAlgorithmNote,
            ShortestPathDiagnostics shortestPathDiagnostics,
            ProviderInfo providerInfo
    ) {
    }

    public record ShortestPathDiagnostics(
            String selectedAlgorithm,
            int graphNodeCount,
            int graphEdgeCount,
            int dijkstraNodesExplored,
            int aStarNodesExplored,
            long dijkstraTimeMicros,
            long aStarTimeMicros,
            String comparisonNote
    ) {
    }

    public record ProviderInfo(
            String routingProvider,
            boolean fallbackUsed,
            List<String> warnings,
            List<String> limitations
    ) {
    }

    public record TrafficInfo(
            boolean available,
            String status,
            String color,
            double delayMinutes,
            String message,
            String lastUpdated
    ) {
    }

    public record ExplanationDto(
            String source,
            String summaryText,
            String whyFirstStop,
            String whySequence,
            String priorityAlignment,
            String benefitVsBaseline,
            String limitations
    ) {
    }
}
