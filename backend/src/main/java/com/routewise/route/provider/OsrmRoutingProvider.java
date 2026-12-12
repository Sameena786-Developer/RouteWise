package com.routewise.route.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Keyless development/demo fallback routing adapter backed by public OSRM.
 * Clearly discloses public-demo SLA and vehicle-profile approximation warnings.
 */
@Component
public class OsrmRoutingProvider implements RoutingProvider {

    private static final String PROVIDER_NAME = "osrm-fallback";

    private final RestClient restClient;
    private final AppProperties appProperties;

    public OsrmRoutingProvider(RestClient providerRestClient, AppProperties appProperties) {
        this.restClient = providerRestClient;
        this.appProperties = appProperties;
    }

    @Override
    public String providerName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isAvailable() {
        return !baseUrl().isBlank();
    }

    @Override
    public RouteMatrixResult computeMatrix(List<LocationPointDto> locations, VehicleType vehicleType) {
        String coords = formatCoordinates(locations);
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/table/v1/driving/" + coords)
                .queryParam("annotations", "distance,duration")
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            if (root == null || !"Ok".equalsIgnoreCase(root.path("code").asText(""))) {
                throw ProviderRoutingException.unroutable("OSRM fallback table could not compute matrix");
            }
            return parseMatrix(root, locations.size(), buildWarnings(vehicleType));
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    @Override
    public RouteDirectionsResult computeRoute(List<LocationPointDto> orderedLocations, VehicleType vehicleType) {
        if (orderedLocations.size() < 2) {
            throw ProviderRoutingException.unroutable("At least two locations are required for routing");
        }
        String coords = formatCoordinates(orderedLocations);
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/route/v1/driving/" + coords)
                .queryParam("overview", "full")
                .queryParam("geometries", "geojson")
                .queryParam("steps", "true")
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            if (root == null || !"Ok".equalsIgnoreCase(root.path("code").asText(""))
                    || !root.path("routes").isArray() || root.path("routes").isEmpty()) {
                throw ProviderRoutingException.unroutable("OSRM fallback could not find a road route");
            }
            return parseRoute(root.path("routes").path(0), orderedLocations.size() - 1, buildWarnings(vehicleType));
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    RouteMatrixResult parseMatrix(JsonNode root, int n, List<String> warnings) {
        JsonNode distancesNode = root.path("distances");
        JsonNode durationsNode = root.path("durations");
        if (!distancesNode.isArray() || !durationsNode.isArray()
                || distancesNode.size() != n || durationsNode.size() != n) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Invalid OSRM matrix dimensions");
        }

        double[][] distances = new double[n][n];
        double[][] durations = new double[n][n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                JsonNode d = distancesNode.path(i).path(j);
                JsonNode t = durationsNode.path(i).path(j);
                if (d.isNull() || t.isNull() || d.isMissingNode() || t.isMissingNode()) {
                    throw ProviderRoutingException.unroutable(
                            "OSRM fallback found unreachable route between stop " + i + " and " + j
                    );
                }
                distances[i][j] = d.asDouble();
                durations[i][j] = t.asDouble();
            }
        }
        return new RouteMatrixResult(distances, durations, PROVIDER_NAME, true, warnings);
    }

    RouteDirectionsResult parseRoute(JsonNode route, int expectedLegs, List<String> warnings) {
        double totalDistance = route.path("distance").asDouble(0.0);
        double totalDuration = route.path("duration").asDouble(0.0);

        List<double[]> fullPolyline = extractLatLonList(route.path("geometry").path("coordinates"));
        List<RouteDirectionsResult.LegGeometry> legs = new ArrayList<>();
        JsonNode legsNode = route.path("legs");

        if (!legsNode.isArray() || legsNode.size() != expectedLegs) {
            throw ProviderRoutingException.unavailable(
                    PROVIDER_NAME,
                    "Expected " + expectedLegs + " legs from OSRM but received " + legsNode.size()
            );
        }

        for (JsonNode leg : legsNode) {
            List<double[]> legCoords = new ArrayList<>();
            List<RouteDirectionsResult.RouteStep> steps = new ArrayList<>();
            for (JsonNode step : leg.path("steps")) {
                List<double[]> stepCoords = extractLatLonList(step.path("geometry").path("coordinates"));
                for (double[] pt : stepCoords) {
                    if (legCoords.isEmpty()
                            || legCoords.get(legCoords.size() - 1)[0] != pt[0]
                            || legCoords.get(legCoords.size() - 1)[1] != pt[1]) {
                        legCoords.add(pt);
                    }
                }

                String type = step.path("maneuver").path("type").asText("");
                String modifier = step.path("maneuver").path("modifier").asText("");
                String name = step.path("name").asText("");
                String ref = step.path("ref").asText("");
                String roadLabel = !name.isBlank() ? name : ref;
                steps.add(new RouteDirectionsResult.RouteStep(
                        buildInstruction(type, modifier, roadLabel),
                        roadLabel,
                        type,
                        step.path("distance").asDouble(0.0),
                        step.path("duration").asDouble(0.0)
                ));
            }
            legs.add(new RouteDirectionsResult.LegGeometry(
                    leg.path("distance").asDouble(0.0),
                    leg.path("duration").asDouble(0.0),
                    legCoords,
                    steps
            ));
        }

        return new RouteDirectionsResult(
                totalDistance,
                totalDuration,
                legs,
                fullPolyline,
                PROVIDER_NAME,
                true,
                warnings
        );
    }

    private static List<double[]> extractLatLonList(JsonNode coordsNode) {
        List<double[]> pts = new ArrayList<>();
        if (!coordsNode.isArray()) {
            return pts;
        }
        for (JsonNode pair : coordsNode) {
            if (pair.isArray() && pair.size() >= 2) {
                pts.add(new double[]{pair.get(1).asDouble(), pair.get(0).asDouble()});
            }
        }
        return pts;
    }

    private static String buildInstruction(String type, String modifier, String roadLabel) {
        String road = roadLabel == null || roadLabel.isBlank() ? "the road" : roadLabel;
        String turn = modifier == null || modifier.isBlank() ? "" : modifier.replace('_', ' ');
        return switch (type) {
            case "depart" -> "Start on " + road;
            case "arrive" -> "Arrive at the stop";
            case "roundabout", "rotary" -> "Take the roundabout onto " + road;
            case "merge" -> "Merge onto " + road;
            case "fork" -> "Keep " + (turn.isBlank() ? "straight" : turn) + " onto " + road;
            case "on ramp", "off ramp" -> "Take the ramp onto " + road;
            case "new name", "continue" -> "Continue on " + road;
            case "turn" -> "Turn " + (turn.isBlank() ? "ahead" : turn) + " onto " + road;
            case "end of road" -> "At the end of the road, turn " + (turn.isBlank() ? "ahead" : turn) + " onto " + road;
            default -> turn.isBlank()
                    ? "Continue on " + road
                    : "Go " + turn + " onto " + road;
        };
    }

    private static String formatCoordinates(List<LocationPointDto> locations) {
        return locations.stream()
                .map(loc -> loc.longitude() + "," + loc.latitude())
                .collect(Collectors.joining(";"));
    }

    private static List<String> buildWarnings(VehicleType vehicleType) {
        List<String> warnings = new ArrayList<>();
        warnings.add("Development fallback active: public OSRM demo server used because primary Geoapify routing was unavailable or unconfigured.");
        if (vehicleType != VehicleType.CAR) {
            warnings.add("Public OSRM demo server models driving road speeds; "
                    + vehicleType.getDisplayName() + " travel duration is approximated on the driving network.");
        }
        return warnings;
    }

    private String baseUrl() {
        String configured = appProperties.providers() != null ? appProperties.providers().osrmBaseUrl() : null;
        return configured != null && !configured.isBlank() ? configured : "https://router.project-osrm.org";
    }
}
