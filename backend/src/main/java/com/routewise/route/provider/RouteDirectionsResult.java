package com.routewise.route.provider;

import java.util.List;

/**
 * Provider-derived multi-leg road geometry and per-leg distance/duration measurements.
 */
public record RouteDirectionsResult(
        double totalDistanceMeters,
        double totalDurationSeconds,
        List<LegGeometry> legs,
        List<double[]> fullPolyline,
        String providerName,
        boolean fallbackUsed,
        List<String> warnings,
        double trafficDelaySeconds
) {
    public RouteDirectionsResult(
            double totalDistanceMeters,
            double totalDurationSeconds,
            List<LegGeometry> legs,
            List<double[]> fullPolyline,
            String providerName,
            boolean fallbackUsed,
            List<String> warnings
    ) {
        this(totalDistanceMeters, totalDurationSeconds, legs, fullPolyline, providerName, fallbackUsed, warnings, 0.0);
    }
    public record LegGeometry(
            double distanceMeters,
            double durationSeconds,
            List<double[]> coordinates,
            List<RouteStep> steps
    ) {
        public LegGeometry(double distanceMeters, double durationSeconds, List<double[]> coordinates) {
            this(distanceMeters, durationSeconds, coordinates, List.of());
        }
    }

    /**
     * One provider-returned navigation step. Instructions are provider text, never generated here.
     */
    public record RouteStep(
            String instruction,
            String roadName,
            String maneuver,
            double distanceMeters,
            double durationSeconds
    ) {
    }
}
