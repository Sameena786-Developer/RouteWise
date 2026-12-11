package com.routewise.route.service;

import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.OptimizationPriority;
import com.routewise.route.dto.RouteConfigResponse;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.provider.GeoapifyGeocodingProvider;
import com.routewise.route.provider.GeoapifyRoutingProvider;
import com.routewise.route.provider.InMemoryTtlCache;
import com.routewise.route.provider.OsrmRoutingProvider;
import com.routewise.route.provider.ProviderRoutingException;
import com.routewise.route.provider.RouteDirectionsResult;
import com.routewise.route.provider.RouteMatrixResult;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Coordinates routing provider selection, caching, safe OSRM fallback, and planner capability metadata.
 */
@Service
public class RoutingGatewayService {

    private static final Logger log = LoggerFactory.getLogger(RoutingGatewayService.class);
    public static final int MAX_DESTINATIONS = 25;
    public static final int EXACT_HELD_KARP_THRESHOLD = 12;
    public static final int MAX_MATRIX_ELEMENTS = 1000;

    private final GeoapifyGeocodingProvider geoapifyGeocodingProvider;
    private final GeoapifyRoutingProvider primaryRoutingProvider;
    private final OsrmRoutingProvider fallbackRoutingProvider;
    private final AppProperties appProperties;
    private final InMemoryTtlCache<RouteMatrixResult> matrixCache;
    private final InMemoryTtlCache<RouteDirectionsResult> directionsCache;

    public RoutingGatewayService(
            GeoapifyGeocodingProvider geoapifyGeocodingProvider,
            GeoapifyRoutingProvider primaryRoutingProvider,
            OsrmRoutingProvider fallbackRoutingProvider,
            AppProperties appProperties
    ) {
        this.geoapifyGeocodingProvider = geoapifyGeocodingProvider;
        this.primaryRoutingProvider = primaryRoutingProvider;
        this.fallbackRoutingProvider = fallbackRoutingProvider;
        this.appProperties = appProperties;
        long ttl = appProperties.providers() != null && appProperties.providers().cacheTtlSeconds() > 0
                ? appProperties.providers().cacheTtlSeconds()
                : 900L;
        this.matrixCache = new InMemoryTtlCache<>(250, ttl);
        this.directionsCache = new InMemoryTtlCache<>(250, ttl);
    }

    public RouteMatrixResult fetchMatrix(List<LocationPointDto> locations, VehicleType vehicleType) {
        String key = buildCacheKey("matrix", locations, vehicleType);
        Optional<RouteMatrixResult> cached = matrixCache.get(key);
        if (cached.isPresent()) {
            return cached.get();
        }

        RouteMatrixResult result;
        if (primaryRoutingProvider.isAvailable()) {
            try {
                result = primaryRoutingProvider.computeMatrix(locations, vehicleType);
            } catch (ProviderRoutingException ex) {
                if ("UNROUTABLE_LOCATION".equals(ex.getCode())) {
                    throw ex;
                }
                log.warn("Primary Geoapify matrix failed ({}), trying OSRM fallback: {}", ex.getCode(), ex.getMessage());
                result = fallbackRoutingProvider.computeMatrix(locations, vehicleType);
            }
        } else {
            result = fallbackRoutingProvider.computeMatrix(locations, vehicleType);
        }

        matrixCache.put(key, result);
        return result;
    }

    public RouteDirectionsResult fetchRoute(List<LocationPointDto> orderedLocations, VehicleType vehicleType) {
        String key = buildCacheKey("route", orderedLocations, vehicleType);
        Optional<RouteDirectionsResult> cached = directionsCache.get(key);
        if (cached.isPresent()) {
            return cached.get();
        }

        RouteDirectionsResult result;
        if (primaryRoutingProvider.isAvailable()) {
            try {
                result = primaryRoutingProvider.computeRoute(orderedLocations, vehicleType);
            } catch (ProviderRoutingException ex) {
                if ("UNROUTABLE_LOCATION".equals(ex.getCode())) {
                    throw ex;
                }
                log.warn("Primary Geoapify routing failed ({}), trying OSRM fallback: {}", ex.getCode(), ex.getMessage());
                result = fallbackRoutingProvider.computeRoute(orderedLocations, vehicleType);
            }
        } else {
            result = fallbackRoutingProvider.computeRoute(orderedLocations, vehicleType);
        }

        directionsCache.put(key, result);
        return result;
    }

    public RouteConfigResponse getPlannerConfig() {
        double fuelPrice = defaultFuelPrice();
        Map<String, Double> efficiencies = new LinkedHashMap<>();
        efficiencies.put(VehicleType.CAR.name(), defaultEfficiency(VehicleType.CAR));
        efficiencies.put(VehicleType.MOTORCYCLE.name(), defaultEfficiency(VehicleType.MOTORCYCLE));
        efficiencies.put(VehicleType.VAN.name(), defaultEfficiency(VehicleType.VAN));

        List<RouteConfigResponse.VehicleOption> vehicles = Arrays.stream(VehicleType.values())
                .map(v -> new RouteConfigResponse.VehicleOption(
                        v,
                        v.getDisplayName(),
                        v.isMotorized(),
                        v.isMotorized() ? efficiencies.get(v.name()) : null
                ))
                .toList();

        List<RouteConfigResponse.PriorityOption> priorities = Arrays.stream(OptimizationPriority.values())
                .map(p -> new RouteConfigResponse.PriorityOption(
                        p,
                        p.getDisplayName(),
                        !p.requiresFuel()
                ))
                .toList();

        boolean geoapifyReady = geoapifyGeocodingProvider.isAvailable() && primaryRoutingProvider.isAvailable();
        boolean llmConfigured = appProperties.llm() != null
                && appProperties.llm().geminiApiKey() != null
                && !appProperties.llm().geminiApiKey().isBlank()
                && !appProperties.llm().geminiApiKey().startsWith("replace_");

        List<String> notices = new ArrayList<>();
        if (!geoapifyReady) {
            notices.add("GEOAPIFY_API_KEY is not configured; using OpenStreetMap Nominatim and OSRM public services with caching and rate limiting.");
        }
        if (!llmConfigured) {
            notices.add("GEMINI_API_KEY is not configured; using deterministic template route explanations.");
        }

        return new RouteConfigResponse(
                vehicles,
                priorities,
                new RouteConfigResponse.FuelDefaults(
                        fuelPrice,
                        efficiencies,
                        "Fuel consumption and cost are estimates based on configurable vehicle efficiency and static fuel price defaults, not live fuel prices."
                ),
                new RouteConfigResponse.ProviderStatus(
                        geoapifyReady ? "geoapify" : "nominatim",
                        geoapifyReady ? "geoapify" : "osrm-fallback",
                        geoapifyReady,
                        !geoapifyReady,
                        !geoapifyReady,
                        llmConfigured,
                        notices
                ),
                new RouteConfigResponse.Limits(
                        2,
                        MAX_DESTINATIONS,
                        EXACT_HELD_KARP_THRESHOLD,
                        MAX_MATRIX_ELEMENTS
                ),
                "Map tiles © OpenStreetMap contributors | Geocoding via "
                        + (geoapifyReady ? "Geoapify" : "OpenStreetMap Nominatim")
                        + " | Routing via " + (geoapifyReady ? "Geoapify" : "OSRM")
        );
    }

    public double defaultFuelPrice() {
        return appProperties.fuel() != null && appProperties.fuel().defaultPriceInrPerLiter() > 0
                ? appProperties.fuel().defaultPriceInrPerLiter()
                : 102.0;
    }

    public Double defaultEfficiency(VehicleType vehicleType) {
        if (!vehicleType.isMotorized()) {
            return null;
        }
        AppProperties.Fuel fuel = appProperties.fuel();
        return switch (vehicleType) {
            case CAR -> fuel != null && fuel.carKmPerLiter() > 0 ? fuel.carKmPerLiter() : 15.0;
            case MOTORCYCLE -> fuel != null && fuel.motorcycleKmPerLiter() > 0 ? fuel.motorcycleKmPerLiter() : 45.0;
            case VAN -> fuel != null && fuel.vanKmPerLiter() > 0 ? fuel.vanKmPerLiter() : 11.0;
            case WALKING -> null;
        };
    }

    private static String buildCacheKey(String prefix, List<LocationPointDto> locations, VehicleType vehicleType) {
        String coords = locations.stream()
                .map(l -> String.format(Locale.ROOT, "%.5f,%.5f", l.latitude(), l.longitude()))
                .collect(Collectors.joining(";"));
        return prefix + "|" + vehicleType.name() + "|" + coords;
    }
}
