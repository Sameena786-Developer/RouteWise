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
        List<String> warnings
) {
    public record LegGeometry(
            double distanceMeters,
            double durationSeconds,
            List<double[]> coordinates
    ) {
    }
}
