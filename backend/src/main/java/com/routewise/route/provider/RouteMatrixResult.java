package com.routewise.route.provider;

import java.util.List;

/**
 * Provider-derived road-network distance and duration matrices across all N locations.
 */
public record RouteMatrixResult(
        double[][] distanceMeters,
        double[][] durationSeconds,
        String providerName,
        boolean fallbackUsed,
        List<String> warnings
) {
}
