package com.routewise.route.dto;

import java.util.List;
import java.util.Map;

/**
 * Public non-secret configuration and capability metadata for the RouteWise planner UI.
 */
public record RouteConfigResponse(
        List<VehicleOption> vehicles,
        List<PriorityOption> priorities,
        FuelDefaults fuelDefaults,
        ProviderStatus providerStatus,
        Limits limits,
        String mapAttribution
) {
    public record VehicleOption(
            VehicleType id,
            String label,
            boolean motorized,
            Double defaultEfficiencyKmPerLiter
    ) {
    }

    public record PriorityOption(
            OptimizationPriority id,
            String label,
            boolean allowedForWalking
    ) {
    }

    public record FuelDefaults(
            double defaultPriceInrPerLiter,
            Map<String, Double> efficiencyKmPerLiterByVehicle,
            String assumptionNote
    ) {
    }

    public record ProviderStatus(
            String primaryGeocodingProvider,
            String primaryRoutingProvider,
            boolean geoapifyConfigured,
            boolean geocodingFallbackActive,
            boolean routingFallbackActive,
            boolean liveTrafficAvailable,
            boolean llmConfigured,
            List<String> notices
    ) {
    }

    public record Limits(
            int minQueryLength,
            int maxDestinations,
            int exactHeldKarpMaxDestinations,
            int maxMatrixElements
    ) {
    }
}
