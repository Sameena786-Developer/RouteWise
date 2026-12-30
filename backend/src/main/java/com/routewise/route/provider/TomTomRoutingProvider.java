package com.routewise.route.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Routing adapter backed by the official TomTom Routing and Matrix APIs.
 * Returns traffic-aware travel times and traffic delay when available.
 */
@Component
public class TomTomRoutingProvider implements RoutingProvider {

    private static final String PROVIDER_NAME = "tomtom";

    private final RestClient restClient;
    private final AppProperties appProperties;

    public TomTomRoutingProvider(RestClient providerRestClient, AppProperties appProperties) {
        this.restClient = providerRestClient;
        this.appProperties = appProperties;
    }

    @Override
    public String providerName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isAvailable() {
        String key = apiKey();
        return key != null && !key.isBlank() && !key.startsWith("replace_");
    }

    @Override
    public RouteMatrixResult computeMatrix(List<LocationPointDto> locations, VehicleType vehicleType) {
        if (!isAvailable()) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "TomTom API key is not configured");
        }
        int n = locations.size();
        StringBuilder body = new StringBuilder();
        body.append("{\"origins\":[");
        for (int i = 0; i < n; i++) {
            if (i > 0) {
                body.append(",");
            }
            LocationPointDto loc = locations.get(i);
            body.append("{\"point\":{\"latitude\":").append(loc.latitude())
                    .append(",\"longitude\":").append(loc.longitude()).append("}}");
        }
        body.append("],\"destinations\":[");
        for (int j = 0; j < n; j++) {
            if (j > 0) {
                body.append(",");
            }
            LocationPointDto loc = locations.get(j);
            body.append("{\"point\":{\"latitude\":").append(loc.latitude())
                    .append(",\"longitude\":").append(loc.longitude()).append("}}");
        }
        body.append("]}");

        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/routing/matrix/2")
                .queryParam("key", apiKey())
                .queryParam("traffic", "true")
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.post()
                    .uri(uri)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body.toString())
                    .retrieve()
                    .body(JsonNode.class);
            return parseMatrixResponse(root, n);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    @Override
    public RouteDirectionsResult computeRoute(List<LocationPointDto> orderedLocations, VehicleType vehicleType) {
        if (!isAvailable()) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "TomTom API key is not configured");
        }
        if (orderedLocations.size() < 2) {
            throw ProviderRoutingException.unroutable("At least two locations are required for routing");
        }

        String coords = orderedLocations.stream()
                .map(loc -> loc.latitude() + "," + loc.longitude())
                .collect(Collectors.joining(":"));

        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/routing/1/calculateRoute/" + coords + "/json")
                .queryParam("key", apiKey())
                .queryParam("traffic", "true")
                .queryParam("maxAlternatives", "2")
                .queryParam("computeTravelTimeFor", "all")
                .queryParam("instructionsType", "text")
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseDirectionsResponse(root, orderedLocations.size() - 1);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    RouteMatrixResult parseMatrixResponse(JsonNode root, int n) {
        JsonNode data = root != null ? root.path("data") : null;
        if (data == null || !data.isArray() || data.size() < n * n) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Invalid TomTom matrix response structure");
        }

        double[][] distances = new double[n][n];
        double[][] durations = new double[n][n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                if (i == j) {
                    distances[i][j] = 0.0;
                    durations[i][j] = 0.0;
                    continue;
                }
                JsonNode entry = findMatrixEntry(data, i, j);
                JsonNode summary = entry != null ? entry.path("routeSummary") : null;
                if (summary == null || summary.isMissingNode() || summary.path("lengthInMeters").isMissingNode()
                        || summary.path("travelTimeInSeconds").isMissingNode()) {
                    throw ProviderRoutingException.unroutable(
                            "TomTom matrix found no route between stop index " + i + " and " + j
                    );
                }
                distances[i][j] = summary.path("lengthInMeters").asDouble();
                durations[i][j] = summary.path("travelTimeInSeconds").asDouble();
            }
        }
        return new RouteMatrixResult(distances, durations, PROVIDER_NAME, false, List.of());
    }

    private static JsonNode findMatrixEntry(JsonNode data, int originIndex, int destinationIndex) {
        for (JsonNode entry : data) {
            if (entry.path("originIndex").asInt(-1) == originIndex
                    && entry.path("destinationIndex").asInt(-1) == destinationIndex) {
                return entry;
            }
        }
        return null;
    }

    RouteDirectionsResult parseDirectionsResponse(JsonNode root, int expectedLegs) {
        JsonNode routes = root != null ? root.path("routes") : null;
        if (routes == null || !routes.isArray() || routes.isEmpty()) {
            throw ProviderRoutingException.unroutable("TomTom returned no route geometry");
        }

        JsonNode route = routes.get(0);
        JsonNode summary = route.path("summary");
        double totalDistance = summary.path("lengthInMeters").asDouble(0.0);
        double totalDuration = summary.path("travelTimeInSeconds").asDouble(0.0);

        List<double[]> fullPolyline = new ArrayList<>();
        List<RouteDirectionsResult.LegGeometry> legs = new ArrayList<>();
        JsonNode legsNode = route.path("legs");
        if (legsNode.isArray()) {
            for (JsonNode leg : legsNode) {
                List<double[]> legCoords = new ArrayList<>();
                JsonNode points = leg.path("points");
                if (points.isArray()) {
                    for (JsonNode pt : points) {
                        legCoords.add(new double[]{pt.path("latitude").asDouble(), pt.path("longitude").asDouble()});
                    }
                }
                for (double[] pt : legCoords) {
                    if (fullPolyline.isEmpty()
                            || fullPolyline.get(fullPolyline.size() - 1)[0] != pt[0]
                            || fullPolyline.get(fullPolyline.size() - 1)[1] != pt[1]) {
                        fullPolyline.add(pt);
                    }
                }

                List<RouteDirectionsResult.RouteStep> steps = parseSteps(route.path("guidance").path("instructions"), leg);
                legs.add(new RouteDirectionsResult.LegGeometry(
                        leg.path("summary").path("lengthInMeters").asDouble(0.0),
                        leg.path("summary").path("travelTimeInSeconds").asDouble(0.0),
                        legCoords,
                        steps
                ));
            }
        }

        if (legs.size() != expectedLegs) {
            throw ProviderRoutingException.unavailable(
                    PROVIDER_NAME,
                    "Expected " + expectedLegs + " route legs but received " + legs.size()
            );
        }

        List<String> warnings = new ArrayList<>();
        double delaySeconds = summary.path("trafficDelayInSeconds").asDouble(0.0);
        if (delaySeconds > 0) {
            warnings.add("TomTom live traffic delay: " + Math.round(delaySeconds / 60.0) + " minutes.");
        }

        return new RouteDirectionsResult(
                totalDistance,
                totalDuration,
                legs,
                fullPolyline,
                PROVIDER_NAME,
                false,
                warnings,
                delaySeconds
        );
    }

    private static List<RouteDirectionsResult.RouteStep> parseSteps(JsonNode instructionsNode, JsonNode leg) {
        List<RouteDirectionsResult.RouteStep> steps = new ArrayList<>();
        if (!instructionsNode.isArray()) {
            return steps;
        }
        List<JsonNode> relevant = new ArrayList<>();
        for (JsonNode instruction : instructionsNode) {
            relevant.add(instruction);
        }
        for (int i = 0; i < relevant.size(); i++) {
            JsonNode instruction = relevant.get(i);
            String message = instruction.path("message").asText("");
            if (message.isBlank()) {
                message = instruction.path("combinedMessage").asText("");
            }
            String street = instruction.path("street").asText("");
            String maneuver = instruction.path("maneuver").asText("");
            double distance = 0.0;
            double duration = 0.0;
            if (i + 1 < relevant.size()) {
                distance = Math.max(0.0,
                        relevant.get(i + 1).path("routeOffsetInMeters").asDouble(0.0)
                                - instruction.path("routeOffsetInMeters").asDouble(0.0));
                duration = Math.max(0.0,
                        relevant.get(i + 1).path("travelTimeInSeconds").asDouble(0.0)
                                - instruction.path("travelTimeInSeconds").asDouble(0.0));
            }
            steps.add(new RouteDirectionsResult.RouteStep(
                    message.isBlank() ? "Continue on the road" : message,
                    street,
                    maneuver,
                    distance,
                    duration
            ));
        }
        return steps;
    }

    private String baseUrl() {
        String configured = appProperties.providers() != null ? appProperties.providers().tomtomBaseUrl() : null;
        return configured != null && !configured.isBlank() ? configured : "https://api.tomtom.com";
    }

    private String apiKey() {
        return appProperties.providers() != null ? appProperties.providers().tomtomApiKey() : null;
    }
}
