package com.routewise.route.optimization;

import com.routewise.route.dto.VehicleType;
import com.routewise.route.service.RoutingGatewayService;
import org.springframework.stereotype.Component;

/**
 * Deterministic vehicle-based fuel consumption and fuel cost estimator.
 * Walking mode always yields null fuel consumption and fuel cost.
 */
@Component
public class FuelEstimator {

    public record ResolvedAssumptions(
            boolean applicable,
            Double efficiencyKmPerLiter,
            Double fuelPriceInrPerLiter,
            String note
    ) {
    }

    private final RoutingGatewayService routingGatewayService;

    public FuelEstimator(RoutingGatewayService routingGatewayService) {
        this.routingGatewayService = routingGatewayService;
    }

    public ResolvedAssumptions resolveAssumptions(
            VehicleType vehicleType,
            Double efficiencyOverride,
            Double fuelPriceOverride
    ) {
        if (!vehicleType.isMotorized()) {
            return new ResolvedAssumptions(
                    false,
                    null,
                    null,
                    "Walking is a non-motorized travel mode; fuel consumption and fuel cost do not apply."
            );
        }

        double efficiency = efficiencyOverride != null
                ? efficiencyOverride
                : routingGatewayService.defaultEfficiency(vehicleType);
        double fuelPrice = fuelPriceOverride != null
                ? fuelPriceOverride
                : routingGatewayService.defaultFuelPrice();

        String sourceLabel = (efficiencyOverride != null || fuelPriceOverride != null)
                ? "custom session assumptions"
                : "configured backend vehicle and static fuel-price defaults";

        String note = String.format(
                "Estimated using %s (%.1f km/L, %.2f INR/L). Not live fuel pump prices or real-time consumption.",
                sourceLabel,
                efficiency,
                fuelPrice
        );
        return new ResolvedAssumptions(true, efficiency, fuelPrice, note);
    }

    /**
     * Fuel in litres = road kilometres / vehicle efficiency (km per litre).
     * Returns null instead of NaN or Infinity when an input is not usable.
     */
    public Double estimateFuelLiters(double distanceMeters, ResolvedAssumptions assumptions) {
        if (!assumptions.applicable() || assumptions.efficiencyKmPerLiter() == null) {
            return null;
        }
        double efficiency = assumptions.efficiencyKmPerLiter();
        if (!Double.isFinite(efficiency) || efficiency <= 0.0 || !Double.isFinite(distanceMeters)) {
            return null;
        }
        double km = Math.max(0.0, distanceMeters) / 1000.0;
        return km / efficiency;
    }

    /**
     * Fuel cost in INR = litres x price per litre.
     * Returns null instead of NaN or Infinity when an input is not usable.
     */
    public Double estimateCostInr(Double fuelLiters, ResolvedAssumptions assumptions) {
        if (!assumptions.applicable() || fuelLiters == null || assumptions.fuelPriceInrPerLiter() == null) {
            return null;
        }
        double price = assumptions.fuelPriceInrPerLiter();
        if (!Double.isFinite(price) || price < 0.0 || !Double.isFinite(fuelLiters)) {
            return null;
        }
        return fuelLiters * price;
    }
}
